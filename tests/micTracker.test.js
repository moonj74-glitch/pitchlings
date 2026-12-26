import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { MicPitchTracker, PITCH_WINDOW_SIZE, PITCH_WORKLET_SOURCE, detectPitchYin } from '../src/audio/pitchDetect.js';
import { midiToFreq } from '../src/core/notes.js';

function signal(freq, size, sampleRate, start = 0) {
  return Float32Array.from({ length: size }, (_, i) => 0.6 * Math.sin(2 * Math.PI * freq * (start + i) / sampleRate));
}

function workletHarness() {
  const frames = [];
  let Processor;
  vm.runInNewContext(PITCH_WORKLET_SOURCE, {
    Float32Array,
    AudioWorkletProcessor: class {
      constructor() {
        this.port = { postMessage: (samples) => frames.push(new Float32Array(samples)) };
      }
    },
    registerProcessor: (name, ctor) => {
      assert.equal(name, 'pitchlings-p');
      Processor = ctor;
    },
  });
  return { processor: new Processor(), frames };
}

test('actual worklet accumulates 128-sample render quanta into reliable pitch windows', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const midi of [45, 48, 57, 60, 64, 69, 76, 81]) {
      const { processor, frames } = workletHarness();
      const freq = midiToFreq(midi);
      for (let start = 0; start < PITCH_WINDOW_SIZE * 2; start += 128) {
        assert.equal(processor.process([[signal(freq, 128, sampleRate, start)]]), true);
        if (start < PITCH_WINDOW_SIZE - 128) assert.equal(frames.length, 0);
      }
      assert.equal(frames.length, 2);
      for (const frame of frames) {
        assert.equal(frame.length, PITCH_WINDOW_SIZE);
        const result = detectPitchYin(frame, sampleRate);
        assert.equal(result.voiced, true, `${sampleRate}Hz MIDI ${midi}`);
        assert.ok(Math.abs(1200 * Math.log2(result.freq / freq)) < 10, `${sampleRate}Hz MIDI ${midi}: ${result.freq}`);
      }
    }
  }
});

test('worklet preserves sample continuity with nonuniform render quantum sizes', () => {
  const { processor, frames } = workletHarness();
  const original = signal(440, PITCH_WINDOW_SIZE * 3, 48000);
  const sizes = [64, 128, 173, 512, 256];
  let start = 0;
  let step = 0;
  while (start < original.length) {
    const count = Math.min(sizes[step++ % sizes.length], original.length - start);
    processor.process([[original.subarray(start, start + count)]]);
    start += count;
  }
  assert.equal(frames.length, 3);
  frames.forEach((frame, i) => assert.deepEqual(frame, original.slice(i * PITCH_WINDOW_SIZE, (i + 1) * PITCH_WINDOW_SIZE)));
  assert.equal(processor.process([]), true);
  assert.equal(frames.length, 3);
});

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function browserMocks(t, options = {}) {
  const contexts = [];
  const streams = [];
  const workletNodes = [];
  const urls = { created: [], revoked: [] };
  const watchdogs = [];
  let requests = 0;

  class Track extends EventTarget {
    constructor() { super(); this.readyState = 'live'; this.enabled = true; this.muted = false; this.stops = 0; }
    stop() { this.readyState = 'ended'; this.stops++; }
  }
  const makeStream = () => {
    const track = new Track();
    const stream = { track, getTracks: () => [track], getAudioTracks: () => [track] };
    streams.push(stream);
    return stream;
  };
  class Node {
    constructor() { this.disconnects = 0; this.connections = []; }
    connect(target) { this.connections.push(target); return target; }
    disconnect() { this.disconnects++; }
  }
  class Context {
    constructor() {
      this.state = options.contextState ?? 'running';
      this.sampleRate = options.sampleRate ?? 48000;
      this.destination = {};
      this.closeCalls = 0;
      this.sources = [];
      this.sinks = [];
      this.scriptNodes = [];
      if (options.worklet !== false) this.audioWorklet = { addModule: (...args) => options.addModule?.(...args) ?? Promise.resolve() };
      contexts.push(this);
    }
    resume() {
      if (options.resumeError) return Promise.reject(options.resumeError);
      this.state = 'running';
      return Promise.resolve();
    }
    close() { this.closeCalls++; this.state = 'closed'; this.onstatechange?.(); return Promise.resolve(); }
    createMediaStreamSource() { const node = new Node(); this.sources.push(node); return node; }
    createGain() { const node = new Node(); node.gain = { value: 1 }; this.sinks.push(node); return node; }
    createScriptProcessor(size) {
      const node = new Node();
      node.bufferSize = size;
      this.scriptNodes.push(node);
      return node;
    }
  }
  class WorkletNode extends Node {
    constructor() {
      super();
      this.port = { onmessage: null, closed: false, close() { this.closed = true; } };
      workletNodes.push(this);
    }
  }

  const install = (name, value) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
  };
  install('navigator', { mediaDevices: { getUserMedia: (...args) => {
    requests++;
    return options.getUserMedia ? options.getUserMedia(...args) : Promise.resolve(makeStream());
  } } });
  install('AudioContext', Context);
  install('AudioWorkletNode', WorkletNode);
  t.mock.method(URL, 'createObjectURL', () => {
    const url = `blob:mic-test-${urls.created.length}`;
    urls.created.push(url);
    return url;
  });
  t.mock.method(URL, 'revokeObjectURL', (url) => urls.revoked.push(url));
  t.mock.method(globalThis, 'setInterval', (callback) => {
    const timer = { callback, cleared: false, unref() {} };
    watchdogs.push(timer);
    return timer;
  });
  t.mock.method(globalThis, 'clearInterval', (timer) => { if (timer) timer.cleared = true; });
  return { contexts, streams, workletNodes, urls, watchdogs, makeStream, get requests() { return requests; } };
}

