import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UI } from '../src/ui/ui.js';
import { defaultState } from '../src/core/storage.js';
import { installDom, installClock, fakeTracker, Element } from './helpers/challengeDom.js';

const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function setup(t, create = () => fakeTracker()) {
  const doc = installDom(t);
  const clock = installClock(t);
  const state = defaultState();
  const trackers = [];
  const blocked = [];
  let saves = 0;
  const ui = new UI({
    state, engine: { playNote() {} }, save() { saves++; }, toast() {},
    toggleBuild() {}, resetCamera() {}, toggleSound() {}, playCreatureDemo() {},
    setUIBlocked(value) { blocked.push(value); },
    createMicTracker(options) {
      const tracker = create(options);
      tracker.options = options;
      trackers.push(tracker);
      return tracker;
    },
  });
  doc.cleanups.push(() => ui.stopMic());
  ui.showMicDialog();
  const body = doc.getElementById('mic-body');
  return { doc, body, clock, ui, state, trackers, blocked, saves: () => saves };
}

test('multiple microphone enables share one acquisition instead of leaking streams', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const f = setup(t, () => {
    const tracker = fakeTracker();
    tracker.start = async () => { await gate; tracker.active = true; return true; };
    return tracker;
  });
  const first = f.ui.enableMic(f.body);
  const second = f.ui.enableMic(f.body);
  assert.equal(f.trackers.length, 1);
  release();
  await Promise.all([first, second]);
  assert.equal(f.ui.micTracker, f.trackers[0]);
  assert.equal(f.ui.micStatus, 'on');
});

test('closing a pending microphone request cannot resurrect capture after permission resolves', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const f = setup(t, () => {
    const tracker = fakeTracker();
    tracker.start = async () => { await gate; tracker.active = true; return true; };
    return tracker;
  });
  const pending = f.ui.enableMic(f.body);
  f.ui.closeMicDialog();
  release();
  assert.equal(await pending, null);
  assert.equal(f.ui.micTracker, null);
  assert.equal(f.trackers[0].active, false);
  assert.equal(f.ui.micStatus, 'off');
  assert.equal(f.doc.getElementById('mic-overlay').classList.contains('hidden'), true);
});

test('stopping and restarting acquires a fresh tracker for the next singing attempt', async (t) => {
  const { ui, trackers } = setup(t);
  const first = await ui.ensureTracker({ forChallenge: true });
  ui.stopMic();
  const second = await ui.ensureTracker({ forChallenge: true });
  assert.equal(trackers.length, 2);
  assert.notEqual(first, second);
  assert.equal(first.active, false);
  assert.equal(second.active, true);
});

test('interrupted microphone state is not reused as if it were working', async (t) => {
  const { ui, trackers } = setup(t);
  const first = await ui.ensureTracker();
  first.active = false;
  first.options.onError(new Error('Capture interrupted'));
  assert.equal(ui.micStatus, 'unavailable');
  assert.equal(ui.micTracker, null);
  const next = await ui.ensureTracker();
  assert.equal(trackers.length, 2);
  assert.notEqual(first, next);
});

test('live microphone readouts replace listeners instead of chaining detached dialogs', async (t) => {
  const { ui } = setup(t);
  const tracker = await ui.ensureTracker();
  const old = new Element();
  const current = new Element();
  ui.attachLiveReadout(old);
  ui.attachLiveReadout(current);
  tracker.onPitch({ nameBoth: 'C4', cents: 0 });
  assert.equal(old.innerHTML, '');
  assert.match(current.innerHTML, /C4/);
});

test('range calibration terminates without pitch callbacks and preserves the saved range', async (t) => {
  const { ui, body, clock, state, saves } = setup(t);
  const original = { ...state.settings.vocalRange };
  const pending = ui.calibrate(body);
  await flush();
  clock.tick(2600);
  await pending;
  assert.deepEqual(state.settings.vocalRange, original);
  assert.equal(state.settings.micCalibrated, false);
  assert.equal(saves(), 0);
  assert.equal(ui._calibrating, false);
  assert.match(body.querySelector('#mic-calibration-feedback').textContent, /No clear note/);
});

async function calibrateWithNotes(f, low, high) {
  const pending = f.ui.calibrate(f.body);
  await flush();
  const tracker = f.trackers[0];
  for (let i = 0; i < 3; i++) tracker.onPitch({ midi: low, nameBoth: String(low) });
  f.clock.tick(2600);
  await flush();
  for (let i = 0; i < 3; i++) tracker.onPitch({ midi: high, nameBoth: String(high) });
  f.clock.tick(2600);
  await pending;
}

test('calibration preserves a small comfortable interval without inventing a wider range', async (t) => {
  const f = setup(t);
  await calibrateWithNotes(f, 64, 66);
  assert.deepEqual(f.state.settings.vocalRange, { low: 64, high: 66 });
  assert.equal(f.state.settings.micCalibrated, true);
  assert.equal(f.saves(), 1);
});

test('calibration accepts the same comfortable note for both endpoints', async (t) => {
  const f = setup(t);
  await calibrateWithNotes(f, 65, 65);
  assert.deepEqual(f.state.settings.vocalRange, { low: 65, high: 65 });
});

test('unsupported calibration endpoints do not create an inverted or artificial range', async (t) => {
  const f = setup(t);
  const original = { ...f.state.settings.vocalRange };
  await calibrateWithNotes(f, 40, 42);
  assert.deepEqual(f.state.settings.vocalRange, original);
  assert.equal(f.state.settings.micCalibrated, false);
  assert.equal(f.saves(), 0);
  assert.match(f.body.querySelector('#mic-calibration-feedback').textContent, /outside/);
});

test('closing calibration cancels its capture timer and cannot later change the range', async (t) => {
  const f = setup(t);
  const original = { ...f.state.settings.vocalRange };
  const pending = f.ui.calibrate(f.body);
  await flush();
  f.ui.closeMicDialog();
  f.clock.tick(10000);
  await pending;
  assert.deepEqual(f.state.settings.vocalRange, original);
  assert.equal(f.saves(), 0);
  assert.equal(f.trackers[0].active, false);
});

test('closing one UI panel does not release the world while another panel remains open', (t) => {
  const { ui, doc, blocked } = setup(t);
  ui.showCollection();
  ui.closeMicDialog();
  assert.equal(blocked.at(-1), true);
  doc.getElementById('col-close').click();
  assert.equal(blocked.at(-1), false);
});

test('going back to the starter notes is one tap, keeps nothing running and changes no other setting', async (t) => {
  const f = setup(t);
  f.state.settings.vocalRange = { low: 48, high: 60 };
  f.state.settings.micCalibrated = true;
  f.ui.renderMicDialog(f.body);
  assert.match(f.body.innerHTML, /your own range/);
  f.body.querySelector('#mic-starter').onclick();
  assert.equal(f.state.settings.micCalibrated, false);
  assert.match(f.body.innerHTML, /any octave you like/);
  assert.equal(f.trackers.length, 0);
});

test('first practice is a small provisional window without an active calibration', () => {
  const settings = defaultState().settings;
  assert.deepEqual(settings.vocalRange, { low: 60, high: 72 });
  assert.equal(settings.micCalibrated, false);
});
