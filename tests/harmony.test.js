import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chordAt, positionText, caseReason, playbackMidis, cadenceOf, PRESETS, SUBSTITUTES, FUNCTIONS, recordProgression,
} from '../src/game/harmony.js';
import { parseNote, noteName, midiOf, identifyChord, KEY_IDS } from '../src/core/theory.js';
import { freshTheory } from '../src/core/storage.js';

const N = parseNote;
const names = (ns) => ns.map((n) => noteName(n, { octave: true })).join(' ');

test('C major: I ii iii IV V vi vii° with correctly spelled notes', () => {
  const row = [0, 1, 2, 3, 4, 5, 6].map((d) => { const c = chordAt(N('C'), d); return `${c.numeral}:${c.spelled.map((n) => noteName(n)).join('')}`; });
  assert.deepEqual(row, ['I:CEG', 'ii:DFA', 'iii:EGB', 'IV:FAC', 'V:GBD', 'vi:ACE', 'vii°:BDF']);
});

test('changing the key updates chords and spelling (A major, B♭ major)', () => {
  assert.deepEqual([0, 3, 4].map((d) => chordAt(N('A'), d).symbol), ['A', 'D', 'E']);
  assert.equal(chordAt(N('A'), 6).symbol, 'G♯°');
  assert.deepEqual([1, 4, 0].map((d) => chordAt(N('Bb'), d).symbol), ['Cm', 'F', 'B♭']);
  assert.equal(chordAt(N('Bb'), 0).spelled.map((n) => noteName(n)).join(' '), 'B♭ D F');
});

test('root, bass, inversion and function are different things', () => {
  const root = chordAt(N('C'), 0, { inversion: 0 });
  const first = chordAt(N('C'), 0, { inversion: 1 });
  const second = chordAt(N('C'), 0, { inversion: 2 });
  for (const c of [root, first, second]) {
    assert.equal(noteName(c.root), 'C', 'root never moves');
    assert.equal(c.numeral, 'I', 'function never moves');
    assert.equal(identifyChord(N('C'), c.notes).type, 'maj', 'still C major');
  }
  assert.deepEqual([root, first, second].map((c) => noteName(c.bass)), ['C', 'E', 'G']);
  assert.deepEqual([root, first, second].map((c) => c.figured), ['I', 'I⁶', 'I⁶₄']);
  assert.deepEqual([root, first, second].map((c) => c.slash), ['C', 'C/E', 'C/G']);
  assert.equal(names(first.notes), 'E4 G4 C5');
  assert.equal(positionText(first, 'C'), 'Root C (names the chord: C) · bass E (lowest note) · first inversion (3rd in the bass) · function I⁶ in C major (tonic)');
});

test('seventh chords and their four positions', () => {
  const v7 = [0, 1, 2, 3].map((i) => chordAt(N('C'), 4, { sevenths: true, inversion: i }));
  assert.deepEqual(v7.map((c) => c.figured), ['V⁷', 'V⁶₅', 'V⁴₃', 'V⁴₂']);
  assert.equal(chordAt(N('C'), 6, { sevenths: true }).figured, 'viiø⁷');
  assert.deepEqual(v7.map((c) => noteName(c.bass)), ['G', 'B', 'D', 'F']);
  assert.equal(v7[0].symbol, 'G7');
});

test('playback: the lowest sounding note is the bass of the position', () => {
  for (const k of ['C', 'A', 'Eb', 'F#']) {
    for (let d = 0; d < 7; d++) {
      for (const inv of [0, 1, 2]) {
        const c = chordAt(N(k), d, { inversion: inv });
        const { bass, upper } = playbackMidis(c);
        assert.ok(bass < Math.min(...upper), 'bass below the chord');
        assert.equal(((bass - midiOf(c.bass)) % 12 + 12) % 12, 0, 'bass is the bass note');
        for (let i = 1; i < upper.length; i++) assert.ok(upper[i] > upper[i - 1], 'ascending');
        assert.ok(Math.min(...upper) >= 55 && Math.max(...upper) <= 84, `${k} ${d} ${inv} stays in a comfortable range`);
      }
    }
  }
});

test('why upper/lower case', () => {
  assert.equal(caseReason(chordAt(N('C'), 0)), 'C–E–G: major 3rd + minor 3rd = major, so UPPERCASE I');
  assert.equal(caseReason(chordAt(N('C'), 1)), 'D–F–A: minor 3rd + major 3rd = minor, so lowercase ii');
  assert.equal(caseReason(chordAt(N('C'), 6)), 'B–D–F: minor 3rd + minor 3rd = diminished, so lowercase with ° vii°');
});

test('cadences', () => {
  assert.equal(cadenceOf([0, 3, 4, 0]).id, 'authentic');
  assert.equal(cadenceOf([1, 4, 0]).id, 'authentic');
  assert.equal(cadenceOf([0, 3, 0]).id, 'plagal');
  assert.equal(cadenceOf([0, 3, 4, 5]).id, 'deceptive');
  assert.equal(cadenceOf([0, 5, 3, 4]).id, 'half');
  assert.equal(cadenceOf([0, 1]).id, 'open');
  assert.equal(cadenceOf([0]), null);
});

test('presets use the expected numerals in every key', () => {
  const numerals = (p, k) => p.degrees.map((d) => chordAt(N(k), d).numeral).join('-');
  for (const k of KEY_IDS) {
    assert.equal(numerals(PRESETS[0], k), 'I-IV-V-I');
    assert.equal(numerals(PRESETS[1], k), 'ii-V-I');
  }
});

test('substitutes share a function and two notes', () => {
  for (const [d, subs] of Object.entries(SUBSTITUTES)) {
    for (const s of subs) {
      assert.equal(FUNCTIONS[d], FUNCTIONS[s]);
      const a = chordAt(N('C'), Number(d)).spelled.map((n) => noteName(n));
      const b = chordAt(N('C'), s).spelled.map((n) => noteName(n));
      assert.equal(a.filter((x) => b.includes(x)).length, 2, `${d} and ${s} share two notes`);
    }
  }
});

test('progression rewards: real cadence needed, bridge unlocked by V → I once', () => {
  const th = freshTheory();
  assert.equal(recordProgression(th, [0, 1]).counted, false);
  assert.equal(recordProgression(th, [0, 4, 0, 1]).counted, false, 'open ending does not count');
  let e = recordProgression(th, [0, 3, 4, 5]);
  assert.deepEqual([e.counted, e.unlocks], [true, []]);
  e = recordProgression(th, [0, 3, 4, 0]);
  assert.deepEqual(e.unlocks, ['cadence-bridge']);
  e = recordProgression(th, [1, 4, 0]);
  assert.deepEqual(e.unlocks, []);
  assert.equal(th.progressions, 3);
});
