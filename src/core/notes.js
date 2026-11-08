// Musical note math. Pure module — no DOM, no WebAudio — so it is unit-testable in Node.

export const A4_MIDI = 69;
export const A4_FREQ = 440;

export const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
// Combined display names for UI that must support both sharp and flat naming.
export const BOTH_NAMES = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
export const PLAIN_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const midiToFreq = (midi) => A4_FREQ * Math.pow(2, (midi - A4_MIDI) / 12);

export const freqToMidi = (freq) => A4_MIDI + 12 * Math.log2(freq / A4_FREQ);

export const freqToMidiRounded = (freq) => Math.round(freqToMidi(freq));

export const midiToName = (midi, style = 'sharp') => {
  const names = style === 'flat' ? FLAT_NAMES : style === 'both' ? BOTH_NAMES : style === 'plain' ? PLAIN_NAMES : SHARP_NAMES;
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  const octave = Math.floor(Math.round(midi) / 12) - 1;
  return `${names[pc]}${octave}`;
};

// Signed cents difference from f1 to f2 (positive = f2 is sharper).
export const centsBetween = (f1, f2) => 1200 * Math.log2(f2 / f1);

// Nearest note info for a measured frequency.
export const analyzeFreq = (freq, style = 'sharp') => {
  const midiFloat = freqToMidi(freq);
  const midi = Math.round(midiFloat);
  return {
    freq,
    midi,
    midiFloat,
    cents: (midiFloat - midi) * 100, // signed cents off the nearest semitone
    name: midiToName(midi, style),
    nameBoth: midiToName(midi, 'both'),
    pitchClass: ((midi % 12) + 12) % 12,
  };
};

export const pitchClassName = (pc, style = 'sharp') => {
  const names = style === 'flat' ? FLAT_NAMES : style === 'both' ? BOTH_NAMES : SHARP_NAMES;
  return names[((pc % 12) + 12) % 12];
};

export const isEnharmonicPair = (pcA, pcB) => (((pcA - pcB) % 12) + 12) % 12 === 0;

// Semitone interval name (for encyclopedia demos / future interval training).
const INTERVAL_NAMES = {
  0: 'unison', 1: 'minor 2nd', 2: 'major 2nd', 3: 'minor 3rd', 4: 'major 3rd',
  5: 'perfect 4th', 6: 'tritone', 7: 'perfect 5th', 8: 'minor 6th', 9: 'major 6th',
  10: 'minor 7th', 11: 'major 7th', 12: 'octave',
};
export const intervalName = (semitones) => {
  const m = ((semitones % 12) + 12) % 12;
  if (m === 0) return semitones === 0 ? 'unison' : 'octave';
  return INTERVAL_NAMES[m] ?? `${semitones} semitones`;
};

export const clampMidi = (midi, lo, hi) => Math.max(lo, Math.min(hi, midi));

export const midiInRange = (midi, lo, hi) => midi >= lo && midi <= hi;

// Major scale pitch classes starting from tonic pc.
export const majorScale = (tonicPc) => [0, 2, 4, 5, 7, 9, 11].map((s) => (tonicPc + s) % 12);

// Natural minor scale pitch classes.
export const minorScale = (tonicPc) => [0, 2, 3, 5, 7, 8, 10].map((s) => (tonicPc + s) % 12);

// Common chord qualities as semitone offsets from root.
export const CHORDS = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
  sus4: [0, 5, 7],
  dominant7: [0, 4, 7, 10],
  major7: [0, 4, 7, 11],
  minor7: [0, 3, 7, 10],
};
