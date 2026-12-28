// Pure rules for the park games (no DOM, no audio) — unit-tested in Node.
import { note, transpose, noteName, midiOf, identifyChord, CHORD_TYPES, INTERVALS } from '../../core/theory.js';

// ---------------- timing ----------------
// Match taps to expected onset times (both in ms). A constant offset (device or
// Bluetooth latency, up to ±150 ms) is removed first by taking the median
// difference, so steady players are not punished for their hardware.
export function matchTimes(expected, taps, { tol = 110, allowOffset = true } = {}) {
  const used = new Set();
  const pairs = [];
  const nearest = (t, offset) => {
    let best = -1;
    let bestErr = Infinity;
    expected.forEach((e, i) => {
      if (used.has(i)) return;
      const err = Math.abs(t - offset - e);
      if (err < bestErr) { bestErr = err; best = i; }
    });
    return { i: best, err: bestErr };
  };
  let offset = 0;
  if (allowOffset && taps.length && expected.length) {
    const diffs = taps.map((t) => {
      let d = Infinity;
      for (const e of expected) if (Math.abs(t - e) < Math.abs(d)) d = t - e;
      return d;
    }).sort((a, b) => a - b);
    const med = diffs[Math.floor(diffs.length / 2)];
    if (Math.abs(med) <= 150) offset = med;
  }
  let extra = 0;
  for (const t of taps) {
    const { i, err } = nearest(t, offset);
    if (i >= 0 && err <= tol) { used.add(i); pairs.push({ expected: i, errMs: Math.round(err) }); } else extra++;
  }
  const hits = used.size;
  return { hits, missed: expected.length - hits, extra, offset: Math.round(offset), pairs, accuracy: expected.length ? hits / expected.length : 0 };
}

// Keeping a beat going with no clicks: tempo from the mean inter-tap interval,
// steadiness from its variation.
export function scoreContinuation(tapsMs, bpm) {
  const iois = [];
  for (let i = 1; i < tapsMs.length; i++) iois.push(tapsMs[i] - tapsMs[i - 1]);
  if (iois.length < 3) return { ok: false, enough: false };
  const target = 60000 / bpm;
  const mean = iois.reduce((a, b) => a + b, 0) / iois.length;
  const sd = Math.sqrt(iois.reduce((a, b) => a + (b - mean) ** 2, 0) / iois.length);
  const tempoErr = (mean - target) / target; // + slower, - faster
  const cv = sd / mean;
  const tappedBpm = Math.round(60000 / mean);
  return { enough: true, tappedBpm, tempoErr, cv, iois, target, ok: Math.abs(tempoErr) <= 0.08 && cv <= 0.12 };
}

// Off-beat taps: where did each tap fall within its beat? phase 0 = on the
// beat, 0.5 = exactly on the "and".
export function scoreOffbeats(tapsMs, firstBeatMs, beatMs, beats) {
  const ands = Array.from({ length: beats }, (_, i) => firstBeatMs + (i + 0.5) * beatMs);
  const onBeats = Array.from({ length: beats + 1 }, (_, i) => firstBeatMs + i * beatMs);
  const tol = Math.min(120, beatMs * 0.2);
  const m = matchTimes(ands, tapsMs, { tol });
  const onBeat = tapsMs.filter((t) => onBeats.some((b) => Math.abs(t - m.offset - b) <= tol)).length;
  return { ...m, onBeat, ok: m.hits >= Math.ceil(beats * 0.75) && onBeat <= 1 && m.extra <= 2 };
}

// Polyrhythm: expected left and right hits for `cycles` cycles of a:b.
export function polyGrid(a, b, cycleMs, cycles, startMs = 0) {
  const left = [];
  const right = [];
  for (let c = 0; c < cycles; c++) {
    for (let i = 0; i < a; i++) left.push(startMs + c * cycleMs + (i * cycleMs) / a);
    for (let i = 0; i < b; i++) right.push(startMs + c * cycleMs + (i * cycleMs) / b);
  }
  return { left, right };
}
export function scorePoly(grid, leftTaps, rightTaps, tol = 100) {
  const L = matchTimes(grid.left, leftTaps, { tol, allowOffset: false });
  const R = matchTimes(grid.right, rightTaps, { tol, allowOffset: false });
  const total = grid.left.length + grid.right.length;
  const hits = L.hits + R.hits;
  return { left: L, right: R, accuracy: hits / total, ok: hits / total >= 0.75 && L.extra + R.extra <= 3 };
}

