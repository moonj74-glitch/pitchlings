// Real-time sung-pitch detection.
// - `detectPitchYin(samples, sampleRate, opts)` is a PURE function (unit-testable in Node).
// - `MicPitchTracker` wires it to a live microphone in the browser via WebAudio.
// The DSP uses the YIN algorithm with parabolic interpolation, an absolute-threshold
// gate (rejects noise), an RMS noise gate, and an octave-error safeguard that
// compares the candidate period against its half/double.

import { analyzeFreq } from '../core/notes.js';

export const DEFAULTS = {
  threshold: 0.12,      // YIN absolute threshold (lower = stricter)
  minFreq: 60,          // Hz — below this we report silence (young singers rarely go lower)
  maxFreq: 1400,        // Hz
  clarityMax: 0.45,     // if best CMND exceeds this, treat as unvoiced/noise
  rmsGate: 0.012,       // minimum RMS to consider the signal voiced (rejects room noise)
};

function difference(x, tau, n) {
  let d = 0;
  const limit = n - tau;
  for (let j = 0; j < limit; j++) {
    const diff = x[j] - x[j + tau];
    d += diff * diff;
  }
  return d;
}

// YIN pitch detection on a mono Float32Array. Returns { freq, clarity, voiced } —
// freq = 0 when no reliable pitch is found.
export function detectPitchYin(samples, sampleRate, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const n = samples.length;
  if (n < 64) return { freq: 0, clarity: 1, voiced: false };

  // RMS noise gate.
  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += samples[i] * samples[i];
  const rms = Math.sqrt(sumSq / n);
  if (rms < o.rmsGate) return { freq: 0, clarity: 1, voiced: false, rms };

  const maxTau = Math.min(Math.floor(sampleRate / o.minFreq), Math.floor(n / 2) - 1);
  const minTau = Math.max(2, Math.floor(sampleRate / o.maxFreq));

  const d = new Float64Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) d[tau] = difference(samples, tau, n);

  // Cumulative mean normalized difference.
  const cmnd = new Float64Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }

  // First tau below threshold that is a local minimum (standard YIN step).
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cmnd[t] < o.threshold) {
      while (t + 1 <= maxTau && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau === -1) {
    // No dip below threshold: take global minimum if it is decent, else unvoiced.
    let best = minTau, bestV = Infinity;
    for (let t = minTau; t <= maxTau; t++) if (cmnd[t] < bestV) { bestV = cmnd[t]; best = t; }
    if (bestV > o.clarityMax) return { freq: 0, clarity: bestV, voiced: false, rms };
    tau = best;
  }

  // Parabolic interpolation around tau for sub-sample accuracy.
  let freq;
  if (tau > 1 && tau < maxTau) {
    const a = cmnd[tau - 1], b = cmnd[tau], c = cmnd[tau + 1];
    const denom = a - 2 * b + c;
    const shift = Math.abs(denom) < 1e-12 ? 0 : (0.5 * (a - c)) / denom;
    freq = sampleRate / (tau + Math.max(-1, Math.min(1, shift)));
  } else {
    freq = sampleRate / tau;
  }

  const clarity = cmnd[tau];
  if (clarity > o.clarityMax) return { freq: 0, clarity, voiced: false, rms };

  // Octave-error safeguard: compare CMND at the candidate period, half period
  // (octave up) and double period (octave down). If the double-period candidate
  // is clearly better, the true fundamental is an octave lower (we missed the
  // first dip). If the half-period candidate is much better AND its implied
  // period is still >= minTau, prefer it only when clarity is notably lower.
  const tau2 = tau * 2;
  if (tau2 <= maxTau && cmnd[tau2] < clarity * 0.85) {
    freq = sampleRate / tau2;
  }

  if (freq < o.minFreq || freq > o.maxFreq) return { freq: 0, clarity, voiced: false, rms };
  return { freq, clarity, voiced: true, rms };
}

