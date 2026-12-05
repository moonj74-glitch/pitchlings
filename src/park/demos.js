// Short sound demonstrations: every creature's concept, and every activity's
// "Hear it" button. Uses only the synth engine; safe to call when muted.
import { CHORDS } from '../core/notes.js';
import { songNotes, STARTER_SONG } from './song.js';

const scaleFrom = (root, steps) => steps.reduce((acc, s) => [...acc, acc[acc.length - 1] + s], [root]);

// A view of the engine that transposes and scales everything a demo plays.
// (Only public methods are overridden; they call the real engine.)
function shifted(engine, transpose, gain) {
  if (!transpose && gain === 1) return engine;
  const e = Object.create(engine);
  e.playNote = (midi, o = {}) => engine.playNote(midi + transpose, { ...o, gain: (o.gain ?? 0.5) * gain });
  e.playTick = (o = {}) => engine.playTick({ ...o, gain: (o.gain ?? 0.5) * gain });
  return e;
}

// opts.stop: silence whatever is playing first (default). opts.transpose /
// opts.gain: the walkable world plays each creature's tune softly and in a
// different key every time, so it never hands out a fixed reference pitch.
export function playCreatureDemo(realEngine, def, { stop = true, transpose = 0, gain = 1 } = {}) {
  const d = def?.demo;
  if (!d || !realEngine?.ctx) return;
  if (stop) realEngine.stopAll?.();
  const engine = shifted(realEngine, transpose, gain);
  switch (d.kind) {
    case 'arpeggio': {
      const chord = CHORDS[d.chord] ?? CHORDS.major;
      engine.playSequence([...chord.map((s) => d.root + s), d.root + 12], { instrument: 'flute', noteDur: 0.42, gain: 0.5 });
      break;
    }
    case 'rhythm': engine.playRhythm(d.pattern, { bpm: d.bpm, gain: 0.6 }); break;
    case 'legato': engine.playSequence(d.notes.map((m) => ({ midi: m, dur: 0.55, gap: 0 })), { instrument: 'flute', noteDur: 0.55, gain: 0.5 }); break;
    case 'hold': engine.playNote(d.note, { instrument: 'voice', dur: d.seconds, gain: 0.55 }); break;
    case 'crescendo':
      for (let i = 0; i < 8; i++) engine.playNote(d.note, { instrument: 'voice', when: (i * d.seconds) / 8, dur: d.seconds / 8 * 0.95, gain: 0.06 + (i / 8) * 0.55 });
      break;
    case 'octave':
      engine.playNote(d.note, { instrument: 'bell', dur: 1.2, gain: 0.5 });
      engine.playNote(d.note + 12, { instrument: 'bell', when: 0.7, dur: 1.2, gain: 0.45 });
      engine.playNote(d.note, { instrument: 'bell', when: 1.5, dur: 1.4, gain: 0.4 });
      engine.playNote(d.note + 12, { instrument: 'bell', when: 1.5, dur: 1.4, gain: 0.35 });
      break;
    case 'cadence':
      [67, 65, 64, 62].forEach((m, i) => engine.playNote(m, { instrument: 'piano', when: i * 0.35, dur: 0.33, gain: 0.45 }));
      engine.playNote(60, { instrument: 'piano', when: 1.5, dur: 1.4, gain: 0.55 });
      break;
    case 'offbeat': {
      const beat = 60 / d.bpm;
      for (let i = 0; i < 8; i++) engine.playTick({ when: 0.1 + i * beat, high: i % 4 === 0, gain: 0.3 });
      for (let i = 0; i < 8; i++) engine.playNote(72, { instrument: 'pluck', when: 0.1 + (i + 0.5) * beat, dur: 0.12, gain: 0.5 });
      break;
    }
    case 'scale': engine.playSequence(scaleFrom(d.root, d.steps), { instrument: 'flute', noteDur: 0.3, gain: 0.45 }); break;
    case 'picardy': {
      const chord = (notes, at, dur) => notes.forEach((m) => engine.playNote(m, { instrument: 'piano', when: at, dur, gain: 0.32 }));
      chord([57, 60, 64], 0.1, 0.8); chord([62, 65, 69], 0.95, 0.8); chord([64, 68, 71], 1.8, 0.8); chord([57, 61, 64], 2.65, 1.6);
      break;
    }
    case 'pickup': {
      const beat = 60 / 100;
      engine.playNote(67, { instrument: 'pluck', when: 0.1, dur: 0.25, gain: 0.45 });
      engine.playNote(69, { instrument: 'pluck', when: 0.1 + beat / 2, dur: 0.25, gain: 0.45 });
      for (let i = 0; i < 4; i++) engine.playTick({ when: 0.1 + beat + i * beat, high: i === 0, gain: i === 0 ? 0.6 : 0.3 });
      engine.playNote(72, { instrument: 'pluck', when: 0.1 + beat, dur: 0.6, gain: 0.6 });
      break;
    }
    case 'tempo': {
      const beat = 60 / d.bpm;
      for (let i = 0; i < 8; i++) engine.playTick({ when: 0.1 + i * beat, high: i % 4 === 0, gain: 0.45 });
      break;
    }
    case 'triad':
      [0, 4, 7].forEach((s, i) => engine.playNote(d.root + s, { instrument: 'piano', when: i * 0.4, dur: 1.6 - i * 0.4, gain: 0.4 }));
      [0, 3, 7].forEach((s) => engine.playNote(d.root + s, { instrument: 'piano', when: 1.8, dur: 1.2, gain: 0.35 }));
      break;
    case 'tritone':
      engine.playNote(d.root, { instrument: 'flute', dur: 1.2, gain: 0.4 });
      engine.playNote(d.root + 6, { instrument: 'flute', dur: 1.2, gain: 0.4 });
      engine.playNote(d.root - 1, { instrument: 'flute', when: 1.3, dur: 1.2, gain: 0.4 });
      engine.playNote(d.root + 7, { instrument: 'flute', when: 1.3, dur: 1.2, gain: 0.4 });
      break;
    case 'harmony':
      [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]].forEach((ch, i) => ch.forEach((s) => engine.playNote(d.root + s, { instrument: 'piano', when: i * 0.7, dur: 0.66, gain: 0.3 })));
      break;
    case 'chromatic':
      engine.playSequence(Array.from({ length: 13 }, (_, i) => d.root + i), { instrument: 'pluck', noteDur: 0.16, gain: 0.45 });
      break;
    case 'modulation':
      engine.playSequence([60, 64, 67, 72, 62, 66, 69, 74], { instrument: 'flute', noteDur: 0.28, gain: 0.45 });
      break;
    case 'counterpoint':
      engine.playSequence([72, 74, 76, 74, 72], { instrument: 'flute', noteDur: 0.45, gain: 0.4 });
      engine.playSequence([60, 59, 57, 59, 60], { instrument: 'pluck', noteDur: 0.45, gain: 0.4 });
      break;
    case 'polyrhythm': {
      const bar = 2 * 60 / d.bpm;
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 2; i++) engine.playNote(48, { instrument: 'pluck', when: 0.1 + r * bar + i * bar / 2, dur: 0.15, gain: 0.55 });
        for (let i = 0; i < 3; i++) engine.playTick({ when: 0.1 + r * bar + i * bar / 3, high: true, gain: 0.35 });
      }
      break;
    }
    default: engine.playNote(69, { instrument: 'bell', dur: 1, gain: 0.5 });
  }
}

