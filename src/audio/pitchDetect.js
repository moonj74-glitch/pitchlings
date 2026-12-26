// Real-time sung-pitch detection.
// - `detectPitchYin(samples, sampleRate, opts)` is a PURE function (unit-testable in Node).
// - `MicPitchTracker` wires it to a live microphone in the browser via WebAudio.
// The DSP uses the YIN algorithm with parabolic interpolation, an absolute-threshold
// gate (rejects noise), an RMS noise gate, and an octave-error safeguard that
// compares the candidate period against its half/double.

import { analyzeFreq } from '../core/notes.js';
import { setAudioSession } from './engine.js';

export const DEFAULTS = {
  threshold: 0.12,      // YIN absolute threshold (lower = stricter)
  minFreq: 60,          // Hz — below this we report silence (young singers rarely go lower)
  maxFreq: 1400,        // Hz
  clarityMax: 0.45,     // if best CMND exceeds this, treat as unvoiced/noise
  rmsGate: 0.012,       // minimum RMS to consider the signal voiced (rejects room noise)
};

export const PITCH_WINDOW_SIZE = 2048;
// A sound card set to 96 or 192 kHz packs the same sound into 2 or 4 times as many samples. The window is made that
// much longer and then thinned back to about 48 kHz, so low voices are heard at any setting and the work stays the same.
export const thinning = (sampleRate) => (sampleRate >= 176400 ? 4 : sampleRate >= 88200 ? 2 : 1);
export function thin(samples, by) {
  if (by <= 1) return samples;
  const out = new Float32Array(Math.floor(samples.length / by));
  for (let i = 0; i < out.length; i++) { let sum = 0; for (let k = 0; k < by; k++) sum += samples[i * by + k]; out[i] = sum / by; }
  return out;
}
const CAPTURE_STALL_MS = 2500;

// An AudioWorklet render quantum is normally only 128 samples. YIN needs several
// full periods, so accumulate contiguous samples before sending a window to the
// main thread. Export the actual processor source so its streaming path is tested.
export const PITCH_WORKLET_SOURCE = `
class PitchlingsCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.size = (options && options.processorOptions && options.processorOptions.size) || ${PITCH_WINDOW_SIZE};
    this.samples = new Float32Array(this.size);
    this.offset = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    let read = 0;
    while (read < channel.length) {
      const count = Math.min(channel.length - read, this.samples.length - this.offset);
      this.samples.set(channel.subarray(read, read + count), this.offset);
      this.offset += count;
      read += count;
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples, [this.samples.buffer]);
        this.samples = new Float32Array(this.size);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('pitchlings-p', PitchlingsCapture);
`;

const clockNow = () => globalThis.performance?.now?.() ?? Date.now();

function releaseStream(stream) {
  for (const track of stream?.getTracks?.() ?? []) {
    try { track.stop(); } catch { /* already stopped */ }
  }
}

function closeContext(ctx) {
  if (!ctx || ctx.state === 'closed') return;
  try { ctx.close()?.catch?.(() => {}); } catch { /* already closing */ }
}

