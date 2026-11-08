import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollRarity, awardForPerformance, RARITIES, addCreature, countBySpecies, checkAchievements, ACHIEVEMENTS, RARITY_MULTIPLIER } from '../src/game/rewards.js';
import { makeRng } from '../src/core/rng.js';
import { defaultState } from '../src/core/storage.js';

test('rarity rolls always return a valid rarity', () => {
  const rng = makeRng(99);
  for (let i = 0; i < 200; i++) {
    assert.ok(RARITIES.includes(rollRarity(rng, Math.random())));
  }
});

test('higher performance shifts distribution toward rarer creatures', () => {
  const count = (perf, seed) => {
    const rng = makeRng(seed);
    const tally = {};
    for (let i = 0; i < 4000; i++) {
      const r = rollRarity(rng, perf);
      tally[r] = (tally[r] ?? 0) + 1;
    }
    return tally;
  };
  const low = count(0.05, 5);
  const high = count(0.98, 5);
  const legendaryRate = (t) => (t.legendary ?? 0) / 4000;
  const epicRate = (t) => (t.epic ?? 0) / 4000;
  assert.ok(legendaryRate(high) > legendaryRate(low), `legendary: high ${legendaryRate(high)} vs low ${legendaryRate(low)}`);
  assert.ok((epicRate(high) + legendaryRate(high)) > (epicRate(low) + legendaryRate(low)));
  // Even at max performance, legendary stays rare (no gambling feel)
  assert.ok(legendaryRate(high) < 0.25, `legendary rate ${legendaryRate(high)} should stay modest`);
});

test('awards scale with performance and are positive', () => {
  const a0 = awardForPerformance(0);
  const a1 = awardForPerformance(1);
  assert.ok(a0.shards >= 3 && a0.notes >= 1);
  assert.ok(a1.shards > a0.shards);
  assert.ok(a1.notes >= a0.notes);
  // clamped
  assert.deepEqual(awardForPerformance(5), awardForPerformance(1));
});

test('collection add/count', () => {
  const coll = [];
  const c = addCreature(coll, { speciesId: 'legato', rarity: 'rare', caughtAt: 1, source: 'singMatch' });
  assert.ok(c.uid);
  addCreature(coll, { speciesId: 'legato', rarity: 'common', caughtAt: 2, source: 'singMatch' });
  assert.equal(countBySpecies(coll, 'legato'), 2);
  assert.equal(countBySpecies(coll, 'tonic'), 0);
});

test('achievements unlock correctly', () => {
  const s = defaultState();
  s.collection.push({ speciesId: 'staccato' });
  let out = checkAchievements(s, 1, 4);
  assert.ok(out.includes(ACHIEVEMENTS.FIRST_CATCH));
  s.collection.push({ speciesId: 'a' }, { speciesId: 'b' }, { speciesId: 'c' });
  out = checkAchievements(s, 3, 4);
  assert.ok(out.includes(ACHIEVEMENTS.COLLECTOR_3));
  s.placed.push({ id: 'b1' });
  out = checkAchievements(s, 3, 4);
  assert.ok(out.includes(ACHIEVEMENTS.BUILDER));
  // no duplicates on re-check
  const again = checkAchievements(s, 3, 4);
  assert.equal(again.length, 0);
});

test('rarity multipliers ordered', () => {
  assert.ok(RARITY_MULTIPLIER.legendary > RARITY_MULTIPLIER.epic);
  assert.ok(RARITY_MULTIPLIER.epic > RARITY_MULTIPLIER.common);
});