test('tracker starts, processes audio, releases every resource, and starts a fresh second session', async (t) => {
  const mocks = browserMocks(t);
  const pitches = [];
  const errors = [];
  const tracker = new MicPitchTracker({ onPitch: (pitch) => pitches.push(pitch), onError: (error) => errors.push(error) });
  t.after(() => tracker.stop());

  assert.equal(await tracker.start(), true);
  assert.equal(tracker.isActive(), true);
  assert.equal(tracker.isHealthy(), true);
  assert.equal(tracker.getStatus().hasSamples, false);
  const firstNode = tracker.node;
  const oldMessage = firstNode.port.onmessage;
  firstNode.port.onmessage({ data: signal(440, PITCH_WINDOW_SIZE, 48000) });
  assert.equal(pitches.at(-1).midi, 69);
  assert.equal(tracker.getStatus().hasSamples, true);
  firstNode.port.onmessage({ data: new Float32Array(PITCH_WINDOW_SIZE) });
  assert.equal(pitches.at(-1), null);

  tracker.stop();
  tracker.stop();
  assert.equal(tracker.isActive(), false);
  assert.equal(mocks.streams[0].track.stops, 1);
  assert.equal(mocks.contexts[0].closeCalls, 1);
  assert.equal(mocks.contexts[0].sources[0].disconnects, 1);
  assert.equal(mocks.contexts[0].sinks[0].disconnects, 1);
  assert.equal(firstNode.disconnects, 1);
  assert.equal(firstNode.port.closed, true);
  assert.equal(firstNode.port.onmessage, null);
  assert.equal(mocks.watchdogs[0].cleared, true);
  assert.deepEqual(mocks.urls.revoked, mocks.urls.created);

  assert.equal(await tracker.start(), true);
  assert.equal(mocks.requests, 2);
  assert.equal(mocks.contexts.length, 2);
  const count = pitches.length;
  oldMessage({ data: signal(440, PITCH_WINDOW_SIZE, 48000) });
  assert.equal(pitches.length, count, 'late messages from the old capture are ignored');
  tracker.node.port.onmessage({ data: signal(261.6256, PITCH_WINDOW_SIZE, 48000) });
  assert.equal(pitches.at(-1).midi, 60);
  assert.equal(errors.length, 0);
});

test('concurrent start calls share one microphone permission request', async (t) => {
  const permission = deferred();
  const mocks = browserMocks(t, { getUserMedia: () => permission.promise });
  const tracker = new MicPitchTracker();
  t.after(() => tracker.stop());
  const first = tracker.start();
  const second = tracker.start();
  assert.equal(mocks.requests, 1);
  permission.resolve(mocks.makeStream());
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.equal(mocks.contexts.length, 1);
});

test('stop while permission is pending cancels stale completion and releases the late stream', async (t) => {
  const permissions = [deferred(), deferred()];
  let request = 0;
  const mocks = browserMocks(t, { getUserMedia: () => permissions[request++].promise });
  const errors = [];
  const tracker = new MicPitchTracker({ onError: (error) => errors.push(error) });
  t.after(() => tracker.stop());
  const oldStart = tracker.start();
  tracker.stop();
  const newStart = tracker.start();
  const currentStream = mocks.makeStream();
  permissions[1].resolve(currentStream);
  assert.equal(await newStart, true);
  const lateStream = mocks.makeStream();
  permissions[0].resolve(lateStream);
  assert.equal(await oldStart, false);
  assert.equal(lateStream.track.stops, 1);
  assert.equal(currentStream.track.stops, 0);
  assert.equal(tracker.stream, currentStream);
  assert.equal(tracker.isHealthy(), true);
  assert.equal(errors.length, 0, 'intentional cancellation is not a microphone error');
});

test('stop during worklet loading cannot resurrect capture', async (t) => {
  const moduleLoad = deferred();
  const moduleEntered = deferred();
  const mocks = browserMocks(t, { addModule: () => { moduleEntered.resolve(); return moduleLoad.promise; } });
  const tracker = new MicPitchTracker();
  t.after(() => tracker.stop());
  const starting = tracker.start();
  await moduleEntered.promise;
  tracker.stop();
  moduleLoad.resolve();
  assert.equal(await starting, false);
  assert.equal(tracker.isActive(), false);
  assert.equal(mocks.streams[0].track.stops, 1);
  assert.equal(mocks.contexts[0].closeCalls, 1);
  assert.equal(mocks.workletNodes.length, 0);
  assert.ok(mocks.urls.revoked.includes(mocks.urls.created[0]));
});

