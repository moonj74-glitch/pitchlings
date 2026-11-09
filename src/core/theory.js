// Spelled music theory. Pure module (no DOM, no audio) — unit-tested in Node.
//
// Notes are SPELLED: a letter plus an accidental, so C♯ and D♭ stay different
// notes even though they sound the same. Pitched notes add an octave
// (scientific pitch: C4 = middle C = MIDI 60; the octave belongs to the
// letter, so B♯3 = MIDI 60 and C♭4 = MIDI 59).
//
// This is the shared layer for the Chord Workshop, Harmony Hall, Circle of
// Fifths and later pitched staff reading.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const mod = (n, m) => ((n % m) + m) % m;

// ---------------- notes ----------------
export function note(letter, acc = 0, octave = undefined) {
  const l = typeof letter === 'number' ? letter : LETTERS.indexOf(letter.toUpperCase());
  if (l < 0) throw new Error(`bad letter ${letter}`);
  return octave === undefined ? { letter: l, acc } : { letter: l, acc, octave };
}

// 'C', 'F#', 'Bb', 'F♯', 'B♭', 'Ebb', 'Fx', 'C#4', 'Bb3'
export function parseNote(text) {
  const m = /^([A-Ga-g])(x|##|#|♯|♯♯|𝄪|bb|b|♭|♭♭|𝄫|♮)?(-?\d+)?$/.exec(String(text).trim());
  if (!m) throw new Error(`cannot read note "${text}"`);
  const accText = m[2] ?? '';
  const acc = { '': 0, '♮': 0, '#': 1, '♯': 1, '##': 2, '♯♯': 2, x: 2, '𝄪': 2, b: -1, '♭': -1, bb: -2, '♭♭': -2, '𝄫': -2 }[accText];
  return note(m[1], acc, m[3] === undefined ? undefined : Number(m[3]));
}

export const pc = (n) => mod(LETTER_PC[n.letter] + n.acc, 12);
export const midiOf = (n) => (n.octave + 1) * 12 + LETTER_PC[n.letter] + n.acc;
export const sameSpelling = (a, b) => a.letter === b.letter && a.acc === b.acc;
export const samePitch = (a, b) => midiOf(a) === midiOf(b);

export function accidentalText(acc, { natural = false } = {}) {
  if (acc === 0) return natural ? '♮' : '';
  if (acc > 0) return '♯'.repeat(acc);
  return '♭'.repeat(-acc);
}
export function noteName(n, { octave = false } = {}) {
  return `${LETTERS[n.letter]}${accidentalText(n.acc)}${octave && n.octave !== undefined ? n.octave : ''}`;
}

// ---------------- intervals ----------------
// steps = letter distance (0 = unison, 2 = third…), semis = semitones.
export const INTERVALS = {
  P1: { steps: 0, semis: 0, name: 'root' },
  m2: { steps: 1, semis: 1, name: 'minor 2nd' },
  M2: { steps: 1, semis: 2, name: 'major 2nd' },
  m3: { steps: 2, semis: 3, name: 'minor 3rd' },
  M3: { steps: 2, semis: 4, name: 'major 3rd' },
  P4: { steps: 3, semis: 5, name: 'perfect 4th' },
  A4: { steps: 3, semis: 6, name: 'augmented 4th' },
  d5: { steps: 4, semis: 6, name: 'diminished 5th' },
  P5: { steps: 4, semis: 7, name: 'perfect 5th' },
  A5: { steps: 4, semis: 8, name: 'augmented 5th' },
  m6: { steps: 5, semis: 8, name: 'minor 6th' },
  M6: { steps: 5, semis: 9, name: 'major 6th' },
  d7: { steps: 6, semis: 9, name: 'diminished 7th' },
  m7: { steps: 6, semis: 10, name: 'minor 7th' },
  M7: { steps: 6, semis: 11, name: 'major 7th' },
};

// Transpose a (pitched or unpitched) note up by an interval, spelling it from
// the letter distance — so A + M3 = C♯ (never D♭) and A + d5 = E♭.
export function transpose(n, interval) {
  const iv = typeof interval === 'string' ? INTERVALS[interval] : interval;
  const letterAbs = n.letter + iv.steps;
  const letter = letterAbs % 7;
  if (n.octave === undefined) {
    const acc = mod(LETTER_PC[n.letter] + n.acc + iv.semis - LETTER_PC[letter] + 6, 12) - 6;
    return { letter, acc };
  }
  const octave = n.octave + Math.floor(letterAbs / 7);
  const target = midiOf(n) + iv.semis;
  return { letter, acc: target - midiOf({ letter, acc: 0, octave }), octave };
}

// Interval from a root to a note above it, as { steps, semis } (within an octave).
export function intervalBetween(root, n) {
  const steps = mod(n.letter - root.letter, 7);
  const semis = mod(pc(n) - pc(root), 12);
  return { steps, semis };
}
export function intervalKey(root, n) {
  const { steps, semis } = intervalBetween(root, n);
  return Object.keys(INTERVALS).find((k) => INTERVALS[k].steps === steps && INTERVALS[k].semis === semis) ?? null;
}

// ---------------- chords ----------------
// Data-driven chord types. `level` orders them simple → advanced.
export const CHORD_TYPES = {
  maj: { name: 'major', symbol: '', intervals: ['P1', 'M3', 'P5'], level: 1 },
  min: { name: 'minor', symbol: 'm', intervals: ['P1', 'm3', 'P5'], level: 1 },
  five: { name: 'power chord (5)', symbol: '5', intervals: ['P1', 'P5'], level: 1 },
  sus4: { name: 'suspended 4th', symbol: 'sus4', intervals: ['P1', 'P4', 'P5'], level: 2 },
  sus2: { name: 'suspended 2nd', symbol: 'sus2', intervals: ['P1', 'M2', 'P5'], level: 2 },
  dim: { name: 'diminished', symbol: '°', intervals: ['P1', 'm3', 'd5'], level: 3 },
  aug: { name: 'augmented', symbol: '+', intervals: ['P1', 'M3', 'A5'], level: 3 },
  dom7: { name: 'dominant 7th', symbol: '7', intervals: ['P1', 'M3', 'P5', 'm7'], level: 2 },
  maj7: { name: 'major 7th', symbol: 'maj7', intervals: ['P1', 'M3', 'P5', 'M7'], level: 2 },
  min7: { name: 'minor 7th', symbol: 'm7', intervals: ['P1', 'm3', 'P5', 'm7'], level: 2 },
  six: { name: 'major 6th', symbol: '6', intervals: ['P1', 'M3', 'P5', 'M6'], level: 4 },
  min6: { name: 'minor 6th', symbol: 'm6', intervals: ['P1', 'm3', 'P5', 'M6'], level: 4 },
  m7b5: { name: 'half-diminished 7th', symbol: 'ø7', intervals: ['P1', 'm3', 'd5', 'm7'], level: 3 },
  dim7: { name: 'diminished 7th', symbol: '°7', intervals: ['P1', 'm3', 'd5', 'd7'], level: 3 },
  minMaj7: { name: 'minor-major 7th', symbol: 'm(maj7)', intervals: ['P1', 'm3', 'P5', 'M7'], level: 4 },
  sus4dom7: { name: '7 suspended 4th', symbol: '7sus4', intervals: ['P1', 'P4', 'P5', 'm7'], level: 4 },
  aug7: { name: 'augmented 7th', symbol: '+7', intervals: ['P1', 'M3', 'A5', 'm7'], level: 4 },
};

const semisKey = (arr) => [...new Set(arr.map((s) => mod(s, 12)))].sort((a, b) => a - b).join(',');
const TYPE_BY_SEMIS = new Map(Object.entries(CHORD_TYPES).map(([k, t]) => [semisKey(t.intervals.map((i) => INTERVALS[i].semis)), k]));

// Build a chord: root (pitched or not) + type key → spelled notes, root first.
export function buildChord(root, type) {
  const t = CHORD_TYPES[type];
  if (!t) throw new Error(`unknown chord type ${type}`);
  return t.intervals.map((iv) => transpose(root, iv));
}

export function chordSymbol(root, type) { return `${noteName(root)}${CHORD_TYPES[type].symbol}`; }
export function chordLongName(root, type) { return `${noteName(root)} ${CHORD_TYPES[type].name}`; }

// What chord do these notes make above this root? Identified by sound
// (semitones above the root). Returns { type, misspelled: [...] } or null.
// `misspelled` lists notes that sound right but use an unusual letter
// (e.g. D♭ where the chord is normally written with C♯).
export function identifyChord(root, notes) {
  const semis = notes.map((n) => mod(pc(n) - pc(root), 12));
  if (!semis.includes(0)) return null;
  const type = TYPE_BY_SEMIS.get(semisKey(semis)) ?? null;
  if (!type) return null;
  const expected = buildChord({ letter: root.letter, acc: root.acc }, type);
  const misspelled = notes.filter((n) => {
    const e = expected.find((x) => pc(x) === pc(n));
    return e && !sameSpelling(e, n);
  }).map((n) => ({ written: n, usual: expected.find((x) => pc(x) === pc(n)) }));
  return { type, misspelled };
}

// Describe how each note relates to the root ("major 3rd", …).
export function chordToneNames(root, notes) {
  return notes.map((n) => {
    const k = intervalKey(root, n);
    if (k) return INTERVALS[k].name;
    const { semis } = intervalBetween(root, n);
    return `${semis} semitones above the root`;
  });
}

// ---------------- inversions ----------------
export const INVERSION_NAMES = ['root position', 'first inversion', 'second inversion', 'third inversion'];
const FIGURES = { 3: ['', '6', '6/4'], 4: ['7', '6/5', '4/3', '4/2'] };
const FIGURE_GLYPHS = { '': '', 6: '⁶', '6/4': '⁶₄', 7: '⁷', '6/5': '⁶₅', '4/3': '⁴₃', '4/2': '⁴₂' };

// Re-voice a root-position pitched chord: move the lowest n notes up an octave.
// The ROOT never changes; the BASS (lowest note) does.
export function invertChord(notes, n) {
  const k = mod(n, notes.length);
  const out = notes.map((x) => ({ ...x }));
  for (let i = 0; i < k; i++) out[i] = { ...out[i], octave: out[i].octave + 1 };
  return [...out.slice(k), ...out.slice(0, k)];
}
export function inversionFigure(noteCount, inversion) {
  const f = FIGURES[noteCount]?.[inversion] ?? '';
  return { text: f, glyph: FIGURE_GLYPHS[f] ?? '' };
}

// ---------------- keys ----------------
const MAJOR_SEMIS = [0, 2, 4, 5, 7, 9, 11];
// Spelled major scale: seven consecutive letters, whole/half-step pattern W W H W W W H.
export function majorScale(tonic) {
  return MAJOR_SEMIS.map((s, i) => {
    const letter = (tonic.letter + i) % 7;
    const acc = mod(pc(tonic) + s - LETTER_PC[letter] + 6, 12) - 6;
    return tonic.octave === undefined ? { letter, acc } : transpose(tonic, { steps: i, semis: s });
  });
}

const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
// Key signature of a major key, derived from its spelled scale.
export function keySignature(tonic) {
  const scale = majorScale(tonic);
  const sharps = scale.filter((n) => n.acc > 0).length;
  const flats = scale.filter((n) => n.acc < 0).length;
  if (scale.some((n) => Math.abs(n.acc) > 1) || (sharps && flats)) return null; // theoretical key
  if (sharps) return { kind: 'sharp', count: sharps, notes: SHARP_ORDER.slice(0, sharps).map((l) => note(l, 1)) };
  if (flats) return { kind: 'flat', count: flats, notes: FLAT_ORDER.slice(0, flats).map((l) => note(l, -1)) };
  return { kind: 'none', count: 0, notes: [] };
}
export function keySignatureText(sig) {
  if (!sig || sig.kind === 'none') return 'no sharps or flats';
  return `${sig.count} ${sig.kind}${sig.count === 1 ? '' : 's'}: ${sig.notes.map((n) => noteName(n)).join(' ')}`;
}

// The circle of fifths: 12 positions clockwise from C. Each position has the
// usual major key, its relative minor, and an enharmonic alternative where
// one exists (B = C♭, F♯ = G♭, D♭ = C♯).
const CIRCLE_TONICS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const CIRCLE_ALT = { 5: 'Cb', 6: 'Gb', 7: 'C#' };
export const CIRCLE = CIRCLE_TONICS.map((t, i) => {
  const tonic = parseNote(t);
  return {
    index: i,
    tonic,
    alt: CIRCLE_ALT[i] ? parseNote(CIRCLE_ALT[i]) : null,
    relativeMinor: majorScale(tonic)[5],
  };
});
export const KEY_IDS = [...CIRCLE.map((c) => noteName(c.tonic)), ...CIRCLE.filter((c) => c.alt).map((c) => noteName(c.alt))];

export function circleIndexOf(tonic) {
  return CIRCLE.findIndex((c) => pc(c.tonic) === pc(tonic));
}
// Neighbours on the circle: clockwise = dominant key (one more sharp / one
// fewer flat), counter-clockwise = subdominant key.
// The neighbours ARE the key's 5th and 4th degrees, so they come out spelled
// to match the key (F♯ → C♯ and B; G♭ → D♭ and C♭).
export function circleNeighbours(tonic) {
  const scale = majorScale({ letter: tonic.letter, acc: tonic.acc });
  return { dominant: scale[4], subdominant: scale[3], clockwise: scale[4], counterClockwise: scale[3] };
}
export function relativeMinor(tonic) { return majorScale(tonic)[5]; }

// ---------------- diatonic harmony ----------------
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
// Roman numeral for a scale degree (0-based) and chord type: uppercase =
// major, lowercase = minor, ° = diminished, + = augmented, ø = half-diminished.
export function romanNumeral(degree, type) {
  const base = ROMAN[degree];
  switch (type) {
    case 'maj': return base;
    case 'min': return base.toLowerCase();
    case 'dim': return `${base.toLowerCase()}°`;
    case 'aug': return `${base}+`;
    case 'dom7': return `${base}7`;
    case 'maj7': return `${base}maj7`;
    case 'min7': return `${base.toLowerCase()}7`;
    case 'm7b5': return `${base.toLowerCase()}ø7`;
    case 'dim7': return `${base.toLowerCase()}°7`;
    default: return base;
  }
}

// The seven diatonic chords of a major key, stacked in thirds from the scale.
export function diatonicChords(tonic, { sevenths = false } = {}) {
  const scale = majorScale({ letter: tonic.letter, acc: tonic.acc });
  return scale.map((root, degree) => {
    const notes = [0, 2, 4, ...(sevenths ? [6] : [])].map((k) => scale[(degree + k) % 7]);
    const { type } = identifyChord(root, notes);
    return { degree, root, notes, type, numeral: romanNumeral(degree, type), symbol: chordSymbol(root, type) };
  });
}

// Why a numeral is upper/lower case: the two stacked thirds of the triad.
export function triadThirds(chord) {
  const [r, t, f] = chord.notes;
  const lower = intervalKey(r, t), upper = intervalKey(t, f);
  return { lower: INTERVALS[lower].name, upper: INTERVALS[upper].name, lowerKey: lower, upperKey: upper };
}

// ---------------- voicing helpers ----------------
// Put an unpitched root in a comfortable treble octave and build the chord.
export function voicedChord(root, type, octave = 4) {
  const r = { letter: root.letter, acc: root.acc, octave: root.octave ?? octave };
  return buildChord(r, type);
}
// Sort pitched notes low → high.
export const byPitch = (notes) => [...notes].sort((a, b) => midiOf(a) - midiOf(b) || a.letter - b.letter);