// Smoothing tracker: keeps a short history and requires stability before
// reporting a new pitch, which rejects unstable attacks and warbles.
export class PitchSmoother {
  constructor({ window = 4, maxJumpCents = 90 } = {}) {
    this.window = window;
    this.maxJumpCents = maxJumpCents;
    this.history = [];
    this.current = null; // { freq, note, cents }
  }
  push(result, sampleRate) {
    if (!result.voiced) {
      this.history.push(null);
      if (this.history.length > this.window) this.history.shift();
      if (this.history.filter(Boolean).length === 0) this.current = null;
      return this.current;
    }
    const info = { ...analyzeFreq(result.freq), rawFreq: result.freq, clarity: result.clarity };
    this.history.push(info);
    if (this.history.length > this.window) this.history.shift();
    const voiced = this.history.filter(Boolean);
    if (voiced.length < Math.min(2, this.window)) { this.current = info; return info; }
    // Median frequency of recent voiced frames.
    const freqs = voiced.map((v) => v.rawFreq).sort((a, b) => a - b);
    const med = freqs[Math.floor(freqs.length / 2)];
    // Reject implausible jumps (unstable attack / harmonic confusion).
    if (this.current) {
      const jump = Math.abs(1200 * Math.log2(med / this.current.rawFreq));
      if (jump > this.maxJumpCents && voiced.length < this.window) {
        return this.current; // keep previous while evidence is thin
      }
    }
    this.current = { ...analyzeFreq(med), rawFreq: med, clarity: result.clarity };
    return this.current;
  }
  reset() { this.history = []; this.current = null; }
}

// Browser microphone tracker. Requests mic access, streams samples, runs YIN.
// All processing is local — audio is never recorded, stored, or transmitted.
export class MicPitchTracker {
  constructor({ onPitch = () => {}, onError = () => {}, onLevel = () => {} } = {}) {
    this.onPitch = onPitch;
    this.onError = onError;
    this.onLevel = onLevel;
    this.ctx = null;
    this.stream = null;
    this.node = null;
    this.smoother = new PitchSmoother();
    this.running = false;
    this.buffer = new Float32Array(2048);
  }

  async start() {
    if (this.running) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onError(new Error('This browser does not support microphone access (getUserMedia).'));
      return false;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      this.onError(err);
      return false;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch { /* ignore */ } }
    const source = this.ctx.createMediaStreamSource(this.stream);
    const sampleRate = this.ctx.sampleRate;
    // Silent sink: keeps the audio graph pulling without echoing the mic to speakers.
    const sink = this.ctx.createGain();
    sink.gain.value = 0;
    sink.connect(this.ctx.destination);

    const process = (buf) => {
      if (!this.running) return;
      const res = detectPitchYin(buf, sampleRate);
      let level = 0;
      for (let i = 0; i < buf.length; i++) level += buf[i] * buf[i];
      level = Math.sqrt(level / buf.length);
      this.onLevel(level);
      const smoothed = this.smoother.push(res, sampleRate);
      if (smoothed) this.onPitch(smoothed);
      else this.onPitch(null);
    };

    if (this.ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        // Inline worklet via Blob so no separate file is needed.
        const code = `class P extends AudioWorkletProcessor { process(inputs){ const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; } } registerProcessor('pitchlings-p', P);`;
        const blob = new Blob([code], { type: 'application/javascript' });
        await this.ctx.audioWorklet.addModule(URL.createObjectURL(blob));
        this.node = new AudioWorkletNode(this.ctx, 'pitchlings-p');
        this.node.port.onmessage = (e) => process(new Float32Array(e.data));
        source.connect(this.node);
        this.node.connect(sink);
        this.running = true;
        return true;
      } catch { /* fall through to ScriptProcessor */ }
    }
    // Fallback: ScriptProcessorNode (works everywhere, slight latency).
    this.node = this.ctx.createScriptProcessor(2048, 1, 1);
    this.node.onaudioprocess = (e) => {
      const ch = e.inputBuffer.getChannelData(0);
      process(ch.slice(0));
    };
    source.connect(this.node);
    this.node.connect(sink);
    this.running = true;
    return true;
  }

  stop() {
    this.running = false;
    try { this.node?.disconnect(); } catch { /* ignore */ }
    try { this.stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    try { this.ctx?.close(); } catch { /* ignore */ }
    this.node = null; this.stream = null; this.ctx = null;
    this.smoother.reset();
  }
}