test('permission denial releases AudioContext and allows a later retry', async (t) => {
  const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
  let first = true;
  const mocks = browserMocks(t, { getUserMedia: () => {
    if (first) { first = false; return Promise.reject(denied); }
    return Promise.resolve(mocks.makeStream());
  } });
  const errors = [];
  const tracker = new MicPitchTracker({ onError: (error) => errors.push(error) });
  t.after(() => tracker.stop());
  assert.equal(await tracker.start(), false);
  assert.equal(mocks.contexts[0].state, 'closed');
  assert.equal(tracker.running, false);
  assert.equal(errors[0], denied);
  assert.equal(await tracker.start(), true);
  assert.equal(tracker.lastError, null);
});

test('worklet failure uses full-window ScriptProcessor fallback', async (t) => {
  const mocks = browserMocks(t, { addModule: () => Promise.reject(new Error('Worklet unavailable')) });
  const pitches = [];
  const tracker = new MicPitchTracker({ onPitch: (pitch) => pitches.push(pitch) });
  t.after(() => tracker.stop());
  assert.equal(await tracker.start(), true);
  assert.equal(tracker.node.bufferSize, PITCH_WINDOW_SIZE);
  tracker.node.onaudioprocess({ inputBuffer: { getChannelData: () => signal(220, PITCH_WINDOW_SIZE, 48000) } });
  assert.equal(pitches.at(-1).midi, 57);
  assert.deepEqual(mocks.urls.revoked, mocks.urls.created);
  tracker.stop();
  assert.equal(mocks.contexts[0].scriptNodes[0].onaudioprocess, null);
});

test('ended, muted, suspended, and processor-error captures report interruption and release resources', async (t) => {
  const mocks = browserMocks(t);
  const errors = [];
  const tracker = new MicPitchTracker({ onError: (error) => errors.push(error) });
  t.after(() => tracker.stop());
  const interrupts = [
    () => { tracker.stream.track.readyState = 'ended'; tracker.stream.track.dispatchEvent(new Event('ended')); },
    () => { tracker.stream.track.muted = true; tracker.stream.track.dispatchEvent(new Event('mute')); },
    () => { tracker.ctx.state = 'suspended'; tracker.ctx.onstatechange(); },
    () => tracker.node.onprocessorerror(),
  ];
  for (const [i, interrupt] of interrupts.entries()) {
    assert.equal(await tracker.start(), true);
    interrupt();
    assert.equal(tracker.isActive(), false);
    assert.equal(errors.length, i + 1);
    assert.equal(mocks.streams[i].track.stops, 1);
    assert.equal(mocks.contexts[i].state, 'closed');
  }
  assert.equal(await tracker.start(), true, 'each interruption remains recoverable by another tap');
});

test('sample watchdog distinguishes live silence from a stalled audio callback', async (t) => {
  const mocks = browserMocks(t);
  const errors = [];
  const tracker = new MicPitchTracker({ onError: (error) => errors.push(error) });
  t.after(() => tracker.stop());
  assert.equal(await tracker.start(), true);
  tracker.node.port.onmessage({ data: new Float32Array(PITCH_WINDOW_SIZE) });
  mocks.watchdogs[0].callback();
  assert.equal(tracker.isHealthy(), true, 'silent samples are still valid capture');
  tracker.lastSampleAt = performance.now() - 3000;
  assert.equal(tracker.isHealthy(), false);
  mocks.watchdogs[0].callback();
  assert.equal(tracker.running, false);
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /No microphone audio/);
});

test('AudioContext resume failure is not reported as a working microphone', async (t) => {
  const failure = new Error('AudioContext could not resume');
  const mocks = browserMocks(t, { contextState: 'suspended', resumeError: failure });
  const errors = [];
  const tracker = new MicPitchTracker({ onError: (error) => errors.push(error) });
  t.after(() => tracker.stop());
  assert.equal(await tracker.start(), false);
  assert.equal(tracker.isHealthy(), false);
  assert.equal(errors[0], failure);
  assert.equal(mocks.streams[0].track.stops, 1);
  assert.equal(mocks.contexts[0].state, 'closed');
});

test('a low voice is heard whatever rate the sound card is set to (code check, December 26, 2026)', async (t) => {
  for (const sampleRate of [44100, 48000, 96000, 192000]) {
    const mocks = browserMocks(t, { worklet: false, sampleRate });
    const pitches = [];
    const tracker = new MicPitchTracker({ onPitch: (p) => pitches.push(p) });
    assert.equal(await tracker.start(), true);
    const node = mocks.contexts.at(-1).scriptNodes[0];
    for (const [freq, midi] of [[110, 45], [130.81, 48], [440, 69]]) {
      node.onaudioprocess({ inputBuffer: { getChannelData: () => signal(freq, node.bufferSize, sampleRate) } });
      tracker.smoother.reset();
      assert.equal(pitches.at(-1)?.midi, midi, `${freq} Hz at ${sampleRate}`);
    }
    tracker.stop();
  }
});
