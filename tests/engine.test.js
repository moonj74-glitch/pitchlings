import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../src/audio/engine.js';

function mockContext() {
  const param = () => ({ value: 0, cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(),
    connect(to) { return to; },
    disconnected: 0, disconnect() { this.disconnected++; },
  });
  const sources = [];
  const source = () => {
    const s = { ...node(), stops: [], start(at) { this.startAt = at; }, stop(at) { this.stops.push(at); } };
    sources.push(s);
    return s;
  };
  return {
    sources, state: 'running', currentTime: 10, sampleRate: 48000,
    destination: node(), createGain: node, createBiquadFilter: node,
    createOscillator: source, createBufferSource: source,
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; },
    async resume() { this.state = 'running'; },
  };
}

test('closing a challenge cancels all synths, LFOs, noise and scheduled rhythm ticks', () => {
  const engine = new AudioEngine();
  engine.ctx = mockContext();
  engine.master = engine.ctx.createGain();
  for (const instrument of ['piano', 'flute', 'bell', 'pluck', 'voice', 'click']) {
    engine.playNote(69, { instrument, when: 5 });
  }
  engine.playRhythm([1, 0.5, 0.5, 2], { when: 8 });
  const outputs = [...engine.voices.keys()];
  assert.ok(outputs.length >= 10);
  engine.stopAll();
  assert.equal(engine.voices.size, 0);
  assert.ok(engine.ctx.sources.every(s => s.stops.at(-1) === 0 && s.disconnected > 0));
  assert.ok(outputs.every(o => o.disconnected > 0));
  assert.doesNotThrow(() => engine.stopAll());
});

test('a finished note releases its output after the final partial ends', () => {
  const engine = new AudioEngine();
  engine.ctx = mockContext();
  engine.master = engine.ctx.createGain();
  engine.playNote(60, { instrument: 'piano' });
  assert.equal(engine.voices.size, 1);
  const sources = engine.ctx.sources;
  sources[0].onended();
  assert.equal(engine.voices.size, 1);
  for (const s of sources.slice(1)) s.onended();
  assert.equal(engine.voices.size, 0);
});

test('start resumes an interrupted audio context, not only a suspended one', async () => {
  const engine = new AudioEngine();
  engine.ctx = mockContext();
  engine.ctx.state = 'interrupted';
  assert.equal(await engine.start(), true);
  assert.equal(engine.ctx.state, 'running');
});

test('a failed audio resume is reported instead of silently pretending playback works', async () => {
  const engine = new AudioEngine();
  engine.ctx = mockContext();
  engine.ctx.state = 'suspended';
  engine.ctx.resume = async () => { throw new Error('blocked'); };
  assert.equal(await engine.start(), false);
});

test('a pending audio resume times out so the Play button can offer a fresh gesture', async (t) => {
  const engine = new AudioEngine();
  engine.ctx = mockContext();
  engine.ctx.state = 'suspended';
  engine.ctx.resume = () => new Promise(() => {});
  let deadline;
  t.mock.method(globalThis, 'setTimeout', (fn) => { deadline = fn; return 1; });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  const pending = engine.start();
  assert.equal(typeof deadline, 'function');
  deadline();
  assert.equal(await pending, false);
  engine.ctx.resume = async () => { engine.ctx.state = 'running'; };
  assert.equal(await engine.start(), true, 'next tap can recover the same context');
});
