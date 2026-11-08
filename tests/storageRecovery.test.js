import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, loadState, migrate, resetState, saveState, SAVE_VERSION } from '../src/core/storage.js';

test('blocked browser storage getter does not prevent loading or resetting', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('SecurityError: storage is blocked'); },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  assert.equal(loadState().version, SAVE_VERSION);
  assert.equal(saveState(defaultState()), false);
  assert.equal(resetState().version, SAVE_VERSION);
});

test('storage method failures are handled without losing the in-memory state', () => {
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota exceeded'); },
    removeItem() { throw new Error('blocked'); },
  };
  const state = defaultState();
  state.resources.shards = 23;
  assert.equal(loadState(blocked).resources.shards, 0);
  assert.equal(saveState(state, blocked), false);
  assert.equal(state.resources.shards, 23);
  assert.equal(resetState(blocked).version, SAVE_VERSION);
});

test('malformed nested save values fall back without discarding valid progress', () => {
  const saved = {
    createdAt: 1234,
    settings: { muted: true, vocalRange: null, micCalibrated: true, inputLatencyMs: 'broken' },
    resources: { shards: 37, notes: 'oops' },
    stats: { noteId: { rounds: 5, correct: 4, totalResponseMs: 'NaN' }, rhythm: [] },
    collection: [null, 4, { speciesId: 'arpeggio', rarity: 'rare', uid: 'c1', caughtAt: 5678 }],
    inventory: { crystal: 1, 'note-tree': 'broken', 'stone-arch': -3 },
    placed: [null, { id: 'b1', itemId: 'crystal', x: 1, z: 2, rotY: null }, { id: 'b2', itemId: 'crystal', x: 'bad', z: 0 }],
    achievements: ['first-catch', null, { id: 'bad' }],
    seenIntro: true,
    playTimeMs: 8000,
  };
  const state = migrate(saved);
  assert.equal(state.resources.shards, 37);
  assert.equal(state.resources.notes, 0);
  assert.equal(state.settings.muted, true);
  assert.deepEqual(state.settings.vocalRange, defaultState().settings.vocalRange);
  assert.equal(state.settings.micCalibrated, false);
  assert.equal(state.settings.inputLatencyMs, 0);
  assert.equal(state.stats.noteId.rounds, 5);
  assert.equal(state.stats.noteId.correct, 4);
  assert.equal(state.stats.noteId.totalResponseMs, 0);
  assert.equal(state.stats.rhythm.rounds, 0);
  assert.deepEqual(state.collection, [saved.collection[2]]);
  assert.deepEqual(state.inventory, { crystal: 1 });
  assert.deepEqual(state.placed, [{ id: 'b1', itemId: 'crystal', x: 1, z: 2, rotY: 0 }]);
  assert.deepEqual(state.achievements, ['first-catch']);
  assert.equal(state.createdAt, 1234);
  assert.equal(state.seenIntro, true);
  assert.equal(state.playTimeMs, 8000);
  assert.equal(saved.placed[1].rotY, null, 'migration must not mutate its source');
});

test('valid calibrated ranges and all original progress fields are preserved', () => {
  const saved = defaultState();
  saved.settings.vocalRange = { low: 55, high: 72 };
  saved.settings.micCalibrated = true;
  saved.settings.inputLatencyMs = -12;
  saved.resources = { shards: 45, notes: 12 };
  saved.collection = [{ uid: 'c2', speciesId: 'fermata', rarity: 'epic', caughtAt: 100, source: 'singMemory', performance: 0.88 }];
  saved.inventory = { 'mushroom-house': 1 };
  saved.placed = [{ id: 'b2', itemId: 'mushroom-house', x: -4.25, z: 6.5, rotY: 2.5 }];
  saved.achievements = ['first-catch'];
  saved.stats.noteId = { attempts: 2, successes: 1, rounds: 8, correct: 6, assisted: 0, totalResponseMs: 14500.5, bestStreak: 3, streak: 0 };
  assert.deepEqual(migrate(saved), saved);
});

test('duplicate placement IDs and invalid range shapes cannot corrupt scene restoration', () => {
  const state = migrate({
    settings: { vocalRange: { low: 80, high: 60 }, micCalibrated: true },
    placed: [
      { id: 'b1', itemId: 'note-tree', x: 3, z: 4 },
      { id: 'b1', itemId: 'note-tree', x: 8, z: 9 },
      { id: 'b3', itemId: 'note-tree', x: Infinity, z: 5 },
    ],
  });
  assert.deepEqual(state.settings.vocalRange, defaultState().settings.vocalRange);
  assert.equal(state.placed.length, 1);
  assert.equal(state.placed[0].x, 3);
  assert.deepEqual(migrate([]).collection, []);
});
