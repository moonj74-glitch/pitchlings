// Pure practice-mode logic (directive M): the interval ladder, sung-note
// judging, and the sustain / slide / breath-support scorers, plus the
// range-appropriate target helpers built on ranges.js. The live microphone
// path in the game modules is not covered here (no browser tests in this
// build) — everything below is mic-independent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { midiToFreq, midiToName, freqToMidiRounded } from '../src/core/notes.js';
import { VOICE_RANGES } from '../src/core/ranges.js';
import { DEFAULTS as PITCH_DEFAULTS } from '../src/audio/pitchDetect.js';
import {
  DRAFT_TAG, DRAFT_NOTE, DETECTOR_MIDI_LOW, DETECTOR_MIDI_HIGH, singRange,
  LADDER_RUNGS, rungBySemitones, ladderPool, ladderChoices, fitHome,
  judgeSungNote, scoreSustain, scoreSlide, scoreBreath,
  pickInRange, slidePair, HOLD_MS, holdMsForLevel, SLIDE_STEPS, slideStepsForLevel,
  BREATH_MS, breathMsForLevel, voiceTypeLabels, targetFreq,
} from '../src/core/practice.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
// A detector readout frame (PitchSmoother shape) at time t on `midi`, `cents` off it.
const frame = (t, midi, cents = 0) => ({ t, midi, cents, rawFreq: midiToFreq(midi) * Math.pow(2, cents / 1200) });
// `n` frames spaced `step` ms apart, starting at t0.
const frames = (n, step, t0, midi, cents = 0) =>
  Array.from({ length: n }, (_, i) => frame(t0 + i * step, midi, cents));

test('DRAFT markers: the convention string and tag exist and are distinct', () => {
  assert.equal(DRAFT_NOTE, "DRAFT — awaiting Jason's confirmation");
  assert.ok(DRAFT_TAG.includes('DRAFT'));
});

test('detector MIDI bounds derive from the pitch detector frequency bounds', () => {
  assert.equal(DETECTOR_MIDI_LOW, freqToMidiRounded(PITCH_DEFAULTS.minFreq));
  assert.equal(DETECTOR_MIDI_HIGH, freqToMidiRounded(PITCH_DEFAULTS.maxFreq));
  assert.equal(midiToName(DETECTOR_MIDI_LOW), 'B1'); // 60 Hz
  assert.equal(midiToName(DETECTOR_MIDI_HIGH), 'F6'); // 1400 Hz
  assert.ok(DETECTOR_MIDI_LOW < DETECTOR_MIDI_HIGH);
});

test('singRange clamps the saved vocalRange to floor, table and detector span', () => {
  // The storage default (C4-A5) passes through unchanged.
  assert.deepEqual(singRange({ vocalRange: { low: 60, high: 81 } }), { low: 60, high: 81 });
  // Wide ranges clamp to the Sing It Back floor (45), the detector top (89) and the table.
  assert.deepEqual(singRange({ vocalRange: { low: 30, high: 200 } }), { low: 45, high: 89 });
  assert.deepEqual(singRange({ vocalRange: { low: 40, high: 70 } }), { low: 45, high: 70 });
  // Invalid or unusable ranges yield null — callers ask the player to set one.
  assert.equal(singRange({}), null);
  assert.equal(singRange({ vocalRange: null }), null);
  assert.equal(singRange({ vocalRange: { low: 70, high: 60 } }), null);
  assert.equal(singRange({ vocalRange: { low: 60.5, high: 81 } }), null);
  assert.equal(singRange({ vocalRange: { low: 95, high: 100 } }), null); // above the detector
});

test('ladder rungs run from unison upward, one per semitone, to the octave', () => {
  assert.equal(LADDER_RUNGS.length, 13);
  LADDER_RUNGS.forEach((r, i) => {
    assert.equal(r.semitones, i);
    assert.ok(Object.isFrozen(r));
  });
  assert.ok(Object.isFrozen(LADDER_RUNGS));
  assert.equal(rungBySemitones(0).name, 'unison');
  assert.equal(rungBySemitones(6).name, 'tritone');
  assert.equal(rungBySemitones(7).name, 'perfect 5th');
  assert.equal(rungBySemitones(12).name, 'octave');
  assert.equal(rungBySemitones(13), null);
  assert.equal(rungBySemitones(-1), null);
});

test('ladder pools grow with level, each a superset of the one below', () => {
  assert.deepEqual(ladderPool(1), [0, 2, 4, 5, 7, 12]);
  const l2 = ladderPool(2);
  for (const s of ladderPool(1)) assert.ok(l2.includes(s), `level 2 keeps ${s}`);
  assert.deepEqual(ladderPool(3), LADDER_RUNGS.map((r) => r.semitones));
  assert.deepEqual(ladderPool(0), ladderPool(1)); // floored at level 1
  assert.deepEqual(ladderPool(99), ladderPool(3)); // capped at level 3
  assert.ok(ladderPool(3).includes(6) && ladderPool(3).includes(11), 'tritone and major 7th arrive at level 3');
});

