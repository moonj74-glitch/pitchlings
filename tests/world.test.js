import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrain, ISLAND_RADIUS } from '../src/world/world.js';
import { Player } from '../src/world/player.js';

test('terrain contains interior hill vertices, not just a center and an outer rim', () => {
  const { terrain } = createTerrain();
  const positions = terrain.geometry.attributes.position;
  let interiors = 0;
  for (let i = 0; i < positions.count; i++) {
    const r = Math.hypot(positions.getX(i), positions.getZ(i));
    if (r > 1 && r < ISLAND_RADIUS - 2) interiors++;
  }
  assert.ok(interiors > 1000);
  assert.ok(terrain.geometry.index.count > 1000);
});

test('groundHeight matches raycast surface at fractional coordinates and around the playable island', () => {
  const { terrain, groundHeight } = createTerrain();
  terrain.updateMatrixWorld(true);
  const points = [[0, 0], [10, 10], [-18, 20], [1.25, -2.4], [-6.8, -12.7]];
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI * 2 / 32;
    const r = i % 2 ? ISLAND_RADIUS - 1.25 : 26;
    points.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (const [x, z] of points) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(terrain)[0];
    assert.ok(hit, `visible terrain must exist at ${x}, ${z}`);
    assert.ok(Math.abs(hit.point.y - groundHeight(x, z)) < 0.0001, `surface/sampler mismatch at ${x}, ${z}`);
  }
});

test('player spawns on the terrain with the initial camera behind the avatar facing the fountain', (t) => {
  const oldWidth = globalThis.innerWidth;
  const oldHeight = globalThis.innerHeight;
  globalThis.innerWidth = 390;
  globalThis.innerHeight = 844;
  t.after(() => { globalThis.innerWidth = oldWidth; globalThis.innerHeight = oldHeight; });
  const { groundHeight } = createTerrain();
  const scene = new THREE.Scene();
  const player = new Player(scene, { groundHeight });
  assert.equal(player.pos.y, groundHeight(0, 14));
  assert.equal(player.avatar.position.y, player.pos.y);
  assert.ok(player.camera.position.z > player.pos.z);
  const direction = player.camera.getWorldDirection(new THREE.Vector3());
  assert.ok(direction.z < 0, 'initial view should look toward decreasing z / fountain');
});
