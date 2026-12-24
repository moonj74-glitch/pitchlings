// GREV v3 fixes (outside review "GREV PL REV Vibe - Pitchlings"): plain-text
// toasts, live reduced motion, Tab kept inside dialogs, Start over with a typed
// confirmation, the not-saving note and mic state in Settings, smallest text
// raised to 11 px, and screen-reader names for the resource chips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY, defaultState, memoryBackend, loadSave, migrate } from '../src/core/storage.js';
import { BEFORE_RESTORE_KEY, startOver, startOverConfirmed, freshStartState, readBeforeRestore, undoRestore } from '../src/park/backup.js';
import { trapTarget } from '../src/shell/overlays.js';
import { renderSettings } from '../src/park/settings.js';
import { UI } from '../src/ui/ui.js';
import { Element, installDom, installClock } from './helpers/challengeDom.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8').replace(/\r\n/g, '\n');

const played = () => {
  const s = defaultState();
  s.settings.muted = true;
  s.settings.readAloud = true;
  s.settings.inputLatencyMs = 42;
  s.settings.noteIdMode = 'unaided';
  s.settings.micCalibrated = true;
  s.settings.vocalRange = { low: 48, high: 67 };
  s.settings.lastBackupAt = 1234;
  s.resources = { shards: 30, notes: 12 };
  s.collection.push({ uid: 'u1', speciesId: 'penta', rarity: 'common', caughtAt: 5, source: 'challenge', performance: {} });
  s.seenIntro = true;
  s.world.gift = true;
  return s;
};

// ---------- C5: toasts are plain text ----------
test('a toast shows its message as text, never as HTML', (t) => {
  const doc = installDom(t);
  installClock(t);
  const ui = new UI({ state: defaultState(), engine: {}, save() {}, toast() {}, toggleBuild() {}, toggleSound() {}, playCreatureDemo() {} });
  ui.toast('<img src=x onerror=alert(1)> Fermata', 'good');
  const toast = doc.getElementById('toast-area').children[0];
  assert.equal(toast.textContent, '<img src=x onerror=alert(1)> Fermata');
  assert.equal(toast.innerHTML, '', 'nothing went through innerHTML');
  assert.equal(toast.className, 'toast good');
  assert.doesNotMatch(read('src/ui/ui.js'), /el\('div', `toast \$\{cls\}`, msg\)/);
});

// ---------- C6: reduced motion read live ----------
test('the 3D world reads prefers-reduced-motion live, not once', () => {
  const src = read('src/world/worldView.js');
  assert.match(src, /const calm = \(\) => calmQuery\?\.matches === true;/);
  assert.doesNotMatch(src, /!calm [?&]/, 'every use calls calm()');
  assert.equal((src.match(/!calm\(\)/g) ?? []).length, 3);
});

// ---------- C8: Tab stays inside the open dialog ----------
test('trapTarget wraps Tab at both ends and pulls stray focus back in', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id }));
  const list = [a, b, c];
  assert.equal(trapTarget(list, c, false, true), a, 'Tab on the last goes to the first');
  assert.equal(trapTarget(list, a, true, true), c, 'Shift+Tab on the first goes to the last');
  assert.equal(trapTarget(list, b, false, true), null, 'the middle is left to the browser');
  assert.equal(trapTarget(list, b, true, true), null);
  assert.equal(trapTarget(list, { id: 'outside' }, false, false), a, 'focus outside the dialog comes back in');
  assert.equal(trapTarget(list, { id: 'outside' }, true, false), c);
  assert.equal(trapTarget(list, { id: 'unlisted' }, false, true), null, 'an unlisted control inside is left alone');
  assert.equal(trapTarget([], a, false, false), null);
});

test('overlays.js handles Tab, and still closes on Escape', () => {
  const src = read('src/shell/overlays.js');
  assert.match(src, /if \(e\.key === 'Tab'\)/);
  assert.match(src, /textarea:not\(\[disabled\]\), summary/, 'textareas and How-it-works summaries count as stops');
  assert.match(src, /if \(e\.key !== 'Escape'\) return;/);
});

// ---------- C4: Start over ----------
test('the typed confirmation must say "start over"', () => {
  for (const ok of ['start over', 'Start Over', '  START   over ']) assert.equal(startOverConfirmed(ok), true, ok);
  for (const no of ['', 'start', 'startover', 'yes', 'start over!', null, undefined, 7]) assert.equal(startOverConfirmed(no), false, String(no));
});

test('a fresh start keeps device choices and resets everything else, in the same save format', () => {
  const fresh = freshStartState(played());
  const def = defaultState();
  assert.deepEqual(Object.keys(fresh).sort(), Object.keys(def).sort());
  assert.deepEqual(Object.keys(fresh.settings).sort(), Object.keys(def.settings).sort());
  assert.equal(fresh.settings.muted, true);
  assert.equal(fresh.settings.readAloud, true);
  assert.equal(fresh.settings.inputLatencyMs, 42);
  assert.equal(fresh.settings.noteIdMode, 'unaided');
  assert.equal(fresh.settings.micCalibrated, false, 'the singing range is measured again');
  assert.deepEqual(fresh.settings.vocalRange, def.settings.vocalRange);
  assert.equal(fresh.settings.lastBackupAt, 0);
  assert.equal(fresh.collection.length, 0);
  assert.deepEqual(fresh.resources, { shards: 0, notes: 0 });
  assert.equal(fresh.seenIntro, false);
  assert.equal(fresh.world.gift, false);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(fresh))).settings, fresh.settings, 'reads back cleanly');
  // Odd old settings never leak through.
  const odd = freshStartState({ settings: { muted: 'yes', noteIdMode: 'cheat', inputLatencyMs: 'x' } });
  assert.deepEqual(odd.settings, def.settings);
  assert.equal(odd.settings.muted, false);
  assert.equal(odd.settings.noteIdMode, 'guided');
  assert.equal(odd.settings.inputLatencyMs, 0);
  assert.equal(freshStartState(null).settings.muted, false);
});

