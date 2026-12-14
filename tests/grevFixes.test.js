// GREV v1 fixes (review "GREV PL REV Claude - Pitchlings"): save safety,
// damaged-save quarantine, undo restore, iPhone audio session, Mode Lantern
// hints and corrected creature text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, loadSave, loadState, migrate, memoryBackend, SAVE_KEY, DAMAGED_PREFIX } from '../src/core/storage.js';
import { restoreBackup, readBeforeRestore, undoRestore, BEFORE_RESTORE_KEY, makeBackup, parseBackup } from '../src/park/backup.js';
import { backupDue, homeScreenTipNeeded, requestPersistentStorage, newestProgressAt, BACKUP_REMIND_MS } from '../src/park/saveSafety.js';
import { setAudioSession } from '../src/audio/engine.js';
import { MicPitchTracker } from '../src/audio/pitchDetect.js';
import { modeHint, modeMoves, modeWinText, MODE_HINT } from '../src/park/games/logic.js';
import { creatureById } from '../src/game/data/creatures.js';

const DAY = 24 * 60 * 60 * 1000;

// ---------- PL-03: a damaged save is copied aside, never silently lost ----------
test('a save that does not parse is kept under a damaged-<time> key and reported', () => {
  const store = memoryBackend();
  store.setItem(SAVE_KEY, '{"version":1,"collection":[{"speciesId":"arp'); // truncated write
  const res = loadSave(store, 1234);
  assert.equal(res.status, 'damaged');
  assert.equal(res.kept, true);
  assert.equal(res.keptAs, `${DAMAGED_PREFIX}1234`);
  assert.equal(store.getItem(`${DAMAGED_PREFIX}1234`), '{"version":1,"collection":[{"speciesId":"arp');
  assert.equal(store.getItem(SAVE_KEY), '{"version":1,"collection":[{"speciesId":"arp'), 'loading never rewrites the original';
  assert.equal(res.state.collection.length, 0);
});

test('a save that parses to something other than a record is damaged too', () => {
  for (const raw of ['null', '42', '[1,2]', '"text"']) {
    const store = memoryBackend();
    store.setItem(SAVE_KEY, raw);
    const res = loadSave(store, 5);
    assert.equal(res.status, 'damaged', raw);
    assert.equal(store.getItem(`${DAMAGED_PREFIX}5`), raw);
  }
});

test('if the damaged copy cannot be written, the caller is told (kept: false)', () => {
  const store = { getItem: (k) => (k === SAVE_KEY ? '{broken' : null), setItem() { throw new Error('quota'); } };
  const res = loadSave(store, 9);
  assert.equal(res.status, 'damaged');
  assert.equal(res.kept, false);
  assert.equal(res.keptAs, null);
});

test('good, empty and blocked saves keep their old behaviour', () => {
  const store = memoryBackend();
  assert.equal(loadSave(store).status, 'new');
  const s = defaultState(); s.resources.shards = 12;
  store.setItem(SAVE_KEY, JSON.stringify(s));
  const ok = loadSave(store);
  assert.equal(ok.status, 'ok');
  assert.equal(ok.state.resources.shards, 12);
  assert.equal(loadState(store).resources.shards, 12);
  const blocked = { getItem() { throw new Error('blocked'); } };
  assert.equal(loadSave(blocked).status, 'unavailable');
});

// ---------- PL-02: lastBackupAt is additive and old saves load unchanged ----------
test('settings.lastBackupAt defaults to 0, is kept when valid, and is cleaned when not', () => {
  assert.equal(defaultState().settings.lastBackupAt, 0);
  const old = defaultState(); delete old.settings.lastBackupAt; // a save from before the field existed
  assert.equal(migrate(old).settings.lastBackupAt, 0);
  const s = defaultState(); s.settings.lastBackupAt = 1700000000000;
  assert.equal(migrate(s).settings.lastBackupAt, 1700000000000);
  for (const bad of [-1, 'x', null, NaN]) {
    const b = defaultState(); b.settings.lastBackupAt = bad;
    assert.equal(migrate(b).settings.lastBackupAt, 0);
  }
  // A backup made by this version still restores.
  const res = parseBackup(makeBackup(s));
  assert.equal(res.ok, true);
  assert.equal(res.state.settings.lastBackupAt, 1700000000000);
});

test('backup reminder: only with progress; never backed up, or a week old with newer progress', () => {
  const now = 100 * DAY;
  const s = defaultState();
  assert.equal(backupDue(s, now), false, 'nothing to lose yet');
  s.collection.push({ uid: 'a', speciesId: 'penta', rarity: 'common', caughtAt: now - 20 * DAY });
  assert.equal(backupDue(s, now), true, 'never backed up');
  s.settings.lastBackupAt = now - DAY;
  assert.equal(backupDue(s, now), false, 'backed up yesterday');
  s.settings.lastBackupAt = now - 10 * DAY;
  assert.equal(backupDue(s, now), false, 'old backup but nothing new since');
  s.collection.push({ uid: 'b', speciesId: 'octave', rarity: 'common', caughtAt: now - DAY });
  assert.equal(newestProgressAt(s), now - DAY);
  assert.equal(backupDue(s, now), true, 'old backup and a new friend');
  s.settings.lastBackupAt = now - BACKUP_REMIND_MS + 1000;
  assert.equal(backupDue(s, now), false, 'under a week');
});

