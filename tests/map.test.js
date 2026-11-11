// Illustrated map: places, paths and travel are pure data/geometry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLACES, EDGES, CURVES, MAP_W, MAP_H, findRoute, pointAlong, travelSeconds, migrateLocation, placeById, HOME_PLACE,
  bezierPoint, distanceToPaths, REGIONS,
} from '../src/map/places.js';
import { ORIGINAL_CREATURE_IDS, creatureById } from '../src/game/data/creatures.js';
// The map is now legacy data: it maps saves from the illustrated-map and 3D
// versions onto the park (see park/catalog.js zoneForLocation).
const catchableCreatures = () => ORIGINAL_CREATURE_IDS.map(creatureById);

test('legacy map: four original creature habitats, three theory places and home', () => {
  const kinds = PLACES.map((p) => p.kind);
  assert.equal(kinds.filter((k) => k === 'habitat').length, catchableCreatures().length);
  for (const k of ['home', 'workshop', 'hall', 'circle']) assert.equal(kinds.filter((x) => x === k).length, 1, k);
  for (const c of catchableCreatures()) assert.ok(PLACES.some((p) => p.creatureId === c.id), `habitat for ${c.id}`);
  assert.equal(new Set(PLACES.map((p) => p.id)).size, PLACES.length);
  for (const p of PLACES) {
    assert.ok(REGIONS[p.region], `${p.id} region`);
    assert.ok(p.x > 60 && p.x < MAP_W - 60 && p.y > 120 && p.y < MAP_H - 80, `${p.id} on the page`);
    if (p.kind !== 'home') assert.ok(p.action, `${p.id} has a start button`);
  }
  assert.ok(placeById(HOME_PLACE));
});

test('the requested regions exist: Pitch Grove, Rhythm Valley, workshop, hall, observatory, home', () => {
  const regionOf = (kind) => PLACES.filter((p) => p.kind === kind).map((p) => p.region);
  assert.ok(PLACES.some((p) => p.region === 'grove' && p.kind === 'habitat'));
  assert.ok(PLACES.some((p) => p.region === 'valley' && p.creatureId === 'staccato'), 'rhythm lives in Rhythm Valley');
  assert.deepEqual(regionOf('circle'), ['peak']);
  assert.deepEqual(regionOf('home'), ['home']);
});

test('every place reaches every other place along the paths; routes are continuous', () => {
  for (const a of PLACES) {
    for (const b of PLACES) {
      const r = findRoute(a.id, b.id);
      assert.ok(r, `${a.id} -> ${b.id}`);
      assert.equal(r.places[0], a.id);
      assert.equal(r.places.at(-1), b.id);
      assert.deepEqual([r.points[0].x, r.points[0].y], [a.x, a.y]);
      const end = r.points.at(-1);
      assert.ok(Math.hypot(end.x - b.x, end.y - b.y) < 1e-6);
      for (let i = 1; i < r.points.length; i++) {
        const gap = Math.hypot(r.points[i].x - r.points[i - 1].x, r.points[i].y - r.points[i - 1].y);
        assert.ok(gap < 60, `${a.id} -> ${b.id}: no jumps (${gap.toFixed(1)})`);
      }
      // each hop is a real path
      for (let i = 1; i < r.places.length; i++) {
        const [x, y] = [r.places[i - 1], r.places[i]];
        assert.ok(EDGES.some(([f, t]) => (f === x && t === y) || (f === y && t === x)));
      }
    }
  }
});

test('routes are shortest-ish: home to the observatory goes up through the middle, not round everything', () => {
  const r = findRoute('settlement', 'observatory');
  assert.ok(r.places.length <= 5, r.places.join(' > '));
  const back = findRoute('observatory', 'settlement');
  assert.ok(Math.abs(back.length - r.length) < 1e-6, 'same distance both ways');
});

test('paths wind (curves are not straight lines) and stay on the page', () => {
  for (const c of CURVES) {
    let dev = 0;
    for (let t = 0.05; t < 1; t += 0.05) {
      const p = bezierPoint(c, t);
      const sx = c.p0.x + (c.p3.x - c.p0.x) * t, sy = c.p0.y + (c.p3.y - c.p0.y) * t;
      dev = Math.max(dev, Math.hypot(p.x - sx, p.y - sy));
    }
    assert.ok(dev > 25, `${c.from}-${c.to} winds (max ${dev.toFixed(1)})`);
    for (let t = 0; t <= 1; t += 0.05) {
      const p = bezierPoint(c, t);
      assert.ok(p.x > 20 && p.x < MAP_W - 20 && p.y > 20 && p.y < MAP_H - 20, `${c.from}-${c.to} on page`);
    }
  }
  for (const p of PLACES) assert.ok(distanceToPaths(p.x, p.y) < 1, `${p.id} sits on a path`);
});

test('travel animation: positions along the route, brief duration', () => {
  const r = findRoute('settlement', 'workshop');
  const start = pointAlong(r.points, 0), end = pointAlong(r.points, 1), mid = pointAlong(r.points, 0.5);
  assert.deepEqual([start.x, start.y], [r.points[0].x, r.points[0].y]);
  assert.ok(Math.hypot(end.x - r.points.at(-1).x, end.y - r.points.at(-1).y) < 1e-6);
  assert.ok(Number.isFinite(mid.angle));
  for (const p of PLACES) for (const q of PLACES) {
    const s = travelSeconds(findRoute(p.id, q.id).length);
    assert.ok(s >= 0.6 && s <= 2.2);
  }
});

test('saved locations from the 3D versions map onto the new places', () => {
  assert.equal(migrateLocation('plaza'), 'settlement');
  assert.equal(migrateLocation('plot'), 'settlement');
  assert.equal(migrateLocation('shrine-0'), 'arpeggio');
  assert.equal(migrateLocation('shrine-1'), 'staccato');
  assert.equal(migrateLocation('shrine-2'), 'legato');
  assert.equal(migrateLocation('shrine-3'), 'fermata');
  assert.equal(migrateLocation('circle'), 'observatory');
  assert.equal(migrateLocation('workshop'), 'workshop');
  assert.equal(migrateLocation('nowhere'), 'settlement');
});
