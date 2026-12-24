// PL-2 (Round 5 high, Claude Code PC seat): notes placed in the Composer were lost on Escape or when the page
// was hidden. The song being written is now kept in the save (composerDraft) and comes back. Made-up songs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadState, saveState, defaultState, SAVE_KEY } from '../src/core/storage.js';
import { sanitizeDraft } from '../src/park/progress.js';

const memoryBackend = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const src = readFileSync(new URL('../src/park/composer.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

test('PL-2: a song in progress survives a save and a reload', () => {
  const store = memoryBackend();
  const s = loadState(store);
  assert.ok('composerDraft' in s, 'the save has no place for the song being written');
  s.composerDraft = { id: null, name: 'Rain tune', melody: [0, null, 2, null, 4, null, null, null, 7, null, null, null, null, null, null, 0], chords: ['I', 'IV', 'V', 'I'], bpm: 96, voices: ['pip', 'pip'] };
  assert.equal(saveState(s, store), true);
  const back = loadState(store);
  assert.deepEqual(back.composerDraft.melody, s.composerDraft.melody);
  assert.equal(back.composerDraft.name, 'Rain tune');
  assert.equal(back.composerDraft.id, null);
});

test('PL-2: a damaged or hostile draft is dropped, never trusted', () => {
  assert.equal(sanitizeDraft?.('nope') ?? null, null);
  assert.equal(sanitizeDraft?.({ melody: 'x' }) ?? null, null);
  const d = sanitizeDraft({ id: '__proto__', name: '<b>x</b>', melody: [99, -1, 3], chords: ['VII', 'I'], bpm: 9999, voices: ['ok', '<bad>'] });
  assert.deepEqual(d, { id: null, name: 'bx/b', melody: [null, null, 3], chords: ['I', 'I'], bpm: 160, voices: ['ok'] });
  const store = memoryBackend();
  store.setItem(SAVE_KEY, JSON.stringify({ ...defaultState(), composerDraft: { melody: 5 } }));
  assert.equal(loadState(store).composerDraft, null);
});

test('PL-2: the Composer keeps the song when it closes or the page is hidden, and brings it back', () => {
  assert.match(src, /const cleanup = \(\) => \{\r?\n\s+keep\(\);/, 'closing (Escape, the close button) must keep the song first');
  assert.match(src, /const onVis = \(\) => \{ if \(document\.hidden\) pause\(\); \}/, 'hiding the page must pause, not close');
  assert.match(src, /songFromDraft\(state\.composerDraft, performers\)/, 'opening must bring the kept song back');
  assert.doesNotMatch(main, /closeGame\(\);\r?\n\s+closeComposer\(\);/, 'switching apps must not close the Composer');
});

test('PL-4: the Composer says a song is saved only when the save really happened', () => {
  assert.match(src, /const kept = ctx\.persist \? ctx\.persist\(\)/, 'Save song must check the real save result');
  assert.match(src, /if \(kept\) ctx\.toast/, '"saved" is said only when it was');
  assert.match(main, /const gameCtx = \{[\s\S]{0,80}persist,/, 'the games get the real save result');
});

test('the "song is back" message is shown once, not twice in a row (PC seat, night run 2)', () => {
  assert.match(src, /Date\.now\(\) - backToastAt > 4000/);
});
