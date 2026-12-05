// Sound for the walkable world, on its own channel so it can go silent the
// instant an activity opens (nothing may colour a listening or singing round):
//  - a soft bed with no pitch at all (a breeze and the odd bird),
//  - footsteps,
//  - each creature's tune, played softly as you come near — in a different
//    key every time, so the world never hands out a fixed reference note,
//  - a fanfare when a creature becomes your friend.
// The player's Sound on/off switch covers all of it (it is the master gain).
import { playCreatureDemo } from '../park/demos.js';

export function createWorldAudio(engine, { rng = Math.random } = {}) {
  let bus = null;
  let bed = null;
  let active = false;
  let nextChirp = 0;
  const lastMotif = new Map();

  function ensure() {
    const ctx = engine.ctx;
    if (!ctx || !engine.master) return false;
    if (bus && bus.context === ctx) return true;
    bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(engine.master);
    startBed(ctx);
    return true;
  }

  function startBed(ctx) {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = rng() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5;
    const sway = ctx.createOscillator();
    sway.frequency.value = 0.06;
    const swayGain = ctx.createGain();
    swayGain.gain.value = 240;
    sway.connect(swayGain).connect(bp.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.03;
    src.connect(bp).connect(g).connect(bus);
    src.start(); sway.start();
    bed = { src, sway };
  }

  // A soft, low thud with no pitch.
  function footstep(strong = false) {
    if (!active || !ensure()) return;
    const ctx = engine.ctx;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (rng() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = strong ? 520 : 380;
    const g = ctx.createGain();
    g.gain.value = strong ? 0.2 : 0.14;
    src.connect(lp).connect(g).connect(bus);
    src.start(t);
  }

  // A bird: two quick upward chirps at a random height (not a scale note).
  function chirp(t) {
    const ctx = engine.ctx;
    const base = 2200 + rng() * 1600;
    for (let k = 0; k < 2; k++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const at = t + k * 0.14;
      osc.frequency.setValueAtTime(base, at);
      osc.frequency.exponentialRampToValueAtTime(base * 1.35, at + 0.08);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.022, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
      osc.connect(g).connect(bus);
      osc.start(at); osc.stop(at + 0.12);
    }
  }

  return {
    // Called every frame by the world: active = the world is on screen and no panel covers it.
    update(isActive, nowMs) {
      if (!ensure()) return;
      if (isActive !== active) {
        active = isActive;
        bus.gain.setTargetAtTime(active ? 1 : 0, engine.ctx.currentTime, active ? 0.35 : 0.04);
      }
      if (active && nowMs >= nextChirp) {
        if (nextChirp) chirp(engine.ctx.currentTime + 0.05);
        nextChirp = nowMs + 5000 + rng() * 6000;
      }
    },
    footstep,
    // A creature's tune as you come near: quiet, at most once every 14 s per
    // creature, transposed by a random amount each time.
    motif(def, loudness = 0.5, nowMs = performance.now()) {
      if (!active || !def || !ensure()) return false;
      if (nowMs - (lastMotif.get(def.id) ?? -Infinity) < 14000) return false;
      lastMotif.set(def.id, nowMs);
      const transpose = Math.floor(rng() * 11) - 5;
      engine.withDestination(bus, () => playCreatureDemo(engine, def, { stop: false, transpose, gain: Math.max(0.15, Math.min(0.7, loudness)) }));
      return true;
    },
    // The bandstand: a whole song, on the world channel (silenced with it).
    perform(notes) {
      if (!ensure()) return false;
      engine.withDestination(bus, () => { for (const n of notes) engine.playNote(n.midi, { instrument: n.instrument, when: n.when, dur: n.dur, gain: n.gain }); });
      return true;
    },
    // A new friend: a bright rising flourish (random key).
    fanfare() {
      if (!ensure()) return;
      // Straight to the main output: it plays the moment a panel closes,
      // before the world channel has faded back in.
      const root = 67 + Math.floor(rng() * 7);
      [0, 4, 7, 12, 16].forEach((s, i) => engine.playNote(root + s, { instrument: 'bell', when: 0.05 + i * 0.11, dur: 0.5, gain: 0.42 }));
      [0, 7, 12].forEach((s) => engine.playNote(root + 12 + s, { instrument: 'bell', when: 0.7, dur: 1.2, gain: 0.3 }));
    },
    // The guide's friendly "hello": three quick bell taps (random key).
    hello() {
      if (!ensure()) return;
      const root = 72 + Math.floor(rng() * 5);
      [0, 4, 7].forEach((s, i) => engine.playNote(root + s, { instrument: 'bell', when: 0.03 + i * 0.09, dur: 0.3, gain: 0.35 }));
    },
    get active() { return active; },
    get busGain() { return bus?.gain.value ?? 0; },
  };
}
