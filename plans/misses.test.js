import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../src/core/storage.js';
import { starfallTargets } from '../src/park/games/logic.js';
import { recordRun } from '../src/park/progress.js';

// Mirror the hint's elimination rule (starfall.js:151-156), not the
// score: use the game's actual award function for every possible run.
test('the losing fixture never has to choose the right answer after a hint', () => {
  const targets = starfallTargets(1);
  const awarded = [0, 0];
  let count = 0;
  function visit(sequence) {
    if (sequence.length < 5) {
      for (const target of targets) {
        if (target !== sequence.at(-1)) visit([...sequence, target]);
      }
      return;
    }
    count++;
    for (const revised of [false, true]) {
      const correct = sequence.filter(answer => {
        const misses = targets.filter(i => i !== answer);
        const first = revised && misses[0] > answer ? misses.at(-1) : misses[0];
        const left = misses.filter(i => first < answer ? i > first : i < first);
        if (revised) assert.ok(left.length, 'must have a second wrong choice');
        return !left.length; // old fallback: click the correct rung
      }).length;
      const state = defaultState();
      const reward = recordRun(state, {
        modeId: 'starfall-intervals', creatureId: 'octave', runId: 'fixture',
        rounds: 5, correct, assisted: correct,
      }, () => 0.4);
      if (reward.creature) awarded[Number(revised)]++;
      if (revised) assert.deepEqual([correct, reward.shards, reward.notes], [0, 2, 1]);
    }
  }
  visit([]);
  assert.equal(count, 324);
  assert.deepEqual(awarded, [9, 0]);
});
