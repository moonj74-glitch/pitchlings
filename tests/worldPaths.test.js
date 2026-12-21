// The walkable world's path rules: every activity has a station, walking is
// constrained to the paths, junctions ask instead of guessing, stations stop
// the avatar, and saved positions restore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/world/paths.js';
import { ACTIVITIES } from '../src/park/catalog.js';

const walk = (pos, dir, metres, dt = 0.05) => {
  let p = pos; let last = null;
  for (let i = 0; i < metres / (W.WALK_SPEED * dt); i++) { last = W.step(p, dir, W.WALK_SPEED * dt); p = last.pos; if (last.moved === 0 || last.reason !== 'moving') break; }
  return { pos: p, last };
};
const UP = { x: 0, z: -1 }; const DOWN = { x: 0, z: 1 }; const LEFT = { x: -1, z: 0 }; const RIGHT = { x: 1, z: 0 };

test('the world is valid: every activity has a station; every node is reachable; junctions have at most 4 exits', () => {
  assert.deepEqual(W.validateWorld(), []);
  assert.equal(W.stationNodes().length, ACTIVITIES.length);
  for (const n of W.NODES.filter((x) => x.kind === 'junction')) assert.ok(W.degree(n.id) >= 3 && W.degree(n.id) <= 4, n.id);
});

test('walking left from the plaza follows the path and stops at the West Fork, where two ways match', () => {
  const { pos, last } = walk(W.atNode('plaza'), LEFT, 30);
  assert.equal(W.nodeAt(pos), 'west-fork');
  assert.equal(last.reason, 'ambiguous');
  assert.deepEqual([...last.options].sort(), ['grove', 'st-crystal-stairs']);
});

test('choosing up at the West Fork leads through Pitch Grove (clearly north) and stops at Note Names, a station', () => {
  let r = walk(W.atNode('west-fork'), UP, 30);
  assert.equal(W.nodeAt(r.pos), 'st-note-names');
  assert.equal(r.last.reason, 'station');
  r = walk(W.atNode('grove'), LEFT, 30);
  assert.equal(W.nodeAt(r.pos), 'st-chorus', 'left at the grove takes the west branch');
  r = walk(r.pos, UP, 3);
  assert.equal(r.last.moved, 0, 'up from the west-branch station has no path');
});

test('sideways input does not move the avatar off a path', () => {
  const mid = { a: 'plaza', b: 'north-gate', t: 0.5 };
  const r = W.step(mid, LEFT, 2);
  assert.equal(r.moved, 0);
  assert.deepEqual(W.pointOf(r.pos), W.pointOf(mid));
});

test('the gate is a bend: walking up from the plaza continues to the Highlands junction and asks there', () => {
  const { pos, last } = walk(W.atNode('plaza'), UP, 40);
  assert.equal(W.nodeAt(pos), 'highlands');
  assert.equal(last.reason, 'ambiguous');
});

test('walking back down reverses along the same path; the garden is a dead end', () => {
  let r = walk(W.atNode('plaza'), DOWN, 40);
  assert.equal(W.nodeAt(r.pos), 'st-bandstand', 'the bandstand is a stop on the way to the garden');
  r = walk(r.pos, DOWN, 40);
  assert.equal(W.nodeAt(r.pos), 'garden');
  r = walk(r.pos, DOWN, 5);
  assert.equal(r.last.moved, 0, 'no path beyond the garden');
  r = walk(r.pos, UP, 3);
  assert.ok(r.pos.t > 0 || W.nodeAt(r.pos) === 'plaza');
});

test('positions are always on a path segment; movement is frame-rate independent', () => {
  const a = walk(W.atNode('east-fork'), RIGHT, 6, 0.016).pos;
  const b = walk(W.atNode('east-fork'), RIGHT, 6, 0.1).pos;
  const pa = W.pointOf(a), pb = W.pointOf(b);
  assert.ok(Math.hypot(pa.x - pb.x, pa.z - pb.z) < 0.6);
});

test('routes for assisted walking follow the paths', () => {
  const r = W.route('plaza', 'st-tuning-garden');
  assert.deepEqual(r.nodes, ['plaza', 'west-fork', 'grove', 'st-note-names', 'st-starfall', 'st-tuning-garden']);
  for (const s of W.stationNodes()) assert.ok(W.route('plaza', s.id).length < 50, `${s.id} is a short walk`);
});

test('exit labels name where a direction leads', () => {
  assert.equal(W.exitLabel('plaza', 'west-fork'), 'West Fork');
  assert.equal(W.exitLabel('west-fork', 'grove'), 'Pitch Grove');
  assert.equal(W.exitLabel('west-fork', 'st-crystal-stairs'), 'Scale Caverns');
  assert.equal(W.exitLabel('plaza', 'north-gate'), 'Harmony Highlands');
  assert.equal(W.exitLabel('grove', 'st-note-names'), 'Note Names');
});

test('saved positions restore; older saves start at their zone', () => {
  assert.equal(W.startNode('st-pickup', 'settlement'), 'st-pickup');
  assert.equal(W.startNode('nonsense', 'pitch-grove'), 'grove');
  assert.equal(W.startNode(undefined, 'settlement'), 'plaza');
  assert.equal(W.startNode(null, 'scale-caverns'), 'west-fork');
});

test('every stride length stops at a station, including one that lands exactly on it', () => {
  for (const [from, to, dir, distance] of [['garden', 'st-bandstand', { x: 0, z: -1 }, 7], ['plaza', 'st-bandstand', { x: 0, z: 1 }, 5]]) {
    for (let parts = 3; parts <= 200; parts++) {
      let pos = { a: from, b: to, t: 0 };
      let reason = null;
      for (let i = 0; i < parts + 2 && reason !== 'station'; i++) ({ pos, reason } = W.step(pos, dir, distance / parts));
      assert.equal(reason, 'station', `${from} in ${parts} strides`);
      assert.equal(W.nodeAt(pos), to);
    }
  }
});

test('a small stride still walks away from a station', () => {
  let pos = { a: 'st-bandstand', b: 'plaza', t: 0 };
  for (let i = 0; i < 40; i++) pos = W.step(pos, { x: 0, z: -1 }, 0.05).pos;
  assert.ok(W.pointOf(pos).z < 3.2, String(W.pointOf(pos).z));
});
