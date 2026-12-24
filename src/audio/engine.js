// WebAudio synthesis engine. Owns the AudioContext (created/resumed on a user
// gesture to satisfy mobile autoplay policies), a master chain, and a set of
// synthesized instruments used by challenges, creatures and the UI.

import { midiToFreq } from '../core/notes.js';

export const INSTRUMENTS = ['piano', 'flute', 'bell', 'pluck', 'voice', 'click'];

// iPhone/iPad: without an audio session type, Web Audio follows the ring/silent
// switch and a phone on silent plays nothing. 'playback' lets the game sound
// like a media app; the microphone switches to 'play-and-record' while it runs.
// Browsers without navigator.audioSession ignore this. Never throws.
export function setAudioSession(type) {
  try {
    const session = globalThis.navigator?.audioSession;
    if (session && session.type !== type) session.type = type;
    return !!session;
  } catch {
    return false;
  }
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.started = false;
    this.voices = new Map();
    this.dest = null; // optional alternative output for withDestination()
  }

  // Must be called from a user gesture. Safe to call repeatedly.
  async start() {
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.resumeContext();
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    setAudioSession('playback');
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    this.started = await this.resumeContext();
    return this.started;
  }

  async resumeContext() {
    const ctx = this.ctx;
    if (!ctx) return false;
    if (ctx.state === 'running') return true;
    let timer;
    try {
      await Promise.race([
        ctx.resume(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Audio start timed out')), 3000);
        }),
      ]);
      return this.ctx === ctx && ctx.state === 'running';
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  // Own every scheduled source so closing a challenge also cancels its audio.
  // Merely cancelling UI timers cannot cancel an oscillator already scheduled.
  trackSource(source, output) {
    let sources = this.voices.get(output);
    if (!sources) this.voices.set(output, sources = new Set());
    sources.add(source);
    source.onended = () => {
      source.disconnect();
      sources.delete(source);
      if (!sources.size) {
        output.disconnect();
        this.voices.delete(output);
      }
    };
    return source;
  }

  stopAll() {
    for (const [output, sources] of this.voices) {
      for (const source of sources) {
        source.onended = null;
        try { source.stop(0); } catch { /* already ended */ }
        source.disconnect();
      }
      output.disconnect();
    }
    this.voices.clear();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  // Route everything scheduled inside fn() through another node (for example
  // the walkable world's own channel, which is muted while an activity is open).
  withDestination(node, fn) {
    const prev = this.dest;
    this.dest = node ?? null;
    try { return fn(); } finally { this.dest = prev; }
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  // Map an AudioContext time to a performance.now() timestamp (for tap scoring).
  perfTimeFor(audioTime) {
    return performance.now() + (audioTime - this.now()) * 1000;
  }

  env(gainNode, t, { attack = 0.008, decay = 0.0001, sustain = 0, release = 0.08, peak = 0.5, dur = 0.5 }) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    if (sustain > 0) {
      g.exponentialRampToValueAtTime(sustain, t + attack + decay + dur);
      g.setValueAtTime(sustain, t + attack + decay + dur);
      g.exponentialRampToValueAtTime(0.0001, t + attack + decay + dur + release);
    } else {
      g.exponentialRampToValueAtTime(0.0001, t + attack + Math.max(decay, dur));
    }
  }

  // Play one note. midi: MIDI note number. Returns the audio-time it starts.
  playNote(midi, { instrument = 'piano', when = 0, dur = 0.6, gain = 0.5, freq = null } = {}) {
    if (!this.ctx) return 0;
    const f = freq ?? midiToFreq(midi);
    const t = this.now() + Math.max(0, when);
    const out = this.ctx.createGain();
    out.connect(this.dest ?? this.master);
    const o = { t, f, dur, gain, out };
    switch (instrument) {
      case 'flute': this.#flute(o); break;
      case 'bell': this.#bell(o); break;
      case 'pluck': this.#pluck(o); break;
      case 'voice': this.#voice(o); break;
      case 'click': this.#click(o, gain); return t;
      case 'piano': default: this.#piano(o); break;
    }
    return t;
  }

  #piano({ t, f, dur, gain, out }) {
    const partials = [[1, 1], [2, 0.45], [3, 0.22], [4, 0.1], [5, 0.05]];
    for (const [mult, amp] of partials) {
      const osc = this.trackSource(this.ctx.createOscillator(), out);
      osc.type = 'sine';
      osc.frequency.value = f * mult;
      const g = this.ctx.createGain();
      this.env(g, t, { attack: 0.005, peak: gain * amp * 0.5, dur: Math.max(0.25, dur) / mult });
      osc.connect(g).connect(out);
      osc.start(t); osc.stop(t + dur + 0.4);
    }
  }

  #flute({ t, f, dur, gain, out }) {
    const osc = this.trackSource(this.ctx.createOscillator(), out);
    osc.type = 'sine';
    osc.frequency.value = f;
    // Gentle vibrato.
    const lfo = this.trackSource(this.ctx.createOscillator(), out);
    lfo.frequency.value = 5.5;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = f * 0.006;
    lfo.connect(lfoGain).connect(osc.frequency);
    const g = this.ctx.createGain();
    this.env(g, t, { attack: 0.06, decay: 0.05, sustain: gain * 0.5, release: 0.15, peak: gain * 0.55, dur });
    osc.connect(g).connect(out);
    osc.start(t); lfo.start(t);
    osc.stop(t + dur + 0.4); lfo.stop(t + dur + 0.4);
  }

  #bell({ t, f, dur, gain, out }) {
    const partials = [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.9, 0.12]];
    for (const [mult, amp] of partials) {
      const osc = this.trackSource(this.ctx.createOscillator(), out);
      osc.type = 'sine';
      osc.frequency.value = f * mult;
      const g = this.ctx.createGain();
      this.env(g, t, { attack: 0.003, peak: gain * amp * 0.35, dur: Math.max(0.6, dur * 1.6) / Math.sqrt(mult) });
      osc.connect(g).connect(out);
      osc.start(t); osc.stop(t + dur * 2 + 0.6);
    }
  }

  #pluck({ t, f, dur, gain, out }) {
    const osc = this.trackSource(this.ctx.createOscillator(), out);
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(f * 8, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + Math.max(0.2, dur));
    filt.Q.value = 2;
    const g = this.ctx.createGain();
    this.env(g, t, { attack: 0.004, peak: gain * 0.4, dur: Math.max(0.2, dur) });
    osc.connect(filt).connect(g).connect(out);
    osc.start(t); osc.stop(t + dur + 0.3);
  }

  #voice({ t, f, dur, gain, out }) {
    // "Aah"-like sung tone: sawtooth through a bandpass, with vibrato.
    const osc = this.trackSource(this.ctx.createOscillator(), out);
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    const lfo = this.trackSource(this.ctx.createOscillator(), out);
    lfo.frequency.value = 5.2;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = f * 0.008;
    lfo.connect(lfoGain).connect(osc.frequency);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    this.env(g, t, { attack: 0.09, decay: 0.08, sustain: gain * 0.4, release: 0.2, peak: gain * 0.5, dur });
    osc.connect(bp).connect(g).connect(out);
    osc.start(t); lfo.start(t);
    osc.stop(t + dur + 0.5); lfo.stop(t + dur + 0.5);
  }

  #click(o, gain) {
    const { t, out } = o;
    const len = Math.floor(this.ctx.sampleRate * 0.03);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.trackSource(this.ctx.createBufferSource(), out);
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.value = gain * 0.9;
    src.connect(hp).connect(g).connect(out);
    src.start(t);
  }

  // A sustained tone whose pitch and loudness can change while it sounds
  // (Tuning Garden slider, Dynamics Stage fader). Tracked like every other
  // source, so stopAll() silences it. Returns { setFreq, setGain, stop }.
  startTone({ freq = 440, gain = 0.35, bright = 0.25 } = {}) {
    if (!this.ctx) return null;
    const ctx = this.ctx;
    const t = this.now();
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.06);
    out.connect(this.dest ?? this.master);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    lp.connect(out);
    const o1 = this.trackSource(ctx.createOscillator(), out);
    o1.type = 'triangle';
    o1.frequency.value = freq;
    o1.connect(lp);
    const g2 = ctx.createGain();
    g2.gain.value = bright;
    g2.connect(lp);
    const o2 = this.trackSource(ctx.createOscillator(), out);
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    o2.connect(g2);
    o1.start(t); o2.start(t);
    let stopped = false;
    return {
      setFreq: (f) => {
        if (stopped || !Number.isFinite(f) || f <= 0) return;
        const now = ctx.currentTime;
        o1.frequency.setTargetAtTime(f, now, 0.015);
        o2.frequency.setTargetAtTime(f * 2, now, 0.015);
      },
      setGain: (g) => {
        if (stopped) return;
        out.gain.setTargetAtTime(Math.max(0.0002, Math.min(0.9, g)), ctx.currentTime, 0.04);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setTargetAtTime(0.0001, now, 0.03);
        try { o1.stop(now + 0.2); o2.stop(now + 0.2); } catch { /* already stopped */ }
      },
    };
  }

  // A pitched "wood tick" used for rhythm patterns (distinct from the click).
  playTick({ when = 0, high = false, gain = 0.5 } = {}) {
    if (!this.ctx) return 0;
    const t = this.now() + Math.max(0, when);
    const g = this.ctx.createGain();
    const osc = this.trackSource(this.ctx.createOscillator(), g);
    osc.type = 'square';
    osc.frequency.value = high ? 1560 : 1040;
    this.env(g, t, { attack: 0.002, peak: gain * 0.22, dur: 0.045 });
    osc.connect(g).connect(this.dest ?? this.master);
    osc.start(t); osc.stop(t + 0.12);
    return t;
  }

  // Play a sequence of { midi, dur, gap } starting at `when` seconds from now.
  // Returns array of { audioTime, perfTime, midi } for each onset.
  playSequence(notes, { instrument = 'piano', when = 0.1, noteDur = 0.45, gain = 0.5 } = {}) {
    if (!this.ctx) return [];
    const onsets = [];
    let t = when;
    for (const n of notes) {
      const dur = n.dur ?? noteDur;
      const at = this.playNote(n.midi ?? n, { instrument, when: t, dur, gain });
      onsets.push({ audioTime: at, perfTime: this.perfTimeFor(at), midi: n.midi ?? n });
      t += dur + (n.gap ?? 0.02);
    }
    return onsets;
  }

  // Play a rhythm pattern (array of beat-lengths, 1 = one beat). Returns onset perf times.
  playRhythm(pattern, { bpm = 100, when = 0.15, highEvery = 1, gain = 0.5 } = {}) {
    if (!this.ctx) return [];
    const beat = 60 / bpm;
    const onsets = [];
    let t = when;
    for (let i = 0; i < pattern.length; i++) {
      const isDownbeat = i % (highEvery * 2) === 0;
      const at = this.playTick({ when: t, high: isDownbeat, gain });
      onsets.push({ perfTime: this.perfTimeFor(at), beatIndex: i, beats: pattern[i] });
      t += pattern[i] * beat;
    }
    return { onsets, totalBeats: pattern.reduce((a, b) => a + b, 0), beat, endPerfTime: this.perfTimeFor(this.now() + t) };
  }
}
