import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadState, saveState, migrate, defaultState, memoryBackend, SAVE_KEY, SAVE_VERSION } from '../src/core/storage.js';

test('fresh state has safe defaults', () => {
  const s = defaultState();
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.resources.shards, 0);
  assert.deepEqual(s.collection, []);
  // Default vocal range must be conservative (never forces straining)
  assert.ok(s.settings.vocalRange.low >= 45 && s.settings.vocalRange.high <= 96);
  assert.ok(s.settings.vocalRange.high - s.settings.vocalRange.low >= 12);
});

test('save/load round-trips through a backend', () => {
  const backend = memoryBackend();
  const s = defaultState();
  s.resources.shards = 42;
  s.collection.push({ uid: 'x', speciesId: 'staccato', rarity: 'common', caughtAt: 1, source: 'rhythm', performance: 0.9 });
  s.placed.push({ id: 'b1', itemId: 'note-tree', x: 1, z: 2, rotY: 0 });
  s.stats.noteId.rounds = 5;
  assert.equal(saveState(s, backend), true);
  const loaded = loadState(backend);
  assert.equal(loaded.resources.shards, 42);
  assert.equal(loaded.collection[0].speciesId, 'staccato');
  assert.equal(loaded.placed[0].itemId, 'note-tree');
  assert.equal(loaded.stats.noteId.rounds, 5);
});

test('corrupted save falls back to defaults', () => {
  const backend = memoryBackend();
  backend.setItem(SAVE_KEY, '{not json!!!');
  const s = loadState(backend);
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.resources.shards, 0);
});

test('missing save returns defaults', () => {
  const s = loadState(memoryBackend());
  assert.equal(s.collection.length, 0);
});

test('migrate fills missing fields and upgrades version', () => {
  const old = { version: 0, resources: { shards: 7 }, stats: { noteId: { rounds: 3 } } };
  const m = migrate(old);
  assert.equal(m.version, SAVE_VERSION);
  assert.equal(m.resources.shards, 7);
  assert.equal(m.stats.noteId.rounds, 3);
  assert.equal(m.stats.rhythm.rounds, 0); // filled
  assert.ok(Array.isArray(m.placed));
});