// ---------------- intervals (Starfall Landing) ----------------
export const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11, 12];
export const DEGREE_NAMES = ['same note (unison)', '2nd', '3rd', '4th', '5th', '6th', '7th', 'octave'];
export function rungMidi(homeMidi, rung) { return homeMidi + MAJOR_STEPS[rung]; }
export function rungText(rung) { return rung === 0 ? 'the same note' : rung === 7 ? 'an octave — same name, twice as fast' : `a ${DEGREE_NAMES[rung]}`; }
export function starfallTargets(level) {
  if (level <= 1) return [0, 2, 4, 7];
  return [0, 1, 2, 3, 4, 5, 6, 7];
}
export const SEMITONE_NAMES = ['unison', 'minor 2nd', 'major 2nd', 'minor 3rd', 'major 3rd', 'perfect 4th', 'tritone',
  'perfect 5th', 'minor 6th', 'major 6th', 'minor 7th', 'major 7th', 'octave'];
export function riftTargets(level) {
  if (level <= 1) return [5, 6, 7];
  if (level === 2) return [4, 5, 6, 7, 12];
  return [3, 4, 5, 6, 7, 8, 12];
}
// How a built interval resolves: the tritone leans outward to a 6th.
export function resolutionOf(semis) {
  if (semis === 6) return { low: -1, high: +1, text: 'Each note leans out by a half step and the tension melts into a 6th.' };
  return null;
}

// ---------------- tuning ----------------
export function centsLabel(c) {
  const r = Math.round(c);
  if (Math.abs(r) <= 3) return 'right in tune';
  return `${Math.abs(r)} cents ${r > 0 ? 'sharp (too high)' : 'flat (too low)'}`;
}
export function tuningTolerance(level) { return level <= 1 ? 22 : level === 2 ? 15 : 12; }
export const beatRate = (f1, f2) => Math.abs(f1 - f2);

// ---------------- pentatonic chorus ----------------
export const PENTA = [0, 2, 4, 7, 9]; // do re mi sol la
export const PENTA_NAMES = ['do', 're', 'mi', 'sol', 'la'];
export function makeCall(level, rng) {
  const len = level <= 1 ? 3 : level === 2 ? 4 : 5;
  const out = [];
  let cur = Math.floor(rng() * 5);
  for (let i = 0; i < len; i++) {
    out.push(cur);
    const step = [-2, -1, 1, 2, 1, -1][Math.floor(rng() * 6)];
    cur = Math.max(0, Math.min(4, cur + step));
  }
  return out;
}
export function compareEcho(call, answer) {
  const per = call.map((n, i) => answer[i] === n);
  return { per, ok: answer.length === call.length && per.every(Boolean), firstWrong: per.indexOf(false) };
}

// Counterpoint for children: every pair sweet, some contrary motion, and
// (from level 3) no parallel 5ths or octaves: the same interval twice with both voices
// moving the same way. Moving against each other is what the game asks for.
const SWEET = new Set([0, 3, 4, 7, 8, 9]);
export function intervalClass(upper, lower) { return ((upper - lower) % 12 + 12) % 12; }
export function checkWeave(upperMidis, lowerMidis, level = 1) {
  const problems = [];
  const per = upperMidis.map((u, i) => {
    const l = lowerMidis[i];
    if (l == null) { problems.push({ beat: i, kind: 'empty' }); return false; }
    if (l >= u) { problems.push({ beat: i, kind: 'above' }); return false; }
    const ic = intervalClass(u, l);
    if (!SWEET.has(ic)) { problems.push({ beat: i, kind: 'clash', ic }); return false; }
    return true;
  });
  let contrary = 0;
  for (let i = 1; i < upperMidis.length; i++) {
    const du = Math.sign(upperMidis[i] - upperMidis[i - 1]);
    const dl = Math.sign((lowerMidis[i] ?? 0) - (lowerMidis[i - 1] ?? 0));
    if (du && dl && du !== dl) contrary++;
    if (level >= 3 && lowerMidis[i] != null && lowerMidis[i - 1] != null) {
      const a = intervalClass(upperMidis[i - 1], lowerMidis[i - 1]);
      const b = intervalClass(upperMidis[i], lowerMidis[i]);
      if (a === b && (a === 7 || a === 0) && du && du === dl) problems.push({ beat: i, kind: 'parallel', ic: a });
    }
  }
  if (contrary === 0 && lowerMidis.every((x) => x != null)) problems.push({ beat: -1, kind: 'no-contrary' });
  return { per, contrary, problems, ok: problems.length === 0 };
}

