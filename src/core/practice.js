// Pure practice-mode logic for the Interval Ladder and Vocal Technique park
// games (directive M). No DOM, no WebAudio, no storage — unit-testable in Node.
// Builds on the verified pitch core: note math from notes.js, vocal-range
// reference from ranges.js, and the detector's documented frequency bounds
// from audio/pitchDetect.js. All scoring functions take detector readout
// frames ({ t, midi, cents, rawFreq } — the PitchSmoother output shape) so the
// mic-independent rules are fully tested here; the live microphone path in the
// game modules is NOT covered by in-game browser tests (the e2e suite is not
// run for this build).

import { midiToFreq, freqToMidiRounded, intervalName } from './notes.js';
import { VOICE_RANGES, rangeContains, NOTE_TABLE_MIN, NOTE_TABLE_MAX } from './ranges.js';
import { DEFAULTS as PITCH_DEFAULTS } from '../audio/pitchDetect.js';

// DRAFT — awaiting Jason's confirmation
// Player-facing marker convention for this feature: every new display that
// shows voice-type ranges or ladder interval names carries this tag, matching
// the `// DRAFT — awaiting Jason's confirmation` comment style in ranges.js.
export const DRAFT_TAG = ' (DRAFT)';
export const DRAFT_NOTE = "DRAFT — awaiting Jason's confirmation";

// The pitch detector's frequency bounds (src/audio/pitchDetect.js DEFAULTS:
// 60-1400 Hz) expressed as MIDI note numbers, so a practice target is always
// inside what the microphone can actually measure.
export const DETECTOR_MIDI_LOW = freqToMidiRounded(PITCH_DEFAULTS.minFreq); // 35 (B1)
export const DETECTOR_MIDI_HIGH = freqToMidiRounded(PITCH_DEFAULTS.maxFreq); // 89 (F6)

// The effective singing span for practice targets: the player's saved
// vocalRange clamped to the Sing It Back challenge's floor/ceiling (45..96),
// the note table, and the detector span above. Null when the saved range is
// missing or invalid — core/comfort.js then uses the starter notes, so no game
// ever requires a player to measure their voice.
export function singRange(settings) {
  const r = settings?.vocalRange;
  if (!r || !Number.isInteger(r.low) || !Number.isInteger(r.high) || r.low > r.high) return null;
  const low = Math.max(45, r.low, DETECTOR_MIDI_LOW, NOTE_TABLE_MIN);
  const high = Math.min(96, r.high, DETECTOR_MIDI_HIGH, NOTE_TABLE_MAX);
  return low <= high ? { low, high } : null;
}

// ---------------- interval ladder ----------------
// DRAFT — awaiting Jason's confirmation
// The ladder climbs from unison upward, one rung per semitone, to the octave.
// Rung names are player-facing strings and are equally DRAFT (they reuse
// notes.js intervalName, whose names predate this feature).
export const LADDER_RUNGS = Object.freeze(
  Array.from({ length: 13 }, (_, s) => Object.freeze({ semitones: s, name: intervalName(s) })),
);

export const rungBySemitones = (semitones) =>
  LADDER_RUNGS.find((r) => r.semitones === semitones) ?? null;

// Rungs in play per level — increasing difficulty, each level a superset of
// the one below. Level 1 sticks to the bright, consonant intervals.
export function ladderPool(level) {
  if (level <= 1) return [0, 2, 4, 5, 7, 12];
  if (level === 2) return [0, 1, 2, 3, 4, 5, 7, 8, 9, 12];
  return LADDER_RUNGS.map((r) => r.semitones);
}

