import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID, migratePlacements, cellFromWorld, buy, place, move, remove, paletteStatus, itemAt, visiblePlacements, storedPlacements,
} from '../src/game/settlement.js';
import { buildableById } from '../src/game/data/buildables.js';
import { defaultState, migrate } from '../src/core/storage.js';

test('migration: items inside the old plot keep their relative layout; originals untouched', () => {
  const old = [
    { id: 'a', itemId: 'note-tree', x: -25, z: 14, rotY: 1 },   // old plot NW corner
    { id: 'b', itemId: 'flower-patch', x: -11, z: 26, rotY: 0 }, // old plot SE corner
    { id: 'c', itemId: 'crystal', x: -18, z: 20, rotY: 0.5 },    // centre
  ];
  const m = migratePlacements(old);
  assert.deepEqual(m.map((p) => p.cell), [[0, 0], [6, 6], [3, 3]]);
  for (const [i, p] of m.entries()) {
    assert.equal(p.x, old[i].x); assert.equal(p.z, old[i].z); assert.equal(p.rotY, old[i].rotY);
    assert.equal(p.id, old[i].id);
  }
  assert.equal(old[0].cell, undefined, 'input not mutated');
});

test('migration: items placed elsewhere on the old island and collisions find the nearest free cell', () => {
  const m = migratePlacements([
    { id: 'a', itemId: 'note-tree', x: -18, z: 20 },
    { id: 'b', itemId: 'stone-arch', x: -18.1, z: 20.1 }, // same cell as a
    { id: 'c', itemId: 'harp-statue', x: 30, z: -5 },      // far outside the old plot
  ]);
  assert.deepEqual(m[0].cell, [3, 3]);
  assert.notDeepEqual(m[1].cell, [3, 3]);
  assert.ok(Math.hypot(m[1].cell[0] - 3, m[1].cell[1] - 3) <= 1.0001, 'next to it');
  assert.deepEqual(cellFromWorld(30, -5), [6, 0]);
  assert.deepEqual(m[2].cell, [6, 0]);
});

test('migration: a full board stores the extra items instead of losing them; idempotent', () => {
  const many = Array.from({ length: GRID * GRID + 3 }, (_, i) => ({ id: `p${i}`, itemId: 'flower-patch', x: -18, z: 20 }));
  const m = migratePlacements(many);
  assert.equal(m.length, many.length, 'nothing deleted');
  assert.equal(visiblePlacements(m).length, GRID * GRID);
  assert.equal(storedPlacements(m).length, 3);
  assert.equal(new Set(visiblePlacements(m).map((p) => p.cell.join())).size, GRID * GRID, 'no overlaps');
  assert.deepEqual(migratePlacements(m), m, 'running it again changes nothing');
});

test('storage migrate keeps placements; the settlement migration runs on top', () => {
  const st = migrate({ placed: [{ id: 'old-b1', itemId: 'flower-patch', x: -20, z: 22, rotY: 0.5 }] });
  const m = migratePlacements(st.placed);
  assert.equal(m[0].id, 'old-b1');
  assert.ok(Array.isArray(m[0].cell));
});

test('economy: buy a blueprint once, place copies free, removing refunds nothing', () => {
  const s = defaultState();
  s.resources.shards = 20;
  const item = buildableById('flower-patch');
  assert.equal(paletteStatus(s, item), 'buyable');
  assert.deepEqual(buy(s, 'flower-patch'), { ok: true, bought: true });
  assert.equal(s.resources.shards, 20 - item.cost);
  assert.equal(paletteStatus(s, item), 'owned');
  assert.equal(buy(s, 'flower-patch').bought, false, 'no second charge');
  const a = place(s, 'flower-patch', 1, 1), b = place(s, 'flower-patch', 2, 1);
  assert.ok(a.ok && b.ok);
  assert.equal(s.resources.shards, 20 - item.cost, 'placing is free');
  assert.match(place(s, 'flower-patch', 1, 1).reason, /taken/);
  assert.match(place(s, 'flower-patch', 9, 1).reason, /garden/);
  assert.ok(remove(s, a.placed.id).ok);
  assert.equal(s.resources.shards, 20 - item.cost, 'no refund');
  assert.equal(s.inventory['flower-patch'], 1, 'blueprint kept');
});

test('move: to an empty cell only; stored items can be brought back out', () => {
  const s = defaultState();
  s.inventory['crystal'] = 1;
  const a = place(s, 'crystal', 0, 0).placed, b = place(s, 'crystal', 1, 0).placed;
  assert.match(move(s, a.id, 1, 0).reason, /taken/);
  assert.ok(move(s, a.id, 4, 5).ok);
  assert.equal(itemAt(s.placed, 4, 5).id, a.id);
  assert.equal(itemAt(s.placed, 0, 0), null);
  s.placed.push({ id: 'st', itemId: 'crystal', stored: true });
  assert.ok(move(s, 'st', 6, 6).ok);
  assert.equal(itemAt(s.placed, 6, 6).id, 'st');
  assert.equal(b.cell.join(), '1,0');
});

test('theory items stay locked until earned; too expensive explains how to earn', () => {
  const s = defaultState();
  assert.equal(paletteStatus(s, buildableById('chord-chime')), 'locked');
  assert.match(buy(s, 'chord-chime').reason, /Chord Workshop/);
  assert.match(buy(s, 'harp-statue').reason, /Need ⭐/);
  s.theory.unlocks.push('chord-chime');
  s.resources.shards = 5;
  assert.ok(buy(s, 'chord-chime').ok);
});

test('drawing order: back rows first (isometric depth)', () => {
  const v = visiblePlacements([{ id: 'a', itemId: 'crystal', cell: [3, 3] }, { id: 'b', itemId: 'crystal', cell: [0, 0] }, { id: 'c', itemId: 'crystal', cell: [6, 6] }]);
  assert.deepEqual(v.map((p) => p.id), ['b', 'a', 'c']);
});

test('save/reload keeps garden-grid placements that have no old world coordinates (browser-found bug)', async () => {
  const { saveState, loadState, memoryBackend } = await import('../src/core/storage.js');
  const s = defaultState();
  s.inventory['flower-patch'] = 1;
  s.placed = migratePlacements([{ id: 'old-a', itemId: 'flower-patch', x: -20, z: 22, rotY: 0.5 }]);
  place(s, 'flower-patch', 3, 5);
  place(s, 'flower-patch', 4, 5);
  s.placed.push({ id: 'kept', itemId: 'crystal', stored: true });
  s.placed.push({ id: 'bad', itemId: 'crystal', cell: [1] });
  const backend = memoryBackend();
  saveState(s, backend);
  const back = loadState(backend);
  assert.deepEqual(back.placed.map((p) => [p.id, p.cell?.join() ?? (p.stored ? 'stored' : '?')]),
    [['old-a', '2,4'], [s.placed[1].id, '3,5'], [s.placed[2].id, '4,5'], ['kept', 'stored']]);
  assert.equal(back.placed[0].x, -20, 'old world coordinates still kept');
  assert.equal(back.placed[0].rotY, 0.5);
});
