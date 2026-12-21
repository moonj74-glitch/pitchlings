import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_RANGE, comfortRange, centsAnyOctave, foldToTarget, octaveSaid, distanceThatFits } from '../src/core/comfort.js';
import { scoreSustain, scoreSlide, scoreBreath, judgeSungNote, slidePair } from '../src/core/practice.js';
import { midiToFreq } from '../src/core/notes.js';
import { defaultState, migrate } from '../src/core/storage.js';

const sung = (midis, step = 50) => midis.map((m, i) => ({ t: i * step, midi: Math.round(m), cents: (m - Math.round(m)) * 100, rawFreq: midiToFreq(m) }));
const held = (m, ms) => sung(Array(Math.round(ms / 50) + 1).fill(m));

test('a new player needs no range: starter notes are ready', () => {
  assert.deepEqual(comfortRange(defaultState().settings), { low: 60, high: 72, personal: false });
  for (const settings of [undefined, {}, { vocalRange: null }, { micCalibrated: true, vocalRange: { low: 80, high: 60 } }, { micCalibrated: true, vocalRange: { low: 20, high: 30 } }]) {
    assert.deepEqual(comfortRange(settings), { ...STARTER_RANGE, personal: false });
  }
});
test('a range the player chose is used exactly, and older saves keep theirs', () => {
  const s = migrate({ ...defaultState(), settings: { ...defaultState().settings, vocalRange: { low: 48, high: 60 }, micCalibrated: true } });
  assert.deepEqual(comfortRange(s.settings), { low: 48, high: 60, personal: true });
});
test('starter notes count in any octave; the wrong note still does not', () => {
  for (const octave of [-24, -12, 0, 12]) {
    const f = foldToTarget(held(64 + octave, 1200), 64);
    assert.equal(f.octaves + octave / 12, 0);
    assert.equal(scoreSustain(f.frames, 64, { holdMs: 900 }).ok, true);
    assert.equal(scoreBreath(f.frames, 64, { minMs: 1000 }).ok, true);
    assert.equal(judgeSungNote(f.frames, 64).ok, true);
  }
  for (const wrong of [62, 66, 50, 53]) assert.equal(judgeSungNote(foldToTarget(held(wrong, 1200), 64).frames, 64).ok, false);
});
test('a slide an octave down counts; sliding the wrong way or jumping an octave does not', () => {
  const slide = (a, b) => sung(Array.from({ length: 12 }, (_, i) => a + ((b - a) * i) / 11));
  const judge = (frames) => scoreSlide(foldToTarget(frames, 60, 'first').frames, 60, 63).ok;
  assert.equal(judge(slide(60, 63)), true);
  assert.equal(judge(slide(48, 51)), true);
  assert.equal(judge(slide(51, 48)), false);
  assert.equal(judge(sung([48, 48, 48, 63, 63, 63])), false);
});
test('empty or broken takes are passed through without inventing notes', () => {
  assert.deepEqual(foldToTarget([], 60), { frames: [], octaves: 0 });
  assert.deepEqual(foldToTarget(null, 60), { frames: [], octaves: 0 });
  assert.equal(foldToTarget([{ t: 0, midi: NaN, rawFreq: 100 }], 60).octaves, 0);
});
test('live meter: cents ignore the octave but not the note', () => {
  assert.equal(centsAnyOctave(-1200), 0); assert.equal(centsAnyOctave(1230), 30); assert.equal(centsAnyOctave(-1180), 20);
  assert.equal(Math.abs(centsAnyOctave(200)), 200);
});
test('a small personal range gets a shorter slide inside it, or none', () => {
  assert.equal(distanceThatFits({ low: 60, high: 72 }, 7), 7);
  assert.equal(distanceThatFits({ low: 64, high: 66 }, 7), 2);
  assert.equal(distanceThatFits({ low: 65, high: 65 }, 3), 0);
  const p = slidePair({ low: 64, high: 66 }, 2, Math.random);
  assert.ok(p.from >= 64 && p.from <= 66 && p.to >= 64 && p.to <= 66);
});
test('what is said about the octave is kind and correct', () => {
  assert.equal(octaveSaid(0), ''); assert.match(octaveSaid(1), /an octave lower/); assert.match(octaveSaid(-2), /2 octaves higher/);
});