test('Home Screen tip: iPhone/iPad browser tabs only, not installed apps or other systems', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  assert.equal(homeScreenTipNeeded({ userAgent: iphone, standalone: false }), true);
  assert.equal(homeScreenTipNeeded({ userAgent: iphone, standalone: true }), false);
  assert.equal(homeScreenTipNeeded({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5, standalone: false }), true, 'iPadOS desktop mode');
  assert.equal(homeScreenTipNeeded({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0, standalone: false }), false);
  assert.equal(homeScreenTipNeeded({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile', standalone: false }), false);
});

test('persistent storage is requested once needed and never throws', async () => {
  let asked = 0;
  assert.equal(await requestPersistentStorage({ persisted: async () => false, persist: async () => { asked++; return true; } }), true);
  assert.equal(asked, 1);
  assert.equal(await requestPersistentStorage({ persisted: async () => true, persist: async () => { asked++; return true; } }), true);
  assert.equal(asked, 1, 'already persistent: not asked again');
  assert.equal(await requestPersistentStorage({ persist: async () => { throw new Error('denied'); } }), false);
  assert.equal(await requestPersistentStorage(undefined), false);
});

// ---------- PL-13: the copy kept by a restore can be put back ----------
test('undo last restore puts the earlier progress back and keeps the restored one', () => {
  const store = memoryBackend();
  const mine = defaultState(); mine.resources.shards = 7;
  store.setItem(SAVE_KEY, JSON.stringify(mine));
  assert.equal(readBeforeRestore(store).ok, false, 'nothing to undo before any restore');
  const other = defaultState(); other.resources.shards = 99;
  assert.equal(restoreBackup(store, other), true);
  const kept = readBeforeRestore(store);
  assert.equal(kept.ok, true);
  assert.match(kept.summary, /7 ⭐/);
  assert.equal(undoRestore(store), true);
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)).resources.shards, 7);
  assert.equal(JSON.parse(store.getItem(BEFORE_RESTORE_KEY)).resources.shards, 99, 'the undo can itself be undone');
});

test('an unreadable before-restore copy offers no undo and changes nothing', () => {
  const store = memoryBackend();
  store.setItem(SAVE_KEY, JSON.stringify(defaultState()));
  store.setItem(BEFORE_RESTORE_KEY, '{oops');
  assert.equal(readBeforeRestore(store).ok, false);
  assert.equal(undoRestore(store), false);
  assert.equal(store.getItem(BEFORE_RESTORE_KEY), '{oops');
});

// ---------- PL-07: iPhone silent switch (navigator.audioSession) ----------
function withNavigator(t, value) {
  const d = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value });
  t.after(() => (d ? Object.defineProperty(globalThis, 'navigator', d) : delete globalThis.navigator));
}

test('setAudioSession sets the type where supported and is a no-op elsewhere', (t) => {
  withNavigator(t, {});
  assert.equal(setAudioSession('playback'), false);
  const session = { type: 'auto' };
  withNavigator(t, { audioSession: session });
  assert.equal(setAudioSession('playback'), true);
  assert.equal(session.type, 'playback');
});

test('the microphone switches the session to play-and-record and back to playback', async (t) => {
  const session = { type: 'playback' };
  const seen = [];
  const track = { readyState: 'live', enabled: true, muted: false, addEventListener() {}, removeEventListener() {}, stop() {} };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  withNavigator(t, {
    audioSession: new Proxy(session, { set(o, k, v) { o[k] = v; seen.push(v); return true; } }),
    mediaDevices: { getUserMedia: async () => stream },
  });
  class Node { connect() { return this; } disconnect() {} }
  class Ctx {
    constructor() { this.state = 'suspended'; this.sampleRate = 48000; this.destination = new Node(); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createMediaStreamSource() { return new Node(); }
    createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
    createScriptProcessor() { return new Node(); }
  }
  const d = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, writable: true, value: Ctx });
  t.after(() => (d ? Object.defineProperty(globalThis, 'AudioContext', d) : delete globalThis.AudioContext));
  const tracker = new MicPitchTracker();
  assert.equal(await tracker.start(), true);
  assert.equal(session.type, 'play-and-record');
  tracker.stop();
  assert.equal(session.type, 'playback');
  assert.deepEqual(seen, ['play-and-record', 'playback']);
  tracker.stop();
  assert.deepEqual(seen, ['play-and-record', 'playback'], 'a second stop does not touch the session');
});

// ---------- PL-08: Mode Lantern hints match the task ----------
test('major to Dorian is described as two moves; one-move tasks keep the one-note text', () => {
  assert.equal(modeMoves('ionian', 'dorian'), 2);
  assert.equal(modeHint('ionian', 'dorian'), 'From major: lower the 3rd and the 7th.');
  assert.match(modeWinText('ionian', 'dorian'), /those two notes/);
  for (const [from, to] of [['aeolian', 'dorian'], ['ionian', 'mixolydian'], ['ionian', 'lydian'], ['aeolian', 'phrygian']]) {
    assert.equal(modeMoves(from, to), 1, `${from}>${to}`);
    assert.equal(modeHint(from, to), MODE_HINT[to]);
    assert.match(modeWinText(from, to), /that one note/);
  }
});

// ---------- PL-10, PL-11: creature text ----------
test('Arpeggio leaps through chord tones; Octave is eight notes up (12 half steps)', () => {
  const arp = creatureById('arpeggio').description;
  assert.doesNotMatch(arp, /single musical steps/);
  assert.match(arp, /leaps up and down through the notes of a chord/);
  const oct = creatureById('octave').concept;
  assert.doesNotMatch(oct, /eight steps apart/);
  assert.match(oct, /eight notes up the scale \(12 half steps\)/);
});
