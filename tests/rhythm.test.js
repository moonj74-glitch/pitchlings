import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iois, scoreTapBack, scoreSteadyBeat, gradeOf, patternForLevel, bpmForLevel } from '../src/game/rhythm.js';
import { makeRng } from '../src/core/rng.js';

const BPM = 120;
const BEAT = 60000 / BPM; // 500 ms

test('iois converts onsets to intervals', () => {
  assert.deepEqual(iois([100, 600, 1100, 1600]), [500, 500, 500]);
});

test('perfect tap-back scores 1.0', () => {
  const ref = [1000, 1500, 2000, 2500, 3000];
  const tap = ref.map((t) => t + 137); // constant latency offset
  const r = scoreTapBack(ref, tap);
  assert.equal(r.score, 1);
  assert.equal(r.perTap.every((p) => p.grade === 'perfect'), true);
});

test('constant input latency is cancelled by IOI comparison', () => {
  const ref = [0, 500, 1000, 1500];
  for (const latency of [80, 200, 350]) {
    const r = scoreTapBack(ref, ref.map((t) => t + latency));
    assert.ok(r.score > 0.99, `latency ${latency} should not matter, got ${r.score}`);
  }
});

test('sloppy taps score lower but not zero', () => {
  const ref = [0, 500, 1000, 1500];
  const tap = [0, 620, 1050, 1700]; // ~120ms errors
  const r = scoreTapBack(ref, tap);
  assert.ok(r.score > 0.3 && r.score < 0.95, `score ${r.score}`);
});

test('wrong number of taps is penalized', () => {
  const ref = [0, 500, 1000, 1500, 2000];
  const r = scoreTapBack(ref, [0, 500, 1000]);
  assert.ok(r.score < 0.8, `score ${r.score}`);
  assert.equal(r.extraTaps, 0);
});

test('random tapping scores poorly', () => {
  const ref = [0, 500, 1000, 1500, 2000, 2500];
  const rng = makeRng(7);
  const tap = [0];
  for (let i = 1; i < 6; i++) tap.push(tap[i - 1] + 200 + rng.next() * 800);
  const r = scoreTapBack(ref, tap);
  assert.ok(r.score < 0.6, `score ${r.score}`);
});

test('steady beat: consistent taps at target tempo score high', () => {
  const taps = [];
  for (let i = 0; i < 9; i++) taps.push(i * BEAT);
  const r = scoreSteadyBeat(taps, BPM);
  assert.ok(r.score > 0.95, `score ${r.score} cv ${r.cv}`);
});

test('steady beat: inconsistent taps score low', () => {
  const rng = makeRng(3);
  const taps = [0];
  for (let i = 1; i < 9; i++) taps.push(taps[i - 1] + BEAT * (0.7 + rng.next() * 0.6));
  const r = scoreSteadyBeat(taps, BPM);
  assert.ok(r.score < 0.75, `score ${r.score}`);
});

test('steady beat: right consistency but wrong tempo scores middling', () => {
  const taps = [];
  for (let i = 0; i < 9; i++) taps.push(i * BEAT * 1.25); // 25% too slow, perfectly consistent
  const r = scoreSteadyBeat(taps, BPM);
  assert.ok(r.score < 0.95 && r.score > 0.2, `score ${r.score}`);
});

test('gradeOf labels', () => {
  assert.match(gradeOf(0.95).label, /Perfect/);
  assert.match(gradeOf(0.8).label, /Great/);
  assert.match(gradeOf(0.55).label, /again/);
  assert.match(gradeOf(0.2).label, /Listen/);
});

test('patterns: 4 beats, valid durations, level scaling', () => {
  const rng = makeRng(11);
  for (const lvl of [1, 2, 3, 4, 5]) {
    for (let k = 0; k < 20; k++) {
      const p = patternForLevel(lvl, rng);
      const sum = p.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 4) < 1e-9, `level ${lvl} pattern sums to ${sum}`);
      assert.ok(p.length >= 2 && p.length <= 8);
    }
  }
  assert.ok(bpmForLevel(5) > bpmForLevel(1));
});
