// Which notes to ask a singer for, and how to hear them kindly. Pure module — unit-tested in Node.
//
// Nobody has to measure their voice to play. Until a player chooses to set a comfortable range,
// singing games use a small set of starter notes in the middle of the staff, and count the note in
// whatever octave the singer finds easy. Setting a personal range stays optional, happens only on
// this device, and then the games use exactly those notes in exactly that octave.
//
// DRAFT — awaiting Jason's confirmation: the player-facing sentences exported here.
import { singRange } from './practice.js';

export const STARTER_RANGE = Object.freeze({ low: 60, high: 72 }); // C4-C5: one octave from middle C
export const ANY_OCTAVE_NOTE = 'Sing it in whichever octave feels easy. Never strain.';

// { low, high, personal }. Always usable: a missing, damaged or unsupported saved range means starter notes.
export function comfortRange(settings) {
  const own = settings?.micCalibrated === true ? singRange(settings) : null;
  return own ? { ...own, personal: true } : { ...STARTER_RANGE, personal: false };
}

export function sameComfort(a, b) {
  return a.personal === b.personal && a.low === b.low && a.high === b.high;
}

// Cents from the target, ignoring which octave was sung (always within +/-600).
export const centsAnyOctave = (cents) => cents - 1200 * Math.round(cents / 1200);

// Moves a whole take by whole octaves so that its reference frame is as near `targetMidi` as it can be.
// One shift for the whole take, so a leap in the middle still sounds like a leap.
// `anchor`: 'median' for held notes, 'first' for slides (the first note is the one being matched).
export function foldToTarget(frames, targetMidi, anchor = 'median') {
  const voiced = (frames ?? []).filter((f) => f && Number.isFinite(f.midi) && Number.isFinite(f.rawFreq) && f.rawFreq > 0);
  if (!voiced.length) return { frames: frames ?? [], octaves: 0 };
  let ref;
  if (anchor === 'first') ref = voiced.reduce((a, b) => (b.t < a.t ? b : a)).midi;
  else { const m = voiced.map((f) => f.midi).sort((a, b) => a - b); ref = m[Math.floor(m.length / 2)]; }
  const octaves = Math.round((targetMidi - ref) / 12);
  if (!octaves) return { frames, octaves: 0 };
  return { frames: voiced.map((f) => ({ ...f, midi: f.midi + 12 * octaves, rawFreq: f.rawFreq * 2 ** octaves })), octaves };
}

// "You sang it an octave lower, and that counts." Empty when the octave matched.
export function octaveSaid(octaves) {
  if (!octaves) return '';
  const n = Math.abs(octaves);
  return ` You sang it ${n === 1 ? 'an octave' : `${n} octaves`} ${octaves > 0 ? 'lower' : 'higher'}, and that counts.`;
}

// The longest distance (up to `want` semitones) that fits a narrow range; 0 when even `least` does not fit.
export const distanceThatFits = (range, want, least = 2) => {
  const room = range.high - range.low;
  return room >= want ? want : room >= least ? room : 0;
};
