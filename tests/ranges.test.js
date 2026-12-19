import { test } from 'node:test';
import assert from 'node:assert/strict';
import { midiToFreq, midiToName, analyzeFreq } from '../src/core/notes.js';
import {
  NOTE_TABLE, NOTE_TABLE_MIN, NOTE_TABLE_MAX, noteAt,
  VOICE_RANGES, rangeContains, freqInRange, voiceRangeFor, describePitch,
} from '../src/core/ranges.js';

test('note table spans MIDI 36-96 with derived names and frequencies', () => {
  assert.equal(NOTE_TABLE_MIN, 36);
  assert.equal(NOTE_TABLE_MAX, 96);
  assert.equal(NOTE_TABLE.length, NOTE_TABLE_MAX - NOTE_TABLE_MIN + 1);
  for (const entry of NOTE_TABLE) {
    assert.equal(entry.name, midiToName(entry.midi));
    assert.equal(entry.freq, midiToFreq(entry.midi)); // exact derivation, not hardcoded
  }
  assert.ok(Object.isFrozen(NOTE_TABLE));
  assert.ok(Object.isFrozen(NOTE_TABLE[0]));
});

test('note table reference points: A4=440, C4~261.63, midi 60 = C4', () => {
  const a4 = noteAt(69);
  assert.equal(a4.name, 'A4');
  assert.equal(a4.freq, 440);
  const c4 = noteAt(60);
  assert.equal(c4.name, 'C4');
  assert.ok(Math.abs(c4.freq - 261.6256) < 0.001);
  // Octave numbering consistent with notes.js: C4=60, C5=72, E2=40, C6=84.
  assert.equal(noteAt(72).name, 'C5');
  assert.equal(noteAt(40).name, 'E2');
  assert.equal(noteAt(84).name, 'C6');
  assert.ok(Math.abs(noteAt(40).freq - 82.4069) < 0.001);
  assert.ok(Math.abs(noteAt(84).freq - 1046.502) < 0.01);
});

test('noteAt returns null outside the table span', () => {
  assert.equal(noteAt(35), null);
  assert.equal(noteAt(97), null);
  assert.equal(noteAt(60.5), null);
  assert.equal(noteAt(NaN), null);
});

test('voice ranges contain their boundary notes and exclude neighbors', () => {
  for (const r of VOICE_RANGES) {
    assert.ok(rangeContains(r, r.low), `${r.id} low boundary`);
    assert.ok(rangeContains(r, r.high), `${r.id} high boundary`);
    assert.ok(!rangeContains(r, r.low - 1), `${r.id} below low`);
    assert.ok(!rangeContains(r, r.high + 1), `${r.id} above high`);
    // Hz bounds derive exactly from midiToFreq.
    assert.equal(r.lowHz, midiToFreq(r.low));
    assert.equal(r.highHz, midiToFreq(r.high));
    assert.equal(r.lowName, midiToName(r.low));
    assert.equal(r.highName, midiToName(r.high));
    assert.ok(Object.isFrozen(r));
  }
  assert.ok(Object.isFrozen(VOICE_RANGES));
});

test('voice range Hz bounds match freqInRange at the edges', () => {
  for (const r of VOICE_RANGES) {
    assert.ok(freqInRange(r, r.lowHz));
    assert.ok(freqInRange(r, r.highHz));
    assert.ok(!freqInRange(r, r.lowHz * 0.99));
    assert.ok(!freqInRange(r, r.highHz * 1.01));
  }
});

test('voiceRangeFor returns expected sets for sample notes', () => {
  // Computed from this table (bass 40-64, baritone 45-69, tenor 47-69,
  // alto 53-77, mezzo 57-81, soprano 60-84), table order.
  assert.deepEqual(voiceRangeFor(40), ['bass']); // E2
  assert.deepEqual(voiceRangeFor(43), ['bass']); // G2, below baritone low
  assert.deepEqual(voiceRangeFor(47), ['bass', 'baritone', 'tenor']); // B2, tenor low boundary
  assert.deepEqual(voiceRangeFor(60), ['bass', 'baritone', 'tenor', 'alto', 'mezzo-soprano', 'soprano']); // C4 in all six
  assert.deepEqual(voiceRangeFor(69), ['baritone', 'tenor', 'alto', 'mezzo-soprano', 'soprano']); // A4, not bass
  assert.deepEqual(voiceRangeFor(81), ['mezzo-soprano', 'soprano']); // A5, mezzo high boundary
  assert.deepEqual(voiceRangeFor(84), ['soprano']); // C6, soprano high boundary
  assert.deepEqual(voiceRangeFor(85), []); // above every range
  assert.deepEqual(voiceRangeFor(39), []); // below every range
});

test('describePitch on exact frequencies gives 0 cents', () => {
  for (const midi of [40, 60, 69, 84]) {
    const d = describePitch(midiToFreq(midi));
    assert.equal(d.midi, midi);
    assert.equal(d.name, midiToName(midi));
    assert.ok(Math.abs(d.cents) < 1e-6, `midi ${midi} cents ${d.cents}`);
  }
});

test('describePitch sign of cents for sharp and flat offsets', () => {
  const sharp = describePitch(midiToFreq(69) * Math.pow(2, 30 / 1200)); // A4 +30 cents
  assert.equal(sharp.midi, 69);
  assert.ok(sharp.cents > 29 && sharp.cents < 31, `cents ${sharp.cents}`);
  const flat = describePitch(midiToFreq(69) * Math.pow(2, -30 / 1200)); // A4 -30 cents
  assert.equal(flat.midi, 69);
  assert.ok(flat.cents < -29 && flat.cents > -31, `cents ${flat.cents}`);
  // Consistent with notes.js analyzeFreq.
  assert.equal(sharp.cents, analyzeFreq(midiToFreq(69) * Math.pow(2, 30 / 1200)).cents);
});

test('describePitch half-semitone tie rounds up to the higher note', () => {
  // Exactly +50 cents ties; Math.round rounds half up, so it reads as the
  // next semitone at -50 cents (documented behavior, matches analyzeFreq).
  const d = describePitch(midiToFreq(69) * Math.pow(2, 50 / 1200));
  assert.equal(d.midi, 70);
  assert.ok(Math.abs(d.cents + 50) < 0.5, `cents ${d.cents}`);
});

test('describePitch edge cases: invalid and out-of-table Hz', () => {
  assert.deepEqual(describePitch(0), { midi: null, name: null, cents: null });
  assert.deepEqual(describePitch(-440), { midi: null, name: null, cents: null });
  assert.deepEqual(describePitch(NaN), { midi: null, name: null, cents: null });
  assert.deepEqual(describePitch(Infinity), { midi: null, name: null, cents: null });
  // Positive Hz outside the note table still describes (detector bounds are
  // 60-1400 Hz, wider than the table at the top end).
  const low = describePitch(30); // below table min C2
  assert.ok(low.midi < NOTE_TABLE_MIN);
  assert.equal(low.name, midiToName(low.midi));
  const high = describePitch(3000); // above table max C7 (~2093 Hz)
  assert.ok(high.midi > NOTE_TABLE_MAX);
  assert.equal(typeof high.cents, 'number');
});