test('startOver keeps the old progress as the undo copy, and undo brings it back', () => {
  const store = memoryBackend();
  const old = played();
  store.setItem(SAVE_KEY, JSON.stringify(old));
  assert.equal(startOver(store, old), true);
  const now = loadSave(store);
  assert.equal(now.status, 'ok');
  assert.equal(now.state.collection.length, 0);
  assert.equal(now.state.settings.inputLatencyMs, 42);
  const kept = readBeforeRestore(store);
  assert.equal(kept.ok, true);
  assert.equal(kept.state.collection.length, 1);
  assert.equal(kept.state.resources.shards, 30);
  assert.equal(undoRestore(store), true);
  assert.equal(loadSave(store).state.collection.length, 1, 'Undo last restore puts the friends back');
  assert.ok(store.getItem(BEFORE_RESTORE_KEY), 'and keeps the fresh game as the new copy');
});

test('startOver on a browser that will not save changes nothing', () => {
  const store = { getItem: () => '{"keep":1}', setItem: () => { throw new Error('full'); } };
  assert.equal(startOver(store, played()), false);
});

// ---------- Settings: Start over button, not-saving note, mic state ----------
function settingsDom(t, ctxExtra = {}) {
  installDom(t);
  const clock = installClock(t);
  const store = memoryBackend();
  const prevLs = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prevLoc = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const reloads = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { reload: () => reloads.push(1) } });
  t.after(() => {
    if (prevLs) Object.defineProperty(globalThis, 'localStorage', prevLs); else delete globalThis.localStorage;
    if (prevLoc) Object.defineProperty(globalThis, 'location', prevLoc); else delete globalThis.location;
  });
  const state = played();
  store.setItem(SAVE_KEY, JSON.stringify(state));
  const calls = { persist: 0, frozen: [] };
  const body = new Element('div');
  const ctx = {
    state, engine: {}, save() {}, toast() {}, toggleSound() {}, openMic() {},
    persist: () => { calls.persist++; return true; },
    freezeSaves: (f = true) => calls.frozen.push(f),
    ...ctxExtra,
  };
  renderSettings(body, ctx);
  return { body, store, reloads, clock, calls };
}

test('Settings: Start over stays disabled until the words are typed, then starts a fresh game and reloads', (t) => {
  const { body, store, reloads, clock, calls } = settingsDom(t);
  const input = body.querySelector('#set-over-text');
  const btn = body.querySelector('#set-over');
  assert.equal(btn.disabled, true);
  btn.click();
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)).collection.length, 1, 'a press without the words does nothing');
  input.value = 'start';
  input.oninput();
  assert.equal(btn.disabled, true);
  input.value = 'Start over';
  input.oninput();
  assert.equal(btn.disabled, false);
  btn.click();
  assert.equal(calls.persist, 1, 'the latest progress is saved before it is copied aside');
  assert.deepEqual(calls.frozen, [true], 'this page cannot write its old progress back on unload');
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)).collection.length, 0);
  assert.equal(JSON.parse(store.getItem(BEFORE_RESTORE_KEY)).collection.length, 1);
  clock.tick(500);
  assert.equal(reloads.length, 1);
});

test('Settings: no not-saving note or mic state when they do not apply', (t) => {
  const plain = settingsDom(t).body;
  assert.equal(plain.querySelector('#set-other-tab'), null);
  assert.doesNotMatch(plain.innerHTML, /— on ✅|— blocked ❌/);
});

test('Settings: the not-saving note with Reload, and the mic state, when they apply', (t) => {
  const shown = settingsDom(t, { otherTabSaved: () => true, micStatus: () => 'denied' }).body;
  assert.ok(shown.querySelector('#set-other-tab'));
  assert.ok(shown.querySelector('#set-reload'));
  assert.match(shown.innerHTML, /Microphone and singing notes — blocked ❌/);
  assert.match(read('src/main.js'), /otherTabSaved: \(\) => otherTabSaved,\n  micStatus: \(\) => ui\?\.micStatus,/);
});

// ---------- C3, C12: smallest text, chip names ----------
test('no informational text below 11 px; the resource chips have spoken names', () => {
  const css = read('styles.css');
  assert.doesNotMatch(css, /font-size:\s*(?:[0-9]|10)(?:\.\d+)?px/, 'nothing at 10 px or less');
  assert.match(css, /\.sr-only \{/);
  const html = read('index.html');
  assert.match(html, /<span aria-hidden="true">⭐<\/span> <span class="sr-only">Star Shards:<\/span> <span id="res-shards">0<\/span>/);
  assert.match(html, /<span aria-hidden="true">🎵<\/span> <span class="sr-only">Note Coins:<\/span> <span id="res-notes">0<\/span>/);
});