// One valid lower line (used for the hint fallback and automated tests).
export function solveWeave(upperMidis, candidates, level = 1) {
  const n = upperMidis.length;
  const idx = Array(n).fill(0);
  for (;;) {
    const lower = idx.map((k) => candidates[k]);
    if (checkWeave(upperMidis, lower, level).ok) return lower;
    let i = n - 1;
    while (i >= 0 && ++idx[i] === candidates.length) { idx[i] = 0; i--; }
    if (i < 0) return null;
  }
}

// ---------------- tempo ----------------
export const TEMPO_MARKS = [
  { id: 'adagio', name: 'Adagio', lo: 56, hi: 76, feel: 'slow and calm' },
  { id: 'andante', name: 'Andante', lo: 76, hi: 108, feel: 'a walking pace' },
  { id: 'moderato', name: 'Moderato', lo: 108, hi: 120, feel: 'moderate' },
  { id: 'allegro', name: 'Allegro', lo: 120, hi: 168, feel: 'fast and lively' },
  { id: 'presto', name: 'Presto', lo: 168, hi: 200, feel: 'very fast' },
];
export const markFor = (bpm) => TEMPO_MARKS.find((m) => bpm >= m.lo && bpm < m.hi) ?? (bpm < 56 ? { id: 'largo', name: 'Largo', feel: 'very slow' } : TEMPO_MARKS[4]);
export function dialStart(target, rng) {
  // Start well away from the target range so the player has to listen and turn.
  return target === 'allegro' ? [64, 72, 92, 186][Math.floor(rng() * 4)] : [104, 132, 150, 176][Math.floor(rng() * 4)];
}

// ---------------- meter ----------------
export function meterFor(level, rng) {
  const pool = level <= 1 ? [2, 3, 4] : level === 2 ? [3, 4, 2, 3] : [2, 3, 4, 6];
  return pool[Math.floor(rng() * pool.length)];
}
export const METER_NAME = { 2: '2/4 — a march (ONE two)', 3: '3/4 — a waltz (ONE two three)', 4: '4/4 — common time (ONE two three four)', 6: '6/8 — two big beats, each split in three' };
export function subdivisionFor(level, rng) {
  if (level <= 1) return 2;
  if (level === 2) return [2, 3][Math.floor(rng() * 2)];
  return [2, 3, 4][Math.floor(rng() * 3)];
}
export const SUBDIV_NAME = { 2: 'eighth notes — “1 and”', 3: 'triplets — “1 trip-let”', 4: 'sixteenth notes — “1 e and a”' };

// ---------------- pickups ----------------
// A tune is a list of { midi, beats }; `pickup` notes come before beat ONE.
export function pickupTune(level, rng) {
  const meter = level >= 3 && rng() < 0.4 ? 3 : 4;
  const pickups = [[0.5], [0.5, 0.5], [1], [0.5, 0.5, 1]][Math.floor(rng() * (level <= 1 ? 2 : 4))];
  const tonic = [60, 62, 65, 67][Math.floor(rng() * 4)];
  const up = [7, 9, 11].map((s) => tonic - 12 + s).slice(-pickups.length);
  const notes = pickups.map((b, i) => ({ midi: up[i] ?? tonic - 1, beats: b }));
  const bar1 = meter === 4 ? [[0, 1], [4, 1], [7, 1], [4, 1]] : [[0, 1], [4, 1], [7, 1]];
  const bar2 = meter === 4 ? [[5, 1], [4, 1], [2, 1], [0, 1]] : [[5, 1], [2, 1], [0, 1]];
  for (const [s, b] of [...bar1, ...bar2]) notes.push({ midi: tonic + s, beats: b });
  return { meter, pickupCount: pickups.length, notes, tonic };
}
// Onsets (in beats) for a tune; accentIndex gets the strong accent and every
// barline after it follows the meter.
export function tuneOnsets(notes) {
  let t = 0;
  return notes.map((n) => { const at = t; t += n.beats; return at; });
}
export function accentsFrom(notes, meter, oneIndex) {
  const on = tuneOnsets(notes);
  const start = on[oneIndex];
  return on.map((t) => t >= start && Math.abs(((t - start) % meter)) < 1e-6);
}