// Multiple-choice candidates for the listen variant: the correct rung plus
// distractors drawn from the same level pool, shuffled with the round's rng.
export function ladderChoices(semitones, level, rng) {
  const pool = ladderPool(level).filter((s) => s !== semitones);
  const out = [semitones];
  while (out.length < 4 && pool.length) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// A home note such that both the home note and home+semitones sit inside the
// range (range-appropriate targets via ranges.js rangeContains). Null when the
// range is too narrow for the interval.
export function fitHome(semitones, range, rng) {
  if (!range || !Number.isInteger(semitones) || semitones < 0) return null;
  const lo = range.low;
  const hi = range.high - semitones;
  if (hi < lo) return null;
  const home = lo + Math.floor(rng() * (hi - lo + 1));
  return rangeContains(range, home) && rangeContains(range, home + semitones) ? home : null;
}

// ---------------- detector frame scoring ----------------
// Frames are PitchSmoother readouts: { t, midi, cents, rawFreq, ... }. Unvoiced
// callbacks (null) never reach these functions — callers only record voiced
// frames — but defensive filtering keeps the pure functions total.
const voicedFrames = (frames) =>
  (frames ?? []).filter((f) => f && Number.isFinite(f.midi) && Number.isFinite(f.rawFreq) && f.rawFreq > 0);

// Did the player sing targetMidi? Needs at least minFrames voiced frames, and
// at least 60% of them on the target within tolCents (the Sing It Back
// challenge's tolerance). Returns the median heard MIDI for feedback.
export function judgeSungNote(frames, targetMidi, { tolCents = 50, minFrames = 3 } = {}) {
  const voiced = voicedFrames(frames);
  if (voiced.length < minFrames) return { ok: false, enough: false, frames: voiced.length };
  const on = voiced.filter((f) => f.midi === targetMidi && Math.abs(f.cents) <= tolCents);
  const midis = voiced.map((f) => f.midi).sort((a, b) => a - b);
  const matchRate = on.length / voiced.length;
  let run = 0, longest = 0, prior = null;
  for (const f of voiced) {
    if (prior != null && (f.t <= prior || f.t - prior > 250)) run = 0;
    run = f.midi === targetMidi && Math.abs(f.cents) <= tolCents ? run + 1 : 0;
    longest = Math.max(longest, run);
    prior = f.t;
  }
  const counts = new Map();
  for (const midi of midis) counts.set(midi, (counts.get(midi) ?? 0) + 1);
  const top = Math.max(...counts.values());
  const modes = [...counts.keys()].filter(midi => counts.get(midi) === top);
  return {
    ok: matchRate >= 0.6 && longest >= minFrames,
    mostFrequent: modes.length === 1 ? modes[0] : null,
    enough: true,
    frames: voiced.length,
    heardMidi: midis[Math.floor(midis.length / 2)],
    matchRate,
  };
}

// Sustained pitch: hold targetMidi within tolCents for holdMs of voiced time.
// Same hold rules as the Sing It Back challenge (src/game/challenges.js
// runSing): a gap over maxGapMs resets the hold, out-of-tune time decays it
// 1.5x, and each frame counts at most 100 ms so a stalled callback stream is
// never counted as singing.
export function scoreSustain(frames, targetMidi, { tolCents = 50, holdMs = 900, maxGapMs = 250 } = {}) {
  const voiced = voicedFrames(frames).slice().sort((a, b) => a.t - b.t);
  let held = 0;
  let prevT = null;
  let voicedMs = 0;
  for (const f of voiced) {
    const gap = prevT == null ? 0 : f.t - prevT;
    const reset = gap > maxGapMs;
    if (reset) held = 0;
    const dt = reset ? 0 : Math.max(0, Math.min(100, gap));
    prevT = f.t;
    voicedMs += dt;
    if (f.midi === targetMidi && Math.abs(f.cents) <= tolCents) held += dt;
    else held = Math.max(0, held - dt * 1.5);
  }
  return { ok: held >= holdMs, heldMs: Math.round(held), voicedMs: Math.round(voicedMs), frames: voiced.length };
}

// Slide between two notes: the first voiced frame must sit on fromMidi and the
// last on toMidi (both within tolCents), with net movement in the right
// direction. The ordinary practice round also needs a continuous voiced path
// with an intermediate pitch. Explicit two-frame checks retain their endpoint
// test mode. Level-appropriate pairs come from slidePair below.
export function scoreSlide(frames, fromMidi, toMidi, { tolCents = 50, minFrames = 3, maxGapMs = 250 } = {}) {
  const voiced = voicedFrames(frames).slice().sort((a, b) => a.t - b.t);
  if (voiced.length < minFrames) return { ok: false, enough: false, frames: voiced.length };
  const first = voiced[0];
  const last = voiced[voiced.length - 1];
  const startOk = first.midi === fromMidi && Math.abs(first.cents) <= tolCents;
  const endOk = last.midi === toMidi && Math.abs(last.cents) <= tolCents;
  const dir = Math.sign(toMidi - fromMidi);
  const moved = dir !== 0 && last.midi !== first.midi && Math.sign(last.midi - first.midi) === dir;
  const continuous = voiced.every((f, i) => i === 0 || (f.t > voiced[i - 1].t && f.t - voiced[i - 1].t <= maxGapMs));
  const span = Math.abs(toMidi - fromMidi);
  const margin = Math.min(1, span / 3);
  const hasIntermediate = minFrames <= 2 || voiced.slice(1, -1).some((f) => {
    const progress = dir * (f.midi + f.cents / 100 - fromMidi);
    return progress >= margin && progress <= span - margin;
  });
  // Allow small pitch fluctuations, but not a detour outside the slide
  // or a reversal of more than one semitone from the furthest point.
  let furthest = 0;
  const directed = voiced.every(f => {
    const progress = dir * (f.midi + f.cents / 100 - fromMidi);
    furthest = Math.max(furthest, progress);
    return progress >= furthest - 1 && progress <= span + 1;
  });
  return {
    ok: startOk && endOk && moved && continuous && hasIntermediate && directed,
    continuous, hasIntermediate, directed,
    enough: true,
    frames: voiced.length,
    startMidi: first.midi,
    endMidi: last.midi,
    startOk,
    endOk,
    moved,
  };
}

// Breath support timing: keep one note going for minMs of in-tune time with no
// gap between in-tune frames longer than maxGapMs (the breath holds) and a
// cents spread no wider than steadyCents (the pitch stays steady).
export function scoreBreath(frames, targetMidi, { tolCents = 50, minMs = 1500, maxGapMs = 400, steadyCents = 35 } = {}) {
  const voiced = voicedFrames(frames).slice().sort((a, b) => a.t - b.t);
  const on = voiced.filter((f) => f.midi === targetMidi && Math.abs(f.cents) <= tolCents);
  if (on.length < 3) return { ok: false, enough: false, frames: on.length };
  let held = 0;
  let prevT = null;
  let worstGap = 0;
  for (const f of on) {
    const gap = prevT == null ? 0 : f.t - prevT;
    if (prevT != null) worstGap = Math.max(worstGap, gap);
    held += Math.max(0, Math.min(100, gap));
    prevT = f.t;
  }
  const cents = on.map((f) => f.cents);
  const spread = Math.max(...cents) - Math.min(...cents);
  const first = voiced.indexOf(on[0]);
  const unbroken = voiced.indexOf(on[on.length - 1]) - first + 1 === on.length;
  const steady = unbroken && worstGap <= maxGapMs && spread <= steadyCents;
  if (!unbroken) held = 0;
  return {
    ok: held >= minMs && steady,
    enough: true,
    heldMs: Math.round(held),
    worstGapMs: Math.round(worstGap),
    spreadCents: Math.round(spread),
    steady,
    frames: on.length,
  };
}

// ---------------- range-appropriate targets ----------------
// A random target note inside the range.
export function pickInRange(range, rng) {
  if (!range || range.high < range.low) return null;
  return range.low + Math.floor(rng() * (range.high - range.low + 1));
}

// A slide pair `semitones` apart with both notes inside the range; the
// direction (up or down) is chosen by the rng. Null when the range is too
// narrow for the requested distance.
export function slidePair(range, semitones, rng) {
  const s = Math.abs(semitones);
  if (!range || !Number.isInteger(s) || s === 0) return null;
  const up = rng() < 0.5;
  const lo = up ? range.low : range.low + s;
  const hi = up ? range.high - s : range.high;
  if (hi < lo) return null;
  const from = lo + Math.floor(rng() * (hi - lo + 1));
  const to = up ? from + s : from - s;
  return rangeContains(range, from) && rangeContains(range, to) ? { from, to } : null;
}

// Hold targets per level (ms), mirroring the Sing It Back challenge's ladder
// (SING_HOLD_MS = [900, 900, 1000, 1100, 1200]); park levels run 1-3.
export const HOLD_MS = Object.freeze([900, 1200, 1600]);
export const holdMsForLevel = (level) => HOLD_MS[Math.min(HOLD_MS.length - 1, Math.max(0, level - 1))];

// Slide distances per level (semitones): a minor 3rd, a perfect 4th, a 5th.
export const SLIDE_STEPS = Object.freeze([3, 5, 7]);
export const slideStepsForLevel = (level) => SLIDE_STEPS[Math.min(SLIDE_STEPS.length - 1, Math.max(0, level - 1))];

// Breath-support target durations per level (ms).
export const BREATH_MS = Object.freeze([1500, 2500, 3500]);
export const breathMsForLevel = (level) => BREATH_MS[Math.min(BREATH_MS.length - 1, Math.max(0, level - 1))];

// DRAFT — awaiting Jason's confirmation
// Every voice type whose DRAFT range (ranges.js VOICE_RANGES) contains the
// note, labeled with the DRAFT tag. Any new range display built from
// VOICE_RANGES must carry this marker; the underlying values and names stay
// DRAFT and are not altered here.
export const voiceTypeLabels = (midi) =>
  VOICE_RANGES.filter((r) => rangeContains(r, midi)).map((r) => `${r.name}${DRAFT_TAG}`);

// Frequency of a MIDI target, for reference playback and cents math.
export const targetFreq = (midi) => midiToFreq(midi);
