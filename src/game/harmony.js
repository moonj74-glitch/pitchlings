// Harmony Hall model: diatonic chords by Roman numeral, chord positions
// (inversions) and progressions with cadences. Pure module — Node-tested.
//
// Four separate ideas are kept separate on purpose:
//   ROOT      the note the chord is built on and named after (C in C major)
//   BASS      the lowest note actually sounding (E in C/E)
//   INVERSION which chord tone is in the bass (root position, first, second…)
//   FUNCTION  the chord's job in the key, shown by the Roman numeral (I, V…)
import {
  diatonicChords, invertChord, inversionFigure, INVERSION_NAMES, noteName, midiOf, triadThirds, buildChord,
} from '../core/theory.js';

export const FUNCTIONS = { 0: 'tonic', 2: 'tonic', 5: 'tonic', 1: 'predominant', 3: 'predominant', 4: 'dominant', 6: 'dominant' };
export const FUNCTION_TEXT = {
  tonic: 'home: restful',
  predominant: 'moving away: leads toward the dominant',
  dominant: 'tension: wants to resolve home',
};
// Chords that can stand in for each other because they share a job (and two notes).
export const SUBSTITUTES = { 0: [5, 2], 2: [0], 5: [0], 1: [3], 3: [1], 4: [6], 6: [4] };

export const PRESETS = [
  { id: 'I-IV-V-I', degrees: [0, 3, 4, 0], text: 'The classic: home, away, tension, home.' },
  { id: 'ii-V-I', degrees: [1, 4, 0], text: 'The jazz turnaround: predominant, dominant, tonic.' },
  { id: 'I-vi-IV-V', degrees: [0, 5, 3, 4], text: 'The 1950s progression; ends on V, so it wants to go round again.' },
  { id: 'I-V-vi-IV', degrees: [0, 4, 5, 3], text: 'The pop progression.' },
  { id: 'deceptive', degrees: [0, 3, 4, 5], text: 'V goes to vi instead of I: the deceptive cadence.' },
  { id: 'plagal', degrees: [0, 3, 0], text: 'IV to I: the gentle "amen" cadence.' },
];

// The chord at a scale degree, in a position, with every label it needs.
export function chordAt(tonic, degree, { sevenths = false, inversion = 0 } = {}) {
  const dia = diatonicChords(tonic, { sevenths })[degree];
  const rootPitched = { ...dia.root, octave: dia.root.letter >= 5 ? 3 : 4 }; // A and B start an octave lower to stay on the staff
  const rootPosition = buildChord(rootPitched, dia.type);
  const inv = Math.min(inversion, rootPosition.length - 1);
  const voiced = invertChord(rootPosition, inv);
  const fig = inversionFigure(rootPosition.length, inv);
  return {
    degree,
    type: dia.type,
    numeral: dia.numeral,
    // Figured bass replaces a seventh chord's "7": V⁷, V⁶₅, V⁴₃, V⁴₂.
    figured: rootPosition.length === 4 ? `${dia.numeral.replace(/(maj)?7$/, '')}${fig.glyph}` : `${dia.numeral}${fig.glyph}`,
    figureText: fig.text,
    symbol: dia.symbol,
    slash: inv ? `${dia.symbol}/${noteName(voiced[0])}` : dia.symbol,
    root: dia.root,
    bass: voiced[0],
    inversion: inv,
    inversionName: INVERSION_NAMES[inv],
    bassTone: ['root', '3rd', '5th', '7th'][inv],
    function: FUNCTIONS[degree],
    notes: voiced,
    spelled: dia.notes,
  };
}

// One-line explanation of root vs bass vs position vs function.
export function positionText(ch, keyName) {
  return [
    `Root ${noteName(ch.root)} (names the chord: ${ch.symbol})`,
    `bass ${noteName(ch.bass)} (lowest note)`,
    `${ch.inversionName}${ch.inversion ? ` (${ch.bassTone} in the bass)` : ''}`,
    `function ${ch.figured} in ${keyName} major (${ch.function})`,
  ].join(' · ');
}

// Why the numeral is upper- or lower-case (triads).
export function caseReason(ch) {
  const th = triadThirds({ notes: ch.spelled.slice(0, 3) });
  const quality = { maj: 'major', min: 'minor', dim: 'diminished' }[ch.type] ?? ch.type;
  const how = { maj: 'UPPERCASE', min: 'lowercase', dim: 'lowercase with °' }[ch.type] ?? '';
  return `${ch.spelled.slice(0, 3).map((n) => noteName(n)).join('–')}: ${th.lower} + ${th.upper} = ${quality}, so ${how} ${ch.numeral}`;
}

// Notes to play: a bass note an octave below the chord's lowest note, then the chord.
export function playbackMidis(ch) {
  const upper = ch.notes.map(midiOf);
  return { bass: midiOf(ch.bass) - 12, upper };
}

export function cadenceOf(degrees) {
  if (degrees.length < 2) return null;
  const [a, b] = degrees.slice(-2);
  if (a === 4 && b === 0) return { id: 'authentic', name: 'Authentic cadence (V → I)', text: 'Tension resolves home: the strongest ending.' };
  if (a === 3 && b === 0) return { id: 'plagal', name: 'Plagal cadence (IV → I)', text: 'A softer "amen" ending.' };
  if (a === 4 && b === 5) return { id: 'deceptive', name: 'Deceptive cadence (V → vi)', text: 'Expected home, landed on vi instead.' };
  if (b === 4) return { id: 'half', name: 'Half cadence (ends on V)', text: 'Stops on tension, like a question.' };
  if (b === 0) return { id: 'home', name: 'Ends on I', text: 'Home, though not through V or IV.' };
  return { id: 'open', name: 'Open ending', text: 'It does not settle yet: try ending with V → I.' };
}

export const MAX_SLOTS = 8;
export const PROGRESSION_SHARDS = 6;

// Reward a finished progression: needs at least 3 chords and a real cadence.
export function recordProgression(theory, degrees) {
  const cad = cadenceOf(degrees);
  const earned = { shards: 0, unlocks: [], counted: false, cadence: cad };
  if (degrees.length < 3 || !cad || !['authentic', 'plagal', 'deceptive', 'half'].includes(cad.id)) return earned;
  theory.progressions += 1;
  earned.counted = true;
  if (theory.progressions <= 5) earned.shards = PROGRESSION_SHARDS;
  if (cad.id === 'authentic' && !theory.unlocks.includes('cadence-bridge')) {
    theory.unlocks.push('cadence-bridge');
    earned.unlocks.push('cadence-bridge');
  }
  return earned;
}
