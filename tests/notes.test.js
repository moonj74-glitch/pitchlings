import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  midiToFreq, freqToMidi, midiToName, analyzeFreq, centsBetween,
  SHARP_NAMES, FLAT_NAMES, BOTH_NAMES, majorScale, CHORDS, pitchClassName, intervalName,
} from '../src/core/notes.js';

test('A4 = 440 Hz and midi 69', () => {
  assert.equal(midiToFreq(69), 440);
  assert.equal(freqToMidi(440), 69);
});

test('octave doubles frequency', () => {
  assert.ok(Math.abs(midiToFreq(81) - 880) < 1e-9);
  assert.ok(Math.abs(midiToFreq(57) - 220) < 1e-9);
});

test('C4 frequency is ~261.63 Hz', () => {
  assert.ok(Math.abs(midiToFreq(60) - 261.6256) < 0.001);
});

test('freqToMidi(midiToFreq(m)) round-trips for full range', () => {
  for (let m = 21; m <= 108; m++) {
    assert.ok(Math.abs(freqToMidi(midiToFreq(m)) - m) < 1e-9, `midi ${m}`);
  }
});

test('all 12 pitch classes have sharp, flat and combined names', () => {
  assert.equal(SHARP_NAMES.length, 12);
  assert.equal(FLAT_NAMES.length, 12);
  assert.equal(BOTH_NAMES.length, 12);
  for (let pc = 0; pc < 12; pc++) {
    assert.ok(SHARP_NAMES[pc].length > 0);
    assert.ok(FLAT_NAMES[pc].length > 0);
    const isAccidental = [1, 3, 6, 8, 10].includes(pc);
    assert.equal(BOTH_NAMES[pc].includes('/'), isAccidental, `pc ${pc} enharmonic display`);
  }
  // Enharmonic pairs
  assert.equal(pitchClassName(1, 'sharp'), 'C♯');
  assert.equal(pitchClassName(1, 'flat'), 'D♭');
  assert.equal(pitchClassName(10, 'sharp'), 'A♯');
  assert.equal(pitchClassName(10, 'flat'), 'B♭');
});

test('midiToName octaves and styles', () => {
  assert.equal(midiToName(69), 'A4');
  assert.equal(midiToName(60), 'C4');
  assert.equal(midiToName(61), 'C♯4');
  assert.equal(midiToName(61, 'flat'), 'D♭4');
  assert.equal(midiToName(61, 'both'), 'C♯/D♭4');
  assert.equal(midiToName(59), 'B3');
  assert.equal(midiToName(72), 'C5');
});

test('analyzeFreq gives cents off nearest semitone', () => {
  const a = analyzeFreq(440);
  assert.equal(a.midi, 69);
  assert.ok(Math.abs(a.cents) < 1e-6);
  const sharp = analyzeFreq(445); // ~19 cents sharp of A4
  assert.equal(sharp.midi, 69);
  assert.ok(sharp.cents > 15 && sharp.cents < 25);
  const b = analyzeFreq(midiToFreq(70) * Math.pow(2, 30 / 1200)); // A#4 +30 cents
  assert.equal(b.midi, 70);
  assert.ok(Math.abs(b.cents - 30) < 0.5, `cents ${b.cents}`);
});

test('centsBetween', () => {
  assert.ok(Math.abs(centsBetween(440, 880) - 1200) < 1e-9);
  assert.ok(Math.abs(centsBetween(440, 440) ) < 1e-9);
  assert.ok(centsBetween(440, 466.16) > 95 && centsBetween(440, 466.16) < 105); // semitone ~100 cents
});

test('scales and chords', () => {
  assert.deepEqual(majorScale(0), [0, 2, 4, 5, 7, 9, 11]); // C major
  assert.deepEqual(CHORDS.major, [0, 4, 7]);
  assert.equal(intervalName(6), 'tritone');
  assert.equal(intervalName(12), 'octave');
});