// ---------------- harmony: home, changes, keys, picardy ----------------
export const DEGREE_STEPS = [0, 2, 4, 5, 7, 9, 11, 12];
export function homeTune(level, rng) {
  const tonic = [60, 67, 65, 62][Math.floor(rng() * (level <= 1 ? 1 : 4))];
  const shapes = [
    [4, 2, 0, 2, 4, 4, 4, 2, 2],
    [0, 2, 4, 5, 7, 5, 4, 2, 1],
    [4, 5, 7, 4, 2, 0, 2, 1, 4],
    [7, 5, 4, 2, 4, 5, 4, 2, 6],
  ];
  const degrees = shapes[Math.floor(rng() * shapes.length)].map((d) => Math.min(7, d));
  return { tonic, degrees, midis: degrees.map((d) => tonic + DEGREE_STEPS[d]) };
}
export const isHome = (degree) => degree === 0 || degree === 7;

export const PROGRESSIONS = [
  ['I', 'IV', 'V', 'I'], ['I', 'vi', 'IV', 'V'], ['I', 'V', 'vi', 'IV'], ['I', 'IV', 'I', 'V'], ['vi', 'IV', 'I', 'V'],
];
const ROMAN_STEPS = { I: [0, 4, 7], ii: [2, 5, 9], iii: [4, 7, 11], IV: [5, 9, 12], V: [7, 11, 14], vi: [9, 12, 16] };
export const romanTriad = (tonic, roman) => (ROMAN_STEPS[roman] ?? ROMAN_STEPS.I).map((s) => tonic + s);
// A chord-change round: chords last 1, 2 or 3 beats so changes are not
// predictable from a fixed rhythm.
export function changesRound(level, rng) {
  const prog = PROGRESSIONS[Math.floor(rng() * PROGRESSIONS.length)];
  const lens = prog.map(() => (level <= 1 ? 2 : [1, 2, 2, 3][Math.floor(rng() * 4)]));
  const chords = [];
  prog.forEach((r, i) => { for (let k = 0; k < lens[i]; k++) chords.push(r); });
  const changes = [];
  for (let i = 1; i < chords.length; i++) if (chords[i] !== chords[i - 1]) changes.push(i);
  return { prog, chords, changes };
}

export function modulationRound(level, rng) {
  const from = [60, 62, 65][Math.floor(rng() * 3)];
  const shift = level <= 1 ? 7 : [7, 5, 2, -3][Math.floor(rng() * 4)];
  const to = from + shift;
  const phrase = [0, 4, 7, 4, 5, 2, 11, 0]; // ends on the tonic: home is clear before and after
  const beforeBars = level <= 1 ? 1 : 1 + Math.floor(rng() * 2);
  const notes = [];
  for (let b = 0; b < beforeBars; b++) phrase.forEach((s) => notes.push(from + s));
  const changeAt = notes.length;
  phrase.forEach((s) => notes.push(to + s));
  const choices = [from, to, to + (shift === 7 ? 2 : 7)].map((m) => ((m - 60) % 12 + 12) % 12 + 60);
  return { from, to, notes, changeAt, choices };
}

// Picardy: tap a chord member to raise or lower it a half step; identify the result.
export function picardyChord(level, rng) {
  const roots = level <= 1 ? [note(5, 0, 4)] : level === 2 ? [note(5, 0, 4), note(1, 0, 4), note(4, 0, 4)] : [note(5, 0, 4), note(2, 0, 4), note(6, 0, 4), note(3, 1, 4)];
  const root = roots[Math.floor(rng() * roots.length)];
  return { root, notes: [root, transpose(root, 'm3'), transpose(root, 'P5')] };
}
export function chordQuality(root, notes) {
  const id = identifyChord(root, notes);
  return id ? id.type : null;
}
export function shiftNote(n, delta) { return { ...n, acc: n.acc + delta }; }
export const QUALITY_TEXT = { maj: 'major — bright', min: 'minor — dark', dim: 'diminished — tense', aug: 'augmented — floating', sus2: 'suspended — open', sus4: 'suspended — waiting' };

