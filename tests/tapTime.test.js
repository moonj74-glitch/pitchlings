// A tap counts from when the finger landed, not from when a busy page got round to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tapTime, MAX_TAP_DELAY_MS } from '../src/core/tapTime.js';
import { tapPad } from '../src/park/games/kit.js';
import polyrhythm from '../src/park/games/polyrhythm.js';
import { scoreContinuation, calibrateLatency } from '../src/park/games/logic.js';
import { installDom, installClock } from './helpers/challengeDom.js';

const at = (timeStamp, now = 5000, wall = 1766300000000) => tapTime({ timeStamp }, now, wall);

test('a delayed event keeps its own time', () => {
  assert.equal(at(4820), 4820);
  assert.equal(at(5000), 5000);
  assert.equal(at(4820.125), 4820.125);
});

test('a stamp that counts from 1970 is moved to the page clock', () => {
  assert.equal(at(1766300000000 - 180), 4820);
  assert.equal(at(1766300000000), 5000);
  assert.equal(at(1766300000000 - 60000), 5000); // too old to believe
  assert.equal(at(1766300000000 + 60000), 5000); // from the future
});

test('a stamp that cannot be right falls back to the old way', () => {
  for (const bad of [undefined, null, 0, -5, NaN, Infinity, '4900', 5000 - MAX_TAP_DELAY_MS - 1, 5050, 9000]) assert.equal(at(bad), 5000, String(bad));
  assert.equal(tapTime(undefined, 5000, 0), 5000);
  assert.equal(at(5000 - MAX_TAP_DELAY_MS), 5000 - MAX_TAP_DELAY_MS);
  assert.equal(at(5001.5), 5000); // the two clocks are rounded separately: never later than now
});

function pad(t, options = {}) {
  installDom(t);
  const clock = installClock(t);
  clock.tick(10000);
  const seen = { down: [], up: [] };
  const p = tapPad('tap', { onDown: (x) => seen.down.push(x), onUp: (x) => seen.up.push(x), ...options });
  return { p, clock, seen };
}

test('the pad reports each tap once, at its own time, less the saved allowance', (t) => {
  const { p, clock, seen } = pad(t, { latencyMs: 40 });
  p.dispatch('pointerdown', { pointerId: 1, timeStamp: clock.now() - 150 });
  p.dispatch('pointerdown', { pointerId: 2, timeStamp: clock.now() - 100 }); // a second finger while the first is down
  p.dispatch('keydown', { key: ' ', timeStamp: clock.now() - 90 });
  p.dispatch('pointerup', { timeStamp: clock.now() - 50 });
  assert.deepEqual(seen, { down: [10000 - 190], up: [10000 - 90] });
});

test('Space and Enter count once however long they are held', (t) => {
  const { p, clock, seen } = pad(t);
  p.dispatch('keydown', { key: 'Enter', timeStamp: clock.now() - 120 });
  for (let i = 0; i < 5; i++) p.dispatch('keydown', { key: 'Enter', repeat: true, timeStamp: clock.now() });
  p.dispatch('keyup', { key: 'Enter', timeStamp: clock.now() });
  p.dispatch('keydown', { key: 'a', timeStamp: clock.now() });
  assert.deepEqual(seen, { down: [9880], up: [10000] });
});

test('times never run backwards when one event has no usable stamp', (t) => {
  const { p, clock, seen } = pad(t);
  p.dispatch('pointerdown', {}); // counted at 10000
  p.dispatch('pointerup', { timeStamp: 9950 });
  clock.tick(20);
  p.dispatch('pointerdown', { timeStamp: 9990 });
  assert.deepEqual(seen, { down: [10000, 10000], up: [10000] });
});

test('rapid separate taps all count', (t) => {
  const { p, clock, seen } = pad(t);
  const landed = Array.from({ length: 8 }, (_, i) => 10000 + i * 90);
  clock.tick(700); // the page was busy: they all arrive together
  for (const x of landed) { p.dispatch('pointerdown', { timeStamp: x }); p.dispatch('pointerup', { timeStamp: x + 30 }); }
  assert.deepEqual(seen.down, landed);
});