test('ladderChoices offers the correct rung plus distractors from the same pool', () => {
  const rng = seq([0.1, 0.5, 0.9, 0.3, 0.7, 0.2, 0.8, 0.4]);
  const choices = ladderChoices(7, 1, rng);
  assert.equal(choices.length, 4);
  assert.ok(choices.includes(7), 'correct answer present');
  assert.equal(new Set(choices).size, 4, 'no duplicates');
  for (const c of choices) assert.ok(ladderPool(1).includes(c), `${c} from the level pool`);
  // Deterministic for a fixed rng sequence.
  assert.deepEqual(ladderChoices(7, 1, seq([0.1, 0.5, 0.9, 0.3, 0.7, 0.2, 0.8, 0.4])), choices);
});

test('fitHome keeps both notes of the interval inside the range', () => {
  const range = { low: 60, high: 81 };
  for (const s of [0, 1, 7, 12]) {
    for (const rv of [0, 0.25, 0.5, 0.75, 0.999]) {
      const home = fitHome(s, range, () => rv);
      assert.ok(home >= range.low && home + s <= range.high, `s=${s} rv=${rv} home=${home}`);
    }
  }
  assert.equal(fitHome(12, range, () => 0), 60); // rng 0 picks the lowest home
  assert.equal(fitHome(12, range, () => 0.999), 69); // highest home for an octave
  assert.equal(fitHome(30, range, () => 0.5), null); // range too narrow (21 semitones)
  assert.equal(fitHome(7, null, () => 0.5), null);
  assert.equal(fitHome(-1, range, () => 0.5), null);
  assert.equal(fitHome(2.5, range, () => 0.5), null);
});

test('judgeSungNote passes a sustained target and fails wrong or thin input', () => {
  const on = frames(10, 50, 0, 67);
  const res = judgeSungNote(on, 67);
  assert.equal(res.ok, true);
  assert.equal(res.enough, true);
  assert.equal(res.heardMidi, 67);
  assert.equal(res.matchRate, 1);
  // Wrong note throughout.
  assert.equal(judgeSungNote(frames(10, 50, 0, 69), 67).ok, false);
  // Too few voiced frames is not enough evidence.
  assert.deepEqual(judgeSungNote(frames(2, 50, 0, 67), 67), { ok: false, enough: false, frames: 2 });
  assert.equal(judgeSungNote([], 67).enough, false);
  assert.equal(judgeSungNote([null, undefined], 67).enough, false);
  // Tolerance edge: exactly 50 cents counts, 51 does not.
  assert.equal(judgeSungNote(frames(6, 50, 0, 67, 50), 67).ok, true);
  assert.equal(judgeSungNote(frames(6, 50, 0, 67, 51), 67).ok, false);
  // 60% match rate is the pass line: 3 of 5 passes, 2 of 5 fails.
  const mixed = [frame(0, 67), frame(50, 67), frame(100, 67), frame(150, 60), frame(200, 60)];
  assert.equal(judgeSungNote(mixed, 67).ok, true);
  const mostlyWrong = [frame(0, 67), frame(50, 67), frame(100, 60), frame(150, 60), frame(200, 60)];
  assert.equal(judgeSungNote(mostlyWrong, 67).ok, false);
  // Median heard note is reported for feedback.
  assert.equal(judgeSungNote([frame(0, 60), frame(50, 62), frame(100, 64)], 67).heardMidi, 62);
});