// ---------------- scales and modes ----------------
export const SCALE_TARGETS = {
  major: { name: 'major scale', steps: [2, 2, 1, 2, 2, 2, 1] },
  minor: { name: 'natural minor scale', steps: [2, 1, 2, 2, 1, 2, 2] },
  pentatonic: { name: 'major pentatonic scale', steps: [2, 2, 3, 2, 3] },
};
export function scaleTargetFor(level, rng) {
  const pool = level <= 1 ? ['major'] : level === 2 ? ['major', 'minor'] : ['major', 'minor', 'pentatonic'];
  return pool[Math.floor(rng() * pool.length)];
}
// Spell the next scale note: a whole/half step moves one letter, a step and a
// half in a pentatonic scale skips one letter.
export function nextScaleNote(n, semis) {
  const steps = semis === 3 ? 2 : 1;
  return transpose(n, { steps, semis });
}
export function scaleRoots(level) {
  return level <= 1 ? [note(0, 0, 4)] : [note(0, 0, 4), note(4, 0, 4), note(3, 0, 4), note(1, 0, 4)];
}

export const MODES = [
  { id: 'ionian', name: 'Ionian (major)', steps: [2, 2, 1, 2, 2, 2, 1] },
  { id: 'dorian', name: 'Dorian', steps: [2, 1, 2, 2, 2, 1, 2] },
  { id: 'phrygian', name: 'Phrygian', steps: [1, 2, 2, 2, 1, 2, 2] },
  { id: 'lydian', name: 'Lydian', steps: [2, 2, 2, 1, 2, 2, 1] },
  { id: 'mixolydian', name: 'Mixolydian', steps: [2, 2, 1, 2, 2, 1, 2] },
  { id: 'aeolian', name: 'Aeolian (natural minor)', steps: [2, 1, 2, 2, 1, 2, 2] },
  { id: 'locrian', name: 'Locrian', steps: [1, 2, 2, 1, 2, 2, 2] },
];
export const modeOffsets = (steps) => steps.reduce((acc, s) => [...acc, acc[acc.length - 1] + s], [0]).slice(0, 7);
export function identifyMode(offsets) {
  const key = offsets.join(',');
  return MODES.find((m) => modeOffsets(m.steps).join(',') === key) ?? null;
}
export function modeTask(level, rng) {
  const tasks = level <= 1
    ? [{ from: 'aeolian', to: 'dorian' }]
    : level === 2 ? [{ from: 'aeolian', to: 'dorian' }, { from: 'ionian', to: 'dorian' }, { from: 'ionian', to: 'mixolydian' }]
      : [{ from: 'ionian', to: 'dorian' }, { from: 'ionian', to: 'lydian' }, { from: 'ionian', to: 'mixolydian' }, { from: 'aeolian', to: 'phrygian' }];
  return tasks[Math.floor(rng() * tasks.length)];
}
export const MODE_HINT = {
  dorian: 'Dorian is natural minor with a raised 6th.',
  mixolydian: 'Mixolydian is major with a lowered 7th.',
  lydian: 'Lydian is major with a raised 4th.',
  phrygian: 'Phrygian is natural minor with a lowered 2nd.',
};
// Some tasks start from the other scale, where the mode's usual one-line
// description is wrong (major → Dorian needs two moves). Hints keyed by task.
export const TASK_HINT = {
  'ionian>dorian': 'From major: lower the 3rd and the 7th.',
};
export const modeHint = (from, to) => TASK_HINT[`${from}>${to}`] ?? MODE_HINT[to] ?? '';
// How many lanterns differ between two modes (the moves a task needs).
export function modeMoves(from, to) {
  const a = MODES.find((m) => m.id === from);
  const b = MODES.find((m) => m.id === to);
  if (!a || !b) return 0;
  const x = modeOffsets(a.steps), y = modeOffsets(b.steps);
  return x.reduce((n, o, i) => n + (o !== y[i] ? 1 : 0), 0);
}
const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
export function modeWinText(from, to) {
  const n = modeMoves(from, to);
  return n === 1 ? 'Hear how that one note changes the whole colour.'
    : `Hear how those ${COUNT_WORDS[n] ?? n} notes change the whole colour.`;
}

