import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CREATURES, FUTURE_CONCEPTS, validateCreatures, catchableCreatures, creatureById, CHALLENGE_TYPES } from '../src/game/data/creatures.js';
import { RARITIES } from '../src/game/rewards.js';
import { activityForCreature } from '../src/park/catalog.js';
import { ORIGINAL_CREATURE_IDS } from '../src/game/data/creatures.js';

test('creature data is valid and unique', () => {
  assert.deepEqual(validateCreatures(), []);
});

test('all 8 initial concept creatures exist', () => {
  const ids = CREATURES.map((c) => c.id);
  for (const id of ['arpeggio', 'staccato', 'legato', 'crescendo', 'syncopation', 'fermata', 'octave', 'tonic']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
});

test('every creature has a valid challenge type and rarity', () => {
  for (const c of CREATURES) {
    assert.ok(CHALLENGE_TYPES.includes(c.challenge.type), c.id);
    assert.ok(RARITIES.includes(c.baseRarity), c.id);
    assert.ok(c.challenge.rounds >= 3 && c.challenge.rounds <= 8, `${c.id} rounds`);
    assert.ok(c.behavior.type.length > 0);
    assert.ok(c.demo.kind.length > 0);
  }
});

test('every creature is catchable and hosted by a working park mode', () => {
  assert.equal(catchableCreatures().length, CREATURES.length);
  for (const c of CREATURES) {
    const hit = activityForCreature(c.id);
    assert.ok(hit, `${c.id} has an activity`);
    if (c.challenge.type === 'game') assert.equal(hit.mode.id, c.challenge.mode, `${c.id} challenge mode matches its host`);
  }
});

test('the four originals keep their original challenge types', () => {
  const types = Object.fromEntries(ORIGINAL_CREATURE_IDS.map((id) => [id, creatureById(id).challenge.type]));
  assert.deepEqual(types, { arpeggio: 'noteId', staccato: 'rhythm', legato: 'singMatch', fermata: 'singMemory' });
});

test('retained concepts and every former FUTURE_CONCEPT are now creatures', () => {
  for (const id of ['syncopuff', 'dorian-grayfox', 'picardy-tortoise', 'anacrusis-ant', ...FUTURE_CONCEPTS.map((f) => f.id)]) {
    assert.ok(creatureById(id), id);
  }
});

test('milestone challenge coverage: noteId, rhythm, singMatch, singMemory all present', () => {
  const types = new Set(catchableCreatures().map((c) => c.challenge.type));
  for (const t of ['noteId', 'rhythm', 'singMatch', 'singMemory']) assert.ok(types.has(t), t);
});

test('future concepts listed for encyclopedia', () => {
  const names = FUTURE_CONCEPTS.map((f) => f.id);
  for (const id of ['tempo', 'allegro', 'adagio', 'triad', 'tritone', 'harmony', 'chromatic', 'pentatonic', 'modulation', 'counterpoint', 'polyrhythm']) {
    assert.ok(names.includes(id), id);
  }
});

test('creatureById lookup', () => {
  assert.equal(creatureById('staccato').name, 'Staccato');
  assert.equal(creatureById('nope'), null);
});

test('every creature description teaches its concept (non-trivial text)', () => {
  for (const c of CREATURES) {
    assert.ok(c.description.length > 80, `${c.id} description too short`);
    assert.ok(c.description.toLowerCase().includes(c.concept.split(' ')[0].toLowerCase().slice(0, 5)) || c.description.length > 100, c.id);
  }
});
