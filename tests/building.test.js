import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BuildingSystem } from '../src/game/building.js';
import { defaultState } from '../src/core/storage.js';
import { createTerrain } from '../src/world/world.js';

class Element {
  constructor() {
    this.children = [];
    this.classList = { add() {}, remove() {} };
  }
  set innerHTML(value) { this.html = value; this.children = []; }
  get innerHTML() { return this.html ?? ''; }
  appendChild(child) { this.children.push(child); }
}

function fixture(t, placements = [], terrainWorld = null) {
  const originalDocument = globalThis.document;
  const elements = new Map();
  globalThis.document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    createElement() { return new Element(); },
  };
  t.after(() => { globalThis.document = originalDocument; });
  const state = defaultState();
  state.placed = placements.map((p) => ({ ...p }));
  state.inventory['note-tree'] = 1;
  const scene = new THREE.Scene();
  const world = { islandRadius: 46, groundHeight: () => 0, obstacles: [], shrines: [], ...terrainWorld };
  if (world.terrain) scene.add(world.terrain);
  let saves = 0;
  const building = new BuildingSystem({ scene, world, state, save() { saves++; }, toast() {} });
  return { building, scene, state, world, elements, saves: () => saves };
}

const originalPlacement = { id: 'b1', itemId: 'note-tree', x: 10, z: 10, rotY: 0.3 };

test('confirming a building move keeps the owned object in the scene and persists its new position', (t) => {
  const { building, scene, state, saves } = fixture(t, [originalPlacement]);
  const original = building.placedGroups.get('b1');
  building.selectedPlaced = 'b1';
  building.moveSelected();
  const preview = building.ghost;
  assert.notEqual(preview, original, 'move must not turn the saved mesh into a disposable ghost');
  assert.equal(original.visible, false);
  preview.position.set(12, 0, 14);
  assert.deepEqual(state.placed, [originalPlacement], 'preview must not change saved state');
  assert.equal(original.position.x, 10);

  assert.equal(building.confirmMove(), true);
  assert.equal(building.placedGroups.get('b1'), original);
  assert.ok(scene.children.includes(original));
  assert.equal(original.visible, true);
  assert.ok(!scene.children.includes(preview));
  assert.equal(building.ghost, null);
  assert.equal(building.movingPlacedId, null);
  assert.equal(state.placed[0].x, 12);
  assert.equal(state.placed[0].z, 14);
  assert.equal(saves(), 1);
});

test('leaving build mode cancels an unconfirmed move without losing or moving the original', (t) => {
  const { building, scene, state, saves } = fixture(t, [originalPlacement]);
  const original = building.placedGroups.get('b1');
  building.selectedPlaced = 'b1';
  building.moveSelected();
  const preview = building.ghost;
  preview.position.set(30, 0, 2);
  building.setActive(false);

  assert.ok(scene.children.includes(original));
  assert.equal(original.visible, true);
  assert.deepEqual(original.position.toArray(), [10, 0, 10]);
  assert.deepEqual(state.placed, [originalPlacement]);
  assert.ok(!scene.children.includes(preview));
  assert.equal(building.ghost, null);
  assert.equal(saves(), 0);
});

test('selecting another blueprint cancels a move and restores the original', (t) => {
  const { building, scene, state, elements } = fixture(t, [originalPlacement]);
  const original = building.placedGroups.get('b1');
  building.setActive(true);
  building.selectedPlaced = 'b1';
  building.moveSelected();
  building.ghost.position.set(30, 0, 2);
  elements.get('build-palette').children[0].onclick();

  assert.ok(scene.children.includes(original));
  assert.equal(original.visible, true);
  assert.deepEqual(original.position.toArray(), [10, 0, 10]);
  assert.deepEqual(state.placed, [originalPlacement]);
  assert.equal(building.movingPlacedId, null);
  assert.equal(building.selectedItem, 'note-tree');
});

test('removing free reusable placements cannot generate shards or remove the owned blueprint', (t) => {
  const { building, scene, state, elements } = fixture(t);
  state.resources.shards = 7;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 10, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  building.setCamera(camera);
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) };

  for (let i = 0; i < 4; i++) {
    building.setActive(true);
    elements.get('build-palette').children[0].onclick();
    building.onPointerDown(50, 50, canvas);
    assert.equal(state.placed.length, 1);
    building.selectedPlaced = state.placed[0].id;
    building.removeSelected();
    assert.equal(state.placed.length, 0);
    assert.equal(building.placedGroups.size, 0);
    assert.equal(state.resources.shards, 7);
    assert.equal(state.inventory['note-tree'], 1);
  }
  assert.equal(scene.children.length, 0);
});

test('placement rays hit the drawn terrain rather than an invisible zero-height plane', (t) => {
  const terrainWorld = createTerrain();
  const { building, state, elements } = fixture(t, [], terrainWorld);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(10, 10, 20);
  camera.lookAt(10, 0, 10);
  camera.updateMatrixWorld(true);
  terrainWorld.terrain.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const expected = ray.intersectObject(terrainWorld.terrain)[0].point;
  assert.ok(Math.abs(expected.z - 10) > 0.5, 'fixture must distinguish terrain from y=0');
  building.setCamera(camera);
  building.setActive(true);
  elements.get('build-palette').children[0].onclick();
  building.onPointerDown(50, 50, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) });

  assert.equal(state.placed.length, 1);
  assert.ok(Math.abs(state.placed[0].x - expected.x) < 0.01);
  assert.ok(Math.abs(state.placed[0].z - expected.z) < 0.01);
  const placed = building.placedGroups.get(state.placed[0].id);
  assert.ok(Math.abs(placed.position.y - terrainWorld.groundHeight(placed.position.x, placed.position.z)) < 1e-6);
});

test('with a Home Plot, new items go inside the fence; old saved items elsewhere are kept', (t) => {
  const outside = { id: 'old1', itemId: 'note-tree', x: 30, z: -5, rotY: 0 };
  const toasts = [];
  const { building, state, elements, scene } = fixture(t, [outside], { plot: { x: 0, z: 0, w: 8, d: 8 } });
  building.toast = (m) => toasts.push(m);
  scene.updateMatrixWorld(true); // the renderer does this every frame
  assert.ok(building.placedGroups.has('old1'), 'existing save outside the plot still loads');
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) };
  building.setCamera(camera);
  building.setActive(true);
  // aim at x=20 (outside the 8x8 plot at the origin)
  camera.position.set(20, 10, 10); camera.lookAt(20, 0, 0); camera.updateMatrixWorld(true);
  elements.get('build-palette').children[0].onclick();
  building.onPointerDown(50, 50, canvas);
  assert.equal(state.placed.length, 1, 'nothing new outside the plot');
  assert.match(toasts.at(-1), /Home Plot/);
  // aim inside the plot
  camera.position.set(0, 10, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  building.onPointerDown(50, 50, canvas);
  assert.equal(state.placed.length, 2, `placed inside the plot (${toasts.join(' / ')})`);
  assert.ok(state.placed.some((p) => p.id === 'old1'));
});