// ---------------- dynamics and articulation ----------------
export const SWELLS = [
  { id: 'cresc', text: 'p  <  f', name: 'crescendo — grow louder', at: (x) => 0.15 + 0.8 * x },
  { id: 'decresc', text: 'f  >  p', name: 'decrescendo — fade softer', at: (x) => 0.95 - 0.8 * x },
  { id: 'hairpin', text: 'p  <  f  >  p', name: 'swell and fade', at: (x) => 0.15 + 0.8 * (1 - Math.abs(2 * x - 1)) },
  { id: 'subito', text: 'f  ·  subito p', name: 'loud, then suddenly soft', at: (x) => (x < 0.5 ? 0.9 : 0.15) },
];
export function swellFor(level, rng) {
  const pool = level <= 1 ? SWELLS.slice(0, 2) : level === 2 ? SWELLS.slice(0, 3) : SWELLS;
  return pool[Math.floor(rng() * pool.length)];
}
// samples: [{ x 0..1, v 0..1 }]
export function scoreSwell(swell, samples) {
  if (samples.length < 8) return { enough: false, ok: false };
  const err = samples.reduce((a, s) => a + Math.abs(s.v - swell.at(s.x)), 0) / samples.length;
  const moved = Math.max(...samples.map((s) => s.v)) - Math.min(...samples.map((s) => s.v));
  return { enough: true, err, moved, ok: err <= 0.2 && moved >= 0.3 };
}
export const STACCATO_MAX = 0.22;
export const LEGATO_MIN = 0.38;
export function articulationRow(level, rng) {
  const len = level <= 1 ? 4 : level === 2 ? 5 : 6;
  return Array.from({ length: len }, () => (rng() < 0.5 ? 'stacc' : 'legato'));
}
export function judgeArticulation(mark, heldSeconds) {
  if (mark === 'stacc') return heldSeconds <= STACCATO_MAX;
  return heldSeconds >= LEGATO_MIN;
}

export { noteName, midiOf, CHORD_TYPES, INTERVALS };

// ---------------- tap timing calibration ----------------
// The player taps along with a steady click. Each tap is paired with the click
// it is nearest to (within half a beat); the typical gap is the delay between
// hearing and tapping on this device (Bluetooth headphones add 150–300 ms).
// Taps that wander are not trusted: the result needs enough steady taps.
export const CALIBRATION = { minTaps: 8, maxSpreadMs: 70, minMs: -80, maxMs: 400 };
export function calibrateLatency(heard, taps, beatMs) {
  const half = beatMs / 2;
  const used = new Set();
  const gaps = [];
  for (const t of taps) {
    let best = -1, bestAbs = Infinity;
    heard.forEach((h, i) => {
      if (used.has(i)) return;
      // Late taps are far more common than early ones: look a little further after a click.
      const d = t - h;
      if (d < -half * 0.6 || d > half * 1.6) return;
      if (Math.abs(d) < bestAbs) { bestAbs = Math.abs(d); best = i; }
    });
    if (best >= 0) { used.add(best); gaps.push(t - heard[best]); }
  }
  if (gaps.length < CALIBRATION.minTaps) return { ok: false, reason: 'few', matched: gaps.length };
  const sorted = [...gaps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const dev = sorted.map((g) => Math.abs(g - median)).sort((a, b) => a - b);
  const spread = dev[Math.floor(dev.length / 2)]; // median absolute deviation
  if (spread > CALIBRATION.maxSpreadMs) return { ok: false, reason: 'uneven', matched: gaps.length, spread: Math.round(spread) };
  const latencyMs = Math.round(Math.max(CALIBRATION.minMs, Math.min(CALIBRATION.maxMs, median)));
  return { ok: true, latencyMs, matched: gaps.length, spread: Math.round(spread) };
}
