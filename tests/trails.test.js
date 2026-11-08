// Trail navigation against the REAL island: every shrine, the Home Plot and
// the fountain are reachable from around the island along obstacle-free
// segments, trees/rocks stay off the trails and out of the Home Plot, and a
// simulated player actually arrives inside each shrine's interaction radius.
// (Headless Three.js scene graph — not a rendering or device test.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWorld } from '../src/world/world.js';
import { Player } from '../src/world/player.js';
import {
  planRoute, destinationPoint, segmentClear, onTrailCorridor, inPlot, buildTrailGraph, PLOT, TRAIL_CLEARANCE,
} from '../src/world/navigation.js';

function realWorld(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const ctx2d = new Proxy({}, { get: () => () => {}, set: () => true });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) },
  });
  const oldW = globalThis.innerWidth, oldH = globalThis.innerHeight;
  globalThis.innerWidth = 390; globalThis.innerHeight = 844;
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous); else delete globalThis.document;
    globalThis.innerWidth = oldW; globalThis.innerHeight = oldH;
  });
  const world = buildWorld(new THREE.Scene());
  world.frozen = false;
  return world;
}

const destinations = (world) => [
  ...world.shrines.map((s, i) => ({ name: `shrine-${i}`, shrine: s })),
  { name: 'plot' }, { name: 'fountain' },
];

function starts(world) {
  const pts = [{ x: 0, z: 14 }]; // spawn
  for (const s of world.shrines) pts.push(destinationPoint(world.nav, `shrine-${world.shrines.indexOf(s)}`));
  pts.push(destinationPoint(world.nav, 'plot'));
  // a ring of open-ground points around the island
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r = 12 + (i % 3) * 9;
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    if (world.obstacles.every((o) => Math.hypot(p.x - o.x, p.z - o.z) > o.r + 1)) pts.push(p);
  }
  return pts;
}

test('every trail segment is free of trees, rocks, shrines and the fountain', (t) => {
  const world = realWorld(t);
  for (const [a, b] of world.nav.segments) assert.ok(segmentClear(a, b, world.obstacles), `blocked trail segment near ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
});

test('vegetation keeps off the trails and out of the Home Plot', (t) => {
  const world = realWorld(t);
  // tree/rock obstacles are the small ones away from shrines/fountain
  const shrineAndFountain = (o) => Math.hypot(o.x, o.z) < 0.01 || world.shrines.some((s) => Math.hypot(o.x - s.x, o.z - s.z) < 3.5);
  const plants = world.obstacles.filter((o) => !shrineAndFountain(o));
  assert.ok(plants.length >= 30, 'trees and rocks still exist');
  for (const o of plants) {
    assert.ok(!onTrailCorridor(world.nav, o.x, o.z, o.r), 'tree/rock on a trail');
    assert.ok(!inPlot(o.x, o.z, -(o.r)), 'tree/rock inside the Home Plot');
  }
});

test('routes to every destination from around the island are obstacle-free', (t) => {
  const world = realWorld(t);
  for (const from of starts(world)) {
    for (const d of destinations(world)) {
      const to = destinationPoint(world.nav, d.name);
      const { points } = planRoute(world.nav, from, to, world.obstacles);
      let cur = from;
      for (const p of points) {
        assert.ok(segmentClear(cur, p, world.obstacles), `${d.name} from ${from.x.toFixed(1)},${from.z.toFixed(1)} blocked`);
        cur = p;
      }
      assert.ok(Math.hypot(cur.x - to.x, cur.z - to.z) < 1e-9);
    }
  }
});

test('shrine destinations are outside the shrine core and inside its interaction radius', (t) => {
  const world = realWorld(t);
  world.shrines.forEach((s, i) => {
    const p = destinationPoint(world.nav, `shrine-${i}`);
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    assert.ok(d > 3.2 + 0.55 && d < s.radius - 0.9, `shrine ${i} approach at ${d.toFixed(2)} m`);
  });
  const plot = destinationPoint(world.nav, 'plot');
  assert.ok(inPlot(plot.x, plot.z), 'Home Plot destination is inside the fence');
  for (const s of world.shrines) assert.ok(Math.hypot(plot.x - s.x, plot.z - s.z) > s.radius + 1, 'arriving home does not trigger a shrine');
});

test('a simulated player walks from spawn to each shrine and arrives in range', (t) => {
  const world = realWorld(t);
  const input = { moveVector: () => ({ x: 0, y: 0, moving: false }), consumeCamDrag: () => ({ dx: 0, dy: 0 }) };
  world.shrines.forEach((s, i) => {
    for (const from of [{ x: 0, z: 14 }, ...world.shrines.filter((o) => o !== s).map((o) => destinationPoint(world.nav, `shrine-${world.shrines.indexOf(o)}`))]) {
      const player = new Player(new THREE.Scene(), world);
      player.pos.set(from.x, world.groundHeight(from.x, from.z), from.z);
      const to = destinationPoint(world.nav, `shrine-${i}`);
      player.setTravelRoute(planRoute(world.nav, player.pos, to, world.obstacles).points);
      for (let k = 0; k < 60 * 30 && !player.travelArrived && !player.travelBlocked; k++) player.update(1 / 60, input, null);
      assert.equal(player.travelBlocked, false, `blocked on the way to shrine ${i}`);
      assert.equal(player.travelArrived, true, `arrived at shrine ${i}`);
      assert.ok(Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < s.radius);
    }
  });
});

test('plan goes straight when clear and uses trails when an obstacle is in the way', () => {
  const nav = buildTrailGraph();
  const obstacles = [{ x: 0, z: 0, r: 3.8 }];
  assert.equal(planRoute(nav, { x: 10, z: 10 }, { x: 12, z: 12 }, obstacles).viaTrail, false);
  const across = planRoute(nav, { x: 0, z: 8 }, { x: 0, z: -8 }, obstacles);
  assert.equal(across.viaTrail, true, 'goes around the fountain');
  let cur = { x: 0, z: 8 };
  for (const p of across.points) { assert.ok(segmentClear(cur, p, obstacles)); cur = p; }
});

test('the Home Plot constant matches the world plot and the clearance is sane', (t) => {
  const world = realWorld(t);
  assert.deepEqual({ x: world.plot.x, z: world.plot.z, w: world.plot.w, d: world.plot.d }, PLOT);
  assert.ok(TRAIL_CLEARANCE > 1);
});
