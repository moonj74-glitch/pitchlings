// Vocal-range reference data for pitch-measurement features. Pure module —
// no DOM, no WebAudio, no storage — so it is unit-testable in Node.
// Sibling of notes.js; all note math is derived from it, never hardcoded.

import { midiToFreq, midiToName, analyzeFreq } from './notes.js';

// Full audible vocal reference span: MIDI 36 (C2) through 96 (C7). Covers the
// classical bass low E2 (40) through soprano high C6 (84) with margin, and
// brackets the pitch detector's 60-1400 Hz bounds (src/audio/pitchDetect.js).
export const NOTE_TABLE_MIN = 36;
export const NOTE_TABLE_MAX = 96;

// MIDI note number -> { midi, name, freq }. Frequencies are derived via
// midiToFreq (A4 = 440 Hz); names via midiToName (sharp style, C4 = middle C).
const buildNoteTable = () => {
  const table = [];
  for (let midi = NOTE_TABLE_MIN; midi <= NOTE_TABLE_MAX; midi++) {
    table.push(Object.freeze({
      midi,
      name: midiToName(midi),
      freq: midiToFreq(midi),
    }));
  }
  return Object.freeze(table);
};

export const NOTE_TABLE = buildNoteTable();

// Lookup a single note-table entry by MIDI number; null when out of table span.
export const noteAt = (midi) => {
  if (!Number.isInteger(midi) || midi < NOTE_TABLE_MIN || midi > NOTE_TABLE_MAX) return null;
  return NOTE_TABLE[midi - NOTE_TABLE_MIN];
};

// DRAFT — awaiting Jason's confirmation
// Standard classical voice-type ranges. Values below are widely-cited
// general-knowledge approximations, NOT yet confirmed for this game.
// Convention: scientific pitch notation with middle C = C4 = MIDI 60
// (same octave numbering as notes.js midiToName). Bounds are inclusive.
// Tenor convention chosen: B2-A4 (MIDI 47-69); the alternative common
// convention C3-B4 (MIDI 48-71) is noted here pending confirmation.
// Display names are player-facing strings and are equally DRAFT.
export const VOICE_RANGES = Object.freeze([
  { id: 'bass',           name: 'Bass',           low: 40, high: 64 }, // E2-E4
  { id: 'baritone',       name: 'Baritone',       low: 45, high: 69 }, // A2-A4
  { id: 'tenor',          name: 'Tenor',          low: 47, high: 69 }, // B2-A4 (alt: C3-B4 = 48-71)
  { id: 'alto',           name: 'Alto',           low: 53, high: 77 }, // F3-F5
  { id: 'mezzo-soprano',  name: 'Mezzo-soprano',  low: 57, high: 81 }, // A3-A5
  { id: 'soprano',        name: 'Soprano',        low: 60, high: 84 }, // C4-C6
].map((r) => Object.freeze({
  ...r,
  lowName: midiToName(r.low),
  highName: midiToName(r.high),
  lowHz: midiToFreq(r.low),
  highHz: midiToFreq(r.high),
})));

// True when midi is inside the range's inclusive [low, high] MIDI bounds.
// Accepts any { low, high } object (a VOICE_RANGES entry or settings.vocalRange).
export const rangeContains = (range, midi) => midi >= range.low && midi <= range.high;

// True when hz is inside the range's inclusive frequency bounds, derived from
// the range's MIDI low/high via midiToFreq (same derivation as VOICE_RANGES).
export const freqInRange = (range, hz) => hz >= midiToFreq(range.low) && hz <= midiToFreq(range.high);

// Ids of every voice type whose range contains the given MIDI note,
// in VOICE_RANGES table order (bass first). Empty array when none do.
export const voiceRangeFor = (midi) =>
  VOICE_RANGES.filter((r) => rangeContains(r, midi)).map((r) => r.id);

// Pitch-measurement readout for a measured frequency: nearest semitone and
// signed cents off it (positive = sharp). Invalid input (non-finite or
// non-positive Hz) yields null fields.
// Note: an exact half-semitone (+/-50 cents) ties and rounds UP to the higher
// semitone, so +50 cents reads as the next note at -50 cents.
export const describePitch = (hz) => {
  if (typeof hz !== 'number' || !Number.isFinite(hz) || hz <= 0) {
    return { midi: null, name: null, cents: null };
  }
  const a = analyzeFreq(hz);
  return { midi: a.midi, name: a.name, cents: a.cents };
};