test('scoreSustain mirrors the Sing It Back hold rules', () => {
  // 21 frames 50 ms apart = 1000 ms of voiced time on target: passes 900 ms.
  const steady = frames(21, 50, 0, 60);
  const res = scoreSustain(steady, 60, { holdMs: 900 });
  assert.equal(res.ok, true);
  assert.ok(res.heldMs >= 900, `held ${res.heldMs}`);
  // Short of the target: fails.
  assert.equal(scoreSustain(frames(10, 50, 0, 60), 60, { holdMs: 900 }).ok, false);
  // Wrong note throughout: the hold decays and never reaches the target.
  assert.equal(scoreSustain(frames(21, 50, 0, 62), 60, { holdMs: 900 }).ok, false);
  // A gap over 250 ms resets the hold (stalled stream is not singing).
  const gapped = [...frames(10, 50, 0, 60), ...frames(10, 50, 800, 60)];
  const g = scoreSustain(gapped, 60, { holdMs: 900 });
  assert.equal(g.ok, false);
  assert.ok(g.heldMs < 900, `held ${g.heldMs} after the gap`);
  // The first voiced frame after a long gap starts a new run at zero time.
  const afterGap = (n) => scoreSustain([frame(0, 60), ...frames(n, 50, 1000, 60)], 60, { holdMs: 900 });
  assert.equal(afterGap(17).ok, false);
  assert.equal(afterGap(17).heldMs, 800);
  assert.equal(afterGap(17).voicedMs, 800);
  assert.equal(afterGap(18).ok, false);
  assert.equal(afterGap(18).heldMs, 850);
  assert.equal(afterGap(19).ok, true);
  assert.equal(afterGap(19).heldMs, 900);
  // Out-of-tune frames decay the hold 1.5x.
  const wobbly = [];
  for (let i = 0; i < 20; i++) wobbly.push(frame(i * 50, i % 2 ? 60 : 61));
  assert.equal(scoreSustain(wobbly, 60, { holdMs: 900 }).ok, false);
  // Tolerance edge on cents.
  assert.equal(scoreSustain(frames(21, 50, 0, 60, 50), 60, { holdMs: 900 }).ok, true);
  assert.equal(scoreSustain(frames(21, 50, 0, 60, 51), 60, { holdMs: 900 }).ok, false);
  // No frames at all.
  assert.equal(scoreSustain([], 60, { holdMs: 900 }).ok, false);
});

test('scoreSlide requires in-tune endpoints moving in the right direction', () => {
  // Up a perfect 5th: C4 -> G4.
  const up = [frame(0, 60), frame(100, 62), frame(200, 64), frame(300, 67)];
  const res = scoreSlide(up, 60, 67);
  assert.equal(res.ok, true);
  assert.equal(res.startOk, true);
  assert.equal(res.endOk, true);
  assert.equal(res.moved, true);
  // Down a perfect 5th: G4 -> C4.
  const down = [frame(0, 67), frame(100, 64), frame(200, 62), frame(300, 60)];
  assert.equal(scoreSlide(down, 67, 60).ok, true);
  // Correct endpoint pitches after prolonged unvoiced/stalled gaps are not a glide.
  const gapped = [frame(0, 60), frame(120, 60), frame(4900, 67)];
  assert.equal(scoreSlide(gapped, 60, 67).ok, false);
  const gapWithMiddle = [frame(0, 60), frame(100, 63), frame(800, 67)];
  assert.equal(scoreSlide(gapWithMiddle, 60, 67).ok, false);
  // Repeated endpoints and an instant jump provide no in-between evidence.
  assert.equal(scoreSlide([frame(0, 60), frame(100, 60), frame(200, 67)], 60, 67).ok, false);
  assert.equal(scoreSlide([frame(0, 67), frame(100, 66), frame(200, 64)], 67, 64).ok, true);
  // Right endpoints but wrong direction of travel.
  const wrongWay = [frame(0, 60), frame(100, 59), frame(200, 57), frame(300, 55)];
  const ww = scoreSlide(wrongWay, 60, 67);
  assert.equal(ww.ok, false);
  assert.equal(ww.moved, false);
  // Start off the from-note.
  const lateStart = [frame(0, 62), frame(100, 64), frame(200, 67)];
  assert.equal(scoreSlide(lateStart, 60, 67).startOk, false);
  assert.equal(scoreSlide(lateStart, 60, 67).ok, false);
  // End off the to-note.
  const shortEnd = [frame(0, 60), frame(100, 62), frame(200, 64)];
  assert.equal(scoreSlide(shortEnd, 60, 67).endOk, false);
  // Same note is not a slide.
  assert.equal(scoreSlide(frames(5, 50, 0, 60), 60, 60).ok, false);
  // Too few frames.
  assert.equal(scoreSlide(frames(2, 50, 0, 60), 60, 67).enough, false);
  // Cents tolerance at the endpoints.
  assert.equal(scoreSlide([frame(0, 60, 50), frame(100, 67, -50)], 60, 67, { minFrames: 2 }).ok, true);
  assert.equal(scoreSlide([frame(0, 60, 51), frame(100, 67, 0)], 60, 67, { minFrames: 2 }).ok, false);
});

