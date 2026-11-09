// Reliability guards for save/reload/recovery and destination integrity:
// progress made on an iPhone (location, theory work, mode choices) must
// survive reload and corruption, and every trail-bar stop must resolve to a
// real route destination.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, migrate, memoryBackend, loadState, saveState } from '../src/core/storage.js';
import { PLACES, placeById, findRoute, migrateLocation, HOME_PLACE } from '../src/map/places.js';
import { catchableCreatures } from '../src/game/data/creatures.js';

test('default state carries a valid location, theory block and note-ID mode', () => {
  const s = defaultState();
  assert.equal(s.location, 'settlement');
  assert.equal(s.theory.key, 'C');
  assert.equal(s.settings.noteIdMode, 'guided');
  assert.ok(Array.isArray(s.theory.unlocks));
});

test('reload round-trip preserves location, theory progress and settings', () => {
  const backend = memoryBackend();
  const s = defaultState();
  s.location = 'workshop';
  s.theory = { ...s.theory, key: 'F#', keysVisited: ['C', 'G', 'F#'], quests: { 'maj-to-min': true }, progressions: 2, unlocks: ['fifths-lantern'], chordsFound: { min: 3 } };
  s.settings.noteIdMode = 'unaided';
  s.collection.push({ uid: 'c1', speciesId: 'staccato', rarity: 'rare', caughtAt: 5, source: 'rhythm', performance: 0.9 });
  assert.equal(saveState(s, backend), true);
  const loaded = loadState(backend);
  assert.equal(loaded.location, 'workshop');
  assert.equal(loaded.theory.key, 'F#');
  assert.deepEqual(loaded.theory.keysVisited, ['C', 'G', 'F#']);
  assert.deepEqual(loaded.theory.quests, { 'maj-to-min': true });
  assert.equal(loaded.theory.progressions, 2);
  assert.deepEqual(loaded.theory.unlocks, ['fifths-lantern']);
  assert.equal(loaded.settings.noteIdMode, 'unaided');
  assert.equal(loaded.collection.length, 1);
});

test('corrupt or hostile save fields recover to safe defaults without losing the rest', () => {
  const m = migrate({
    location: 'DROP TABLE', // not a stop id
    theory: { key: 'H#', keysVisited: ['C', 42, 'x!'], unlocks: 'all', progressions: -3 },
    resources: { shards: 99 },
  });
  assert.equal(m.location, 'settlement');
  assert.equal(m.theory.key, 'C');
  assert.deepEqual(m.theory.keysVisited, ['C']);
  assert.deepEqual(m.theory.unlocks, []);
  assert.equal(m.theory.progressions, 0);
  assert.equal(m.resources.shards, 99);
});

test('migrate never mutates its input', () => {
  const input = { location: 'hall', theory: { key: 'Bb', keysVisited: ['Bb'] } };
  const snapshot = JSON.parse(JSON.stringify(input));
  migrate(input);
  assert.deepEqual(input, snapshot);
});

test('every map place is unique, valid, reachable, and old trail-stop ids still resolve', () => {
  const ids = PLACES.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'place ids unique');
  assert.ok(placeById(HOME_PLACE));
  for (const p of PLACES) assert.ok(findRoute(HOME_PLACE, p.id), `${p.id} reachable from home`);
  // habitats reference real catchable creatures
  const creatureIds = new Set(catchableCreatures().map((c) => c.id));
  for (const p of PLACES.filter((x) => x.kind === 'habitat')) assert.ok(creatureIds.has(p.creatureId), `${p.id} creature`);
  // theory activities each have a place
  for (const kind of ['workshop', 'hall', 'circle']) assert.ok(PLACES.some((p) => p.kind === kind), kind);
  // saves from the trail-bar version land on real places
  for (const old of ['plaza', 'plot', 'shrine-0', 'shrine-1', 'shrine-2', 'shrine-3', 'workshop', 'hall', 'circle']) {
    assert.ok(placeById(migrateLocation(old)), old);
  }
});
