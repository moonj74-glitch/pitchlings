// Navigation tests: tap-to-travel, obstacle blocking, manual override,
// island clamping, and the HUD compass angle math. Uses the real terrain
// sampler + Player with a stub input — no browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrain, ISLAND_RADIUS } from '../src/world/world.js';
import { Player, compassAngleDeg } from '../src/world/player.js';

function setupPlayer(t) {
  const oldW = globalThis.innerWidth, oldH = globalThis.innerHeight;
  globalThis.innerWidth = 390; globalThis.innerHeight = 844;
  t.after(() => { globalThis.innerWidth = oldW; globalThis.innerHeight = oldH; });
  const { groundHeight } = createTerrain();
  const world = {
    groundHeight,
    obstacles: [{ x: 0, z: 0, r: 3.8 }], // the fountain
    islandRadius: ISLAND_RADIUS,
    frozen: false,
  };
  const player = new Player(new THREE.Scene(), world);
  const input = {
    moveVector: () => ({ x: 0, y: 0, moving: false }),
    consumeCamDrag: () => ({ dx: 0, dy: 0 }),
  };
  return { player, input, world };
}

const step = (player, input, seconds) => {
  const dt = 1 / 60;
  for (let i = 0; i < Math.round(seconds / dt); i++) player.update(dt, input, null);
};

test('compassAngleDeg: ahead/right/left/behind map to up/right/left/down', () => {
  const camYaw = Math.PI; // camera south of player looking north (+z is ahead)
  assert.ok(Math.abs(compassAngleDeg(0, 0, 0, 10, camYaw) - -90) < 1, 'ahead = up');
  assert.ok(Math.abs(compassAngleDeg(0, 0, -10, 0, camYaw) - 0) < 1, 'right = right (facing +z, right is -x)');
  assert.ok(Math.abs(Math.abs(compassAngleDeg(0, 0, 10, 0, camYaw)) - 180) < 1, 'left = 180');
  assert.ok(Math.abs(compassAngleDeg(0, 0, 0, -10, camYaw) - 90) < 1, 'behind = down');
});

test('tap-to-travel: avatar walks to the tapped point and stops there', (t) => {
  const { player, input } = setupPlayer(t);
  player.pos.set(0, 0, 14);
  player.setTravelTarget(0, 6);
  assert.ok(player.travelTarget, 'target set');
  assert.ok(player.marker.visible, 'marker shown');
  step(player, input, 5);
  assert.equal(player.travelTarget, null, 'target cleared on arrival');
  const d = Math.hypot(player.pos.x - 0, player.pos.z - 6);
  assert.ok(d < 1.0, `arrived within 1m (d=${d.toFixed(2)})`);
  assert.equal(player.marker.visible, false);
});

test('tap-to-travel: blocked by the fountain -> stops at its edge and reports blocked', (t) => {
  const { player, input } = setupPlayer(t);
  player.pos.set(0, 0, 14);
  player.setTravelTarget(0, -10); // behind the fountain: unreachable head-on
  let blocked = false;
  const dt = 1 / 60;
  for (let i = 0; i < Math.round(6 / dt); i++) {
    player.update(dt, input, null);
    if (player.travelBlocked) { blocked = true; break; }
  }
  assert.ok(blocked, 'travelBlocked reported when stuck');
  assert.equal(player.travelTarget, null);
  assert.ok(player.pos.z >= 4.3, `never passed through the fountain (z=${player.pos.z.toFixed(2)}, blocks at z=4.35)`);
  // And a target at the fountain edge is still reachable (arrives, not blocked):
  const p2 = setupPlayer(t).player;
  p2.pos.set(0, 0, 14);
  p2.setTravelTarget(0, 0); // pushed to edge (0, 4.7), reachable
  step(p2, { moveVector: () => ({ x: 0, y: 0, moving: false }), consumeCamDrag: () => ({ dx: 0, dy: 0 }) }, 5);
  assert.equal(p2.travelTarget, null, 'edge target reached');
  assert.ok(Math.abs(p2.pos.z - 4.7) < 1.0, `stopped at edge (z=${p2.pos.z.toFixed(2)})`);
});

test('manual movement cancels tap-to-travel immediately', (t) => {
  const { player } = setupPlayer(t);
  player.pos.set(0, 0, 14);
  player.setTravelTarget(0, 0);
  const manual = { moveVector: () => ({ x: 0, y: 1, moving: true }), consumeCamDrag: () => ({ dx: 0, dy: 0 }) };
  player.update(1 / 60, manual, null);
  assert.equal(player.travelTarget, null);
});

test('setTravelTarget clamps to the island and out of obstacles', (t) => {
  const { player } = setupPlayer(t);
  player.setTravelTarget(1000, 1000);
  const r = Math.hypot(player.travelTarget.x, player.travelTarget.z);
  assert.ok(r <= ISLAND_RADIUS - 1.5 + 1e-6, `clamped to island (r=${r.toFixed(2)})`);
  player.setTravelTarget(0, 0);
  const d = Math.hypot(player.travelTarget.x, player.travelTarget.z);
  assert.ok(d >= 3.8 + 0.9 - 1e-6, `pushed out of the fountain (d=${d.toFixed(2)})`);
});

test('camera settles behind the avatar when the player stops dragging', (t) => {
  const { player, input } = setupPlayer(t);
  player.pos.set(0, 0, 14);
  player.heading = 0; // facing +z
  player.camYaw = 0; // camera misaligned (should ease to heading+PI = PI)
  step(player, input, 3);
  let dy = player.camYaw - (player.heading + Math.PI);
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  assert.ok(Math.abs(dy) < 0.2, `camera settled behind (dy=${dy.toFixed(3)})`);
});
