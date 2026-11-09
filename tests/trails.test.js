// Guided trails against the REAL island (headless Three.js scene graph — not a
// rendering or device test): every stop is reachable from every other stop
// strictly along obstacle-free trails, the walk stays on the trail corridor,
// vegetation keeps off the trails, and arrivals land where activities start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWorld } from '../src/world/world.js';
import { Player } from '../src/world/player.js';
import { buildStops } from '../src/world/stops.js';
import { catchableCreatures } from '../src/game/data/creatures.js';
import {
  trailRoute, destinationPoint, segmentClear, onTrailCorridor, inPlot, nearestStop, pointSegmentDistance, PLOT,
} from '../src/world/navigation.js';

let cached = null;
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
  cached ??= buildWorld(new THREE.Scene());
  cached.frozen = false;
  return cached;
}
const stopIds = () => buildStops(catchableCreatures()).map((s) => s.id);

test('every stop has a trail destination', (t) => {
  const world = realWorld(t);
  for (const id of stopIds()) assert.ok(destinationPoint(world.nav, id), `no trail end for ${id}`);
});

test('every trail segment is free of trees, rocks, shrines, pavilions and the fountain', (t) => {
  const world = realWorld(t);
  for (const [a, b] of world.nav.segments) assert.ok(segmentClear(a, b, world.obstacles), `blocked near ${a.x.toFixed(1)},${a.z.toFixed(1)}`);
});

test('vegetation keeps off the trails and out of the Home Plot', (t) => {
  const world = realWorld(t);
  const structures = [{ x: 0, z: 0 }, ...world.shrines, ...world.places];
  const plants = world.obstacles.filter((o) => !structures.some((s) => Math.hypot(o.x - s.x, o.z - s.z) < 3.5));
  assert.ok(plants.length >= 30, 'trees and rocks still exist');
  for (const o of plants) {
    assert.ok(!onTrailCorridor(world.nav, o.x, o.z, o.r), 'tree/rock on a trail');
    assert.ok(!inPlot(o.x, o.z, -o.r), 'tree/rock inside the Home Plot');
  }
});

test('every stop to every stop: obstacle-free, on the trail corridor, ends at the stop', (t) => {
  const world = realWorld(t);
  const ids = stopIds();
  const onCorridor = (p) => world.nav.segments.some(([a, b]) => pointSegmentDistance(p, a, b) < 1.05);
  for (const from of ids) {
    for (const to of ids) {
      if (from === to) continue;
      const start = destinationPoint(world.nav, from);
      const route = trailRoute(world.nav, start, to);
      assert.ok(route?.length, `${from} -> ${to}: no route`);
      let cur = start;
      for (const p of route) {
        assert.ok(segmentClear(cur, p, world.obstacles), `${from} -> ${to}: crosses an obstacle`);
        for (let k = 1; k < 8; k++) {
          const q = { x: cur.x + (p.x - cur.x) * k / 8, z: cur.z + (p.z - cur.z) * k / 8 };
          assert.ok(onCorridor(q), `${from} -> ${to}: leaves the trail`);
        }
        cur = p;
      }
      const end = destinationPoint(world.nav, to);
      assert.ok(Math.hypot(cur.x - end.x, cur.z - end.z) < 1e-9);
    }
  }
});

test('stop positions: shrine stops in interaction range, Home Plot inside the fence, places outside their pavilion', (t) => {
  const world = realWorld(t);
  world.shrines.forEach((s, i) => {
    const p = destinationPoint(world.nav, `shrine-${i}`);
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    assert.ok(d > 3.2 + 0.55 && d < s.radius - 0.9, `shrine ${i} stop at ${d.toFixed(2)} m`);
  });
  assert.ok(inPlot(...Object.values(destinationPoint(world.nav, 'plot'))));
  for (const pl of world.places) {
    const p = destinationPoint(world.nav, pl.id);
    assert.ok(Math.hypot(p.x - pl.x, p.z - pl.z) > 2.3 + 0.55, `${pl.id} stop clear of the pavilion`);
  }
  assert.deepEqual({ x: world.plot.x, z: world.plot.z, w: world.plot.w, d: world.plot.d }, PLOT);
});

test('a walking player reaches every stop from the plaza in a few seconds', (t) => {
  const world = realWorld(t);
  for (const id of stopIds().slice(1)) {
    const player = new Player(new THREE.Scene(), world);
    const start = destinationPoint(world.nav, 'plaza');
    player.teleportTo(start.x, start.z);
    player.setTravelRoute(trailRoute(world.nav, player.pos, id));
    let secs = 0;
    while (!player.travelArrived && secs < 20) { player.update(1 / 60); secs += 1 / 60; }
    assert.equal(player.travelArrived, true, `arrived at ${id}`);
    assert.ok(secs < 4, `${id} took ${secs.toFixed(1)} s`);
  }
});

test('mid-walk re-routing joins the trail from where the player is', (t) => {
  const world = realWorld(t);
  const player = new Player(new THREE.Scene(), world);
  const start = destinationPoint(world.nav, 'shrine-0');
  player.teleportTo(start.x, start.z);
  player.setTravelRoute(trailRoute(world.nav, player.pos, 'shrine-2'));
  for (let i = 0; i < 40; i++) player.update(1 / 60);
  const route = trailRoute(world.nav, player.pos, 'workshop');
  let cur = { x: player.pos.x, z: player.pos.z };
  for (const p of route) { assert.ok(segmentClear(cur, p, world.obstacles)); cur = p; }
});

test('tapping near a place in the scene picks that stop', (t) => {
  const world = realWorld(t);
  const ids = stopIds();
  for (const id of ids) {
    const p = destinationPoint(world.nav, id);
    assert.equal(nearestStop(world.nav, ids, { x: p.x + 1, z: p.z - 1 }, 7), id);
  }
  assert.equal(nearestStop(world.nav, ids, { x: 40, z: 40 }, 7), null, 'empty ground far from any stop does nothing');
});