test('scoreBreath rewards long, gapless, steady in-tune singing', () => {
  // 2 s of steady frames (50 ms apart, cents wobble +/-10): passes 1500 ms.
  const steady = Array.from({ length: 41 }, (_, i) => frame(i * 50, 60, (i % 3) * 10 - 10));
  const res = scoreBreath(steady, 60, { minMs: 1500 });
  assert.equal(res.ok, true);
  assert.ok(res.heldMs >= 1500, `held ${res.heldMs}`);
  assert.equal(res.steady, true);
  // Too short.
  assert.equal(scoreBreath(frames(20, 50, 0, 60), 60, { minMs: 1500 }).ok, false);
  // A long gap between in-tune frames means the breath broke.
  const broken = [...frames(20, 50, 0, 60), ...frames(20, 50, 1500, 60)];
  const b = scoreBreath(broken, 60, { minMs: 1500 });
  assert.equal(b.ok, false);
  assert.equal(b.steady, false);
  assert.ok(b.worstGapMs > 400);
  // Pitch wander beyond the steady band.
  const wandering = Array.from({ length: 41 }, (_, i) => frame(i * 50, 60, (i % 2 ? 30 : -30)));
  const w = scoreBreath(wandering, 60, { minMs: 1500 });
  assert.equal(w.ok, false);
  assert.ok(w.spreadCents > 35);
  // Off-note frames do not count toward the hold.
  assert.equal(scoreBreath(frames(41, 50, 0, 62), 60, { minMs: 1500 }).enough, false);
  assert.equal(scoreBreath([], 60, { minMs: 1500 }).ok, false);
});

test('range-appropriate targets stay inside the range', () => {
  const range = { low: 60, high: 81 };
  for (const rv of [0, 0.5, 0.999]) {
    const t = pickInRange(range, () => rv);
    assert.ok(t >= 60 && t <= 81);
  }
  assert.equal(pickInRange(range, () => 0), 60);
  assert.equal(pickInRange(range, () => 0.999), 81);
  assert.equal(pickInRange(null, () => 0.5), null);
  assert.equal(pickInRange({ low: 70, high: 60 }, () => 0.5), null);

  // Slide pairs: both notes inside, exactly `semitones` apart, direction by rng.
  for (const rv of [0.1, 0.4, 0.6, 0.9]) {
    const up = slidePair(range, 7, seq([0.1, rv])); // first rng draw < 0.5 => up
    assert.ok(up.from >= 60 && up.to <= 81 && up.to - up.from === 7, `up ${JSON.stringify(up)}`);
    const down = slidePair(range, 7, seq([0.9, rv])); // first draw >= 0.5 => down
    assert.ok(down.from <= 81 && down.to >= 60 && down.from - down.to === 7, `down ${JSON.stringify(down)}`);
  }
  assert.equal(slidePair(range, 30, () => 0.5), null); // too wide for the range
  assert.equal(slidePair(range, 0, () => 0.5), null);
  assert.equal(slidePair(null, 7, () => 0.5), null);
  // Extreme rng values still land inside the range.
  const lo = slidePair(range, 7, seq([0.1, 0]));
  assert.deepEqual([lo.from, lo.to], [60, 67]);
  const hi = slidePair(range, 7, seq([0.1, 0.999]));
  assert.deepEqual([hi.from, hi.to], [74, 81]);
});

test('level ladders for hold, slide and breath clamp to levels 1-3', () => {
  assert.deepEqual([holdMsForLevel(1), holdMsForLevel(2), holdMsForLevel(3)], [...HOLD_MS]);
  assert.equal(holdMsForLevel(0), HOLD_MS[0]);
  assert.equal(holdMsForLevel(99), HOLD_MS[2]);
  assert.deepEqual([slideStepsForLevel(1), slideStepsForLevel(2), slideStepsForLevel(3)], [...SLIDE_STEPS]);
  assert.equal(slideStepsForLevel(99), SLIDE_STEPS[2]);
  assert.deepEqual([breathMsForLevel(1), breathMsForLevel(2), breathMsForLevel(3)], [...BREATH_MS]);
  assert.equal(breathMsForLevel(0), BREATH_MS[0]);
  assert.ok(HOLD_MS[0] < HOLD_MS[2] && BREATH_MS[0] < BREATH_MS[2], 'targets grow with level');
});

test('voiceTypeLabels carries the DRAFT marker on every range display', () => {
  // C4 sits in all six DRAFT ranges, in VOICE_RANGES table order.
  const labels = voiceTypeLabels(60);
  assert.equal(labels.length, VOICE_RANGES.length);
  labels.forEach((l, i) => {
    assert.equal(l, `${VOICE_RANGES[i].name}${DRAFT_TAG}`);
    assert.ok(l.endsWith('DRAFT)'), `${l} carries the marker`);
  });
  assert.deepEqual(voiceTypeLabels(40), [`Bass${DRAFT_TAG}`]); // E2: bass only
  assert.deepEqual(voiceTypeLabels(85), []); // above every DRAFT range
  assert.deepEqual(voiceTypeLabels(39), []); // below every DRAFT range
});

test('targetFreq derives from the note math (A4 = 440 Hz)', () => {
  assert.equal(targetFreq(69), 440);
  assert.ok(Math.abs(targetFreq(60) - 261.6256) < 0.001);
});
