import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPitchYin, PitchSmoother } from '../src/audio/pitchDetect.js';
import { midiToFreq, freqToMidi } from '../src/core/notes.js';

const SR = 44100;

function synth(freq, seconds, { type = 'sine', noise = 0, sr = SR } = {}) {
  const n = Math.floor(seconds * sr);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v;
    switch (type) {
      case 'sine': v = Math.sin(2 * Math.PI * freq * t); break;
      case 'saw': {
        const ph = (freq * t) % 1;
        v = 2 * ph - 1;
        break;
      }
      case 'voice': { // saw + a few harmonics, like a sung vowel
        let s = 0;
        for (let h = 1; h <= 6; h++) s += Math.sin(2 * Math.PI * freq * h * t) / h;
        v = s * 0.7;
        break;
      }
      default: v = Math.sin(2 * Math.PI * freq * t);
    }
    if (noise > 0) v += (Math.random() * 2 - 1) * noise;
    buf[i] = v * 0.6;
  }
  return buf;
}

test('detects pure sine notes across the singing range within 10 cents', () => {
  for (const midi of [57, 60, 64, 69, 72, 76, 81, 84]) { // A3..C6
    const f = midiToFreq(midi);
    const buf = synth(f, 0.12);
    const r = detectPitchYin(buf, SR);
    assert.ok(r.voiced, `midi ${midi} should be voiced`);
    const cents = Math.abs(1200 * Math.log2(r.freq / f));
    assert.ok(cents < 10, `midi ${midi}: detected ${r.freq.toFixed(1)} vs ${f.toFixed(1)} (${cents.toFixed(1)} cents)`);
  }
});

test('detects low notes near 100 Hz', () => {
  for (const f of [98, 110, 130.8]) {
    const r = detectPitchYin(synth(f, 0.15), SR);
    assert.ok(r.voiced);
    const cents = Math.abs(1200 * Math.log2(r.freq / f));
    assert.ok(cents < 15, `f=${f}: ${r.freq.toFixed(1)} (${cents.toFixed(1)}¢)`);
  }
});

test('detects harmonic-rich (voice-like) notes without octave error', () => {
  for (const midi of [55, 60, 65, 69, 74, 79]) {
    const f = midiToFreq(midi);
    const r = detectPitchYin(synth(f, 0.12, { type: 'voice' }), SR);
    assert.ok(r.voiced, `midi ${midi} voiced`);
    const ratio = r.freq / f;
    // Must be within an octave-ish and within 30 cents of the true fundamental
    const cents = Math.abs(1200 * Math.log2(ratio));
    assert.ok(cents < 30, `midi ${midi}: ratio ${ratio.toFixed(3)} (${cents.toFixed(1)}¢)`);
    assert.ok(ratio > 0.94 && ratio < 1.06, `midi ${midi}: octave error, ratio ${ratio}`);
  }
});

test('silence and pure noise are rejected (no false pitch)', () => {
  const silence = new Float32Array(2048);
  assert.equal(detectPitchYin(silence, SR).voiced, false);
  const noise = new Float32Array(2048);
  for (let i = 0; i < noise.length; i++) noise[i] = (Math.random() * 2 - 1) * 0.5;
  const r = detectPitchYin(noise, SR);
  assert.equal(r.voiced, false, `noise should be unvoiced (clarity ${r.clarity})`);
});

test('moderate background noise still detects the sung note', () => {
  const f = midiToFreq(69);
  const buf = synth(f, 0.12, { type: 'voice', noise: 0.08 }); // ~ SNR 15 dB
  const r = detectPitchYin(buf, SR);
  assert.ok(r.voiced, 'should still be voiced with mild noise');
  const cents = Math.abs(1200 * Math.log2(r.freq / f));
  assert.ok(cents < 30, `cents ${cents}`);
});

test('smoother rejects single-frame glitches and stabilizes', () => {
  const sm = new PitchSmoother({ window: 4 });
  const f = midiToFreq(64);
  let last = null;
  for (let i = 0; i < 10; i++) {
    last = sm.push(detectPitchYin(synth(f, 0.05), SR), SR);
  }
  assert.ok(last && last.midi === 64, `expected E4, got ${last && last.name}`);
  // A sudden garbage frame should not instantly change the reported pitch
  const before = last.rawFreq;
  const glitch = sm.push({ voiced: true, freq: before * 2, clarity: 0.05 }, SR);
  assert.ok(Math.abs(glitch.rawFreq - before) / before < 0.2, 'glitch should be damped');
});

test('freq->midi mapping used by tracker matches note names', () => {
  const r = detectPitchYin(synth(midiToFreq(73), 0.1), SR); // C#5
  const sm = new PitchSmoother();
  const out = sm.push(r, SR);
  assert.equal(out.midi, 73);
  assert.equal(out.name, 'C♯5');
});

test('smoother never returns stale pitch evidence for an unvoiced frame', () => {
  const sm = new PitchSmoother();
  for (let i = 0; i < 4; i++) sm.push({ voiced: true, freq: 440, clarity: 0.01 }, SR);
  assert.equal(sm.current.midi, 69);
  assert.equal(sm.push({ voiced: false, freq: 0, clarity: 1 }, SR), null);
  assert.equal(sm.current, null);
  assert.equal(sm.history.length, 0);
});