// Activities without a single host creature still demonstrate what they teach.
export function playActivityDemo(engine, activityId, creatureDef) {
  if (!engine?.ctx) return;
  engine.stopAll?.();
  switch (activityId) {
    case 'meter': {
      const beat = 0.42;
      for (let i = 0; i < 6; i++) engine.playTick({ when: 0.1 + i * beat, high: i % 3 === 0, gain: i % 3 === 0 ? 0.6 : 0.25 });
      for (let i = 0; i < 8; i++) engine.playTick({ when: 2.8 + i * beat, high: i % 4 === 0, gain: i % 4 === 0 ? 0.6 : 0.25 });
      break;
    }
    case 'crystal-stairs': engine.playSequence(scaleFrom(60, [2, 2, 1, 2, 2, 2, 1]), { instrument: 'bell', noteDur: 0.28, gain: 0.45 }); break;
    case 'composer': engine.playSequence([60, 64, 67, 64, 65, 69, 67, 60], { instrument: 'flute', noteDur: 0.3, gain: 0.45 }); break;
    case 'circle': engine.playSequence([60, 67, 62, 69, 64, 71], { instrument: 'bell', noteDur: 0.35, gain: 0.45 }); break;
    case 'garden': engine.playSequence([72, 76, 79, 84], { instrument: 'bell', noteDur: 0.25, gain: 0.4 }); break;
    case 'bandstand': for (const n of songNotes(STARTER_SONG).filter((x) => x.step < 8)) engine.playNote(n.midi, { instrument: n.instrument, when: n.when, dur: n.dur, gain: n.gain }); break;
    case 'dynamics':
      if (creatureDef) playCreatureDemo(engine, creatureDef);
      [64, 64, 64, 64].forEach((m, i) => engine.playNote(m, { instrument: 'piano', when: 3.4 + i * 0.3, dur: 0.1, gain: 0.5 }));
      engine.playNote(64, { instrument: 'flute', when: 4.8, dur: 1.2, gain: 0.45 });
      break;
    default:
      if (creatureDef) playCreatureDemo(engine, creatureDef);
      else engine.playNote(69, { instrument: 'bell', dur: 1, gain: 0.5 });
  }
}