function waitForResume(promise) {
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error('Microphone audio could not start. Tap to try again.')), 3000);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timeout));
}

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
      // Never present old voiced evidence as a new sung frame. Otherwise silence
      // could advance a challenge's hold meter using the previous note.
      this.reset();
      return null;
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
    this.source = null;
    this.sink = null;
    this.node = null;
    this.smoother = new PitchSmoother();
    this.running = false;
    this.lastSampleAt = null;
    this.lastError = null;
    this._startedAt = null;
    this._generation = 0;
    this._startPromise = null;
    this._watchdog = null;
    this._trackListeners = [];
    this._moduleUrl = null;
    this._session = false; // set while this tracker holds the play-and-record session
  }

  // A retained object is not necessarily a live microphone after a phone locks,
  // changes its audio route, or revokes permission. Callers can check before reuse.
  isActive() {
    const tracks = this.stream?.getAudioTracks?.() ?? [];
    return this.running && this.ctx?.state === 'running' && tracks.length > 0 &&
      tracks.every((track) => track.readyState === 'live' && track.enabled !== false && !track.muted);
  }

  isHealthy() {
    if (!this.isActive()) return false;
    const last = this.lastSampleAt ?? this._startedAt;
    return last != null && clockNow() - last < CAPTURE_STALL_MS;
  }

  getStatus() {
    return {
      running: this.running,
      starting: !!this._startPromise,
      healthy: this.isHealthy(),
      contextState: this.ctx?.state ?? 'closed',
      hasSamples: this.lastSampleAt != null,
      lastSampleAt: this.lastSampleAt,
      error: this.lastError?.message ?? null,
    };
  }

  async start() {
    if (this.isHealthy()) return true;
    if (this._startPromise) return this._startPromise;
    this.stop();
    this.lastError = null;
    const generation = this._generation;
    const pending = this._start(generation);
    this._startPromise = pending;
    try {
      return await pending;
    } finally {
      if (this._startPromise === pending) this._startPromise = null;
    }
  }

  async _start(generation) {
    let stream = null;
    let ctx = null;
    const current = () => generation === this._generation;
    try {
      const mediaDevices = globalThis.navigator?.mediaDevices;
      if (!mediaDevices?.getUserMedia) {
        throw new Error('Microphone access needs a supported browser and HTTPS.');
      }
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext ||
        globalThis.window?.AudioContext || globalThis.window?.webkitAudioContext;
      if (!AC) throw new Error('This browser does not support microphone audio processing.');

      // iPhone: recording needs the play-and-record session (stop() restores playback).
      this._session = setAudioSession('play-and-record');
      // Start/resume on the original tap, before waiting for a permission dialog.
      ctx = new AC();
      this.ctx = ctx;
      const resumed = (ctx.state === 'running' ? Promise.resolve() : ctx.resume())
        .then(() => null, (error) => error);
      stream = await mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (!current()) { releaseStream(stream); closeContext(ctx); return false; }
      this.stream = stream;
      const resumeError = await waitForResume(resumed);
      if (!current()) return false;
      if (resumeError) throw resumeError;
      if (ctx.state !== 'running') throw new Error('Microphone audio is paused. Tap to try again.');
      if (!stream.getAudioTracks().some((track) => track.readyState === 'live' && track.enabled !== false)) {
        throw new Error('No active microphone was supplied. Check your microphone and try again.');
      }

      this.source = ctx.createMediaStreamSource(stream);
      this.sink = ctx.createGain();
      this.sink.gain.value = 0;
      this.sink.connect(ctx.destination);
      const by = thinning(ctx.sampleRate);
      const sampleRate = ctx.sampleRate / by;
      const size = PITCH_WINDOW_SIZE * by;
      const process = (buf) => {
        if (!current() || !this.running) return;
        this.lastSampleAt = clockNow();
        const result = detectPitchYin(thin(buf, by), sampleRate);
        this.onLevel(result.rms ?? 0);
        if (!current() || !this.running) return;
        this.onPitch(this.smoother.push(result, sampleRate));
      };

      if (ctx.audioWorklet && typeof globalThis.AudioWorkletNode !== 'undefined') {
        let moduleUrl;
        try {
          moduleUrl = URL.createObjectURL(new Blob([PITCH_WORKLET_SOURCE], { type: 'application/javascript' }));
          this._moduleUrl = moduleUrl;
          await ctx.audioWorklet.addModule(moduleUrl);
          if (!current()) return false;
          this.node = new AudioWorkletNode(ctx, 'pitchlings-p', { processorOptions: { size } });
          this.node.port.onmessage = (event) => process(event.data);
          this.node.onprocessorerror = () => this._fail(new Error('Microphone processing stopped. Tap to retry.'), generation);
        } catch (error) {
          if (!current()) return false;
          // Some supported browsers lack usable AudioWorklet/Blob loading. The
          // existing ScriptProcessor fallback also supplies a full YIN window.
          try { this.node?.disconnect(); } catch { /* not connected */ }
          this.node = null;
        } finally {
          if (moduleUrl) URL.revokeObjectURL(moduleUrl);
          if (this._moduleUrl === moduleUrl) this._moduleUrl = null;
        }
      }
      if (!current()) return false;
      if (!this.node) {
        this.node = ctx.createScriptProcessor(size, 1, 1);
        this.node.onaudioprocess = (event) => process(event.inputBuffer.getChannelData(0));
      }
      this.source.connect(this.node);
      this.node.connect(this.sink);
      this.running = true;
      this._startedAt = clockNow();
      this.lastSampleAt = null;

      const interrupted = () => this._fail(new Error('Microphone interrupted. Tap to reconnect.'), generation);
      for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', interrupted);
        track.addEventListener('mute', interrupted);
        this._trackListeners.push({ track, interrupted });
      }
      ctx.onstatechange = () => {
        if (current() && this.running && ctx.state !== 'running') interrupted();
      };
      this._watchdog = setInterval(() => {
        if (current() && this.running && !this.isHealthy()) {
          this._fail(new Error('No microphone audio is arriving. Tap to reconnect.'), generation);
        }
      }, 1000);
      this._watchdog.unref?.(); // Does not keep a Node lifecycle test alive.
      return true;
    } catch (error) {
      if (!current()) { releaseStream(stream); closeContext(ctx); return false; }
      this._fail(error, generation);
      return false;
    }
  }

  _fail(error, generation) {
    if (generation !== this._generation) return;
    this.lastError = error instanceof Error ? error : new Error(String(error));
    this.stop();
    this.onError(this.lastError);
  }

  stop() {
    this._generation++;
    this._startPromise = null;
    this.running = false;
    clearInterval(this._watchdog);
    this._watchdog = null;
    for (const { track, interrupted } of this._trackListeners) {
      track.removeEventListener('ended', interrupted);
      track.removeEventListener('mute', interrupted);
    }
    this._trackListeners = [];
    if (this.ctx) this.ctx.onstatechange = null;
    if (this.node) {
      this.node.onaudioprocess = null;
      this.node.onprocessorerror = null;
      if (this.node.port) {
        this.node.port.onmessage = null;
        try { this.node.port.close(); } catch { /* already closed */ }
      }
    }
    try { this.source?.disconnect(); } catch { /* ignore */ }
    try { this.node?.disconnect(); } catch { /* ignore */ }
    try { this.sink?.disconnect(); } catch { /* ignore */ }
    releaseStream(this.stream);
    closeContext(this.ctx);
    if (this._session) { this._session = false; setAudioSession('playback'); }
    if (this._moduleUrl) URL.revokeObjectURL(this._moduleUrl);
    this._moduleUrl = null;
    this.node = null; this.source = null; this.sink = null;
    this.stream = null; this.ctx = null;
    this.lastSampleAt = null; this._startedAt = null;
    this.smoother.reset();
  }
}