test('grading is as strict as before: only the measured time changes', () => {
  const beat = 60000 / 100;
  const even = Array.from({ length: 8 }, (_, i) => 1000 + i * beat);
  const late = [0, 0, 178, 0, 0, 178, 0, 0];
  const handler = even.map((x, i) => x + late[i]);
  assert.equal(scoreContinuation(even.map((x, i) => at(x, handler[i])), 100).ok, true);
  assert.equal(scoreContinuation(handler, 100).ok, false); // what a good player was told before
  const uneven = even.map((x, i) => x + (i % 2 ? 110 : 0));
  assert.equal(scoreContinuation(uneven.map((x) => at(x, x + 5)), 100).ok, false); // a real wobble is still a wobble
  const slow = even.map((x, i) => x + i * 60);
  assert.equal(scoreContinuation(slow.map((x) => at(x, x + 5)), 100).ok, false);
});

test('the timing check measures the player, not the pauses of the page', () => {
  const heard = Array.from({ length: 8 }, (_, i) => 1000 + i * 600);
  const late = [0, 150, 0, 160, 140, 0, 170, 0];
  const res = calibrateLatency(heard, heard.map((h, i) => at(h + 200, h + 200 + late[i])), 600);
  assert.equal(res.ok, true);
  assert.equal(res.latencyMs, 200);
  assert.equal(res.spread, 0);
});

// Two-Hand Drums, played with F and J while the page keeps stalling.
async function drums(t, { stamped = true, shift = 0, extra = null } = {}) {
  const doc = installDom(t);
  const clock = installClock(t);
  const cleanups = [];
  const out = { probe: null, result: null, feedback: [] };
  const engine = { now: () => clock.now() / 1000, perfTimeFor: (x) => x * 1000, stopAll() {},
    playNote: (n, o) => clock.now() / 1000 + (o?.when ?? 0), playTick: (o) => clock.now() / 1000 + (o?.when ?? 0) };
  const stage = doc.createElement('div');
  doc.appendChild(stage);
  polyrhythm.round(stage, { engine, level: 1, practice: false, settings: { inputLatencyMs: 0 }, audio: async () => true,
    scope: { active: true, later: (fn, ms) => setTimeout(fn, ms), onCleanup: (fn) => cleanups.push(fn) },
    probe: (d) => { out.probe = d; }, feedback: (x) => out.feedback.push(x), done: (x) => { out.result = x; } });
  for (const p of stage.querySelectorAll('.tap-pad')) p.focus = () => {};
  await stage.querySelector('.play-btn').onclick();
  const late = [0, 180, 0, 150, 170, 0, 190, 0, 160, 0];
  const hits = [...out.probe.left.map((x) => ['f', x]), ...out.probe.right.map((x) => ['J', x])].sort((a, b) => a[1] - b[1])
    .map(([key, x], i) => ({ key, landed: x + shift, seen: x + shift + late[i] })).sort((a, b) => a.seen - b.seen);
  for (const h of hits) {
    clock.tick(Math.max(0, h.seen - clock.now()));
    doc.dispatch('keydown', { key: h.key, ...(stamped ? { timeStamp: h.landed } : {}) });
    if (extra) doc.dispatch('keydown', { key: h.key, ...extra, timeStamp: clock.now() });
  }
  clock.tick(5000);
  cleanups.forEach((fn) => fn());
  return out;
}

test('both drum keys are scored by when they were pressed', async (t) => {
  assert.equal((await drums(t)).result.ok, true);
});

test('held drum keys do not add hits', async (t) => {
  const { result } = await drums(t, { extra: { repeat: true } });
  assert.equal(result.ok, true);
  assert.match(result.detail, /Low drum: 4\/4 · high drum: 6\/6/);
});

test('without a stamp the same playing is scored as before', async (t) => {
  assert.equal((await drums(t, { stamped: false })).result.ok, false);
});

test('drum keys pressed too early or too late still miss', async (t) => {
  assert.equal((await drums(t, { shift: 260 })).result.ok, false);
  assert.equal((await drums(t, { shift: -200 })).result.ok, false);
});
