// Guided-trail travel: the avatar only walks routes, never moves freely, and
// the camera keeps one fixed angle (no rotation, no drag) while following.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrain, ISLAND_RADIUS } from '../src/world/world.js';
import { Player, CAM_YAW, WALK_SPEED } from '../src/world/player.js';
import { buildStops, isStopId, HUB_STOP } from '../src/world/stops.js';
import { catchableCreatures } from '../src/game/data/creatures.js';

function setupPlayer(t, size = [390, 844]) {
  const oldW = globalThis.innerWidth, oldH = globalThis.innerHeight;
  globalThis.innerWidth = size[0]; globalThis.innerHeight = size[1];
  t.after(() => { globalThis.innerWidth = oldW; globalThis.innerHeight = oldH; });
  const { groundHeight } = createTerrain();
  const world = { groundHeight, obstacles: [], islandRadius: ISLAND_RADIUS, frozen: false };
  return { player: new Player(new THREE.Scene(), world), world };
}
const step = (player, seconds, dt = 1 / 60) => { for (let i = 0; i < Math.round(seconds / dt); i++) player.update(dt); };
const viewDir = (p) => p.camera.getWorldDirection(new THREE.Vector3());

test('the player has no free movement: update() with no route never moves', (t) => {
  const { player } = setupPlayer(t);
  player.teleportTo(3, 5);
  step(player, 3);
  assert.equal(player.pos.x, 3);
  assert.equal(player.pos.z, 5);
  assert.equal(player.moving, false);
});

test('route walking: points in order, constant speed, arrival flag', (t) => {
  const { player } = setupPlayer(t);
  player.teleportTo(0, 10);
  player.setTravelRoute([{ x: 9, z: 10 }, { x: 9, z: 19 }]);
  step(player, 0.5);
  assert.ok(Math.abs(player.pos.x - WALK_SPEED * 0.5) < 0.05, 'first leg at walking speed');
  step(player, 2);
  assert.equal(player.travelArrived, true);
  assert.ok(Math.hypot(player.pos.x - 9, player.pos.z - 19) < 1e-6, 'exactly at the stop');
  assert.equal(player.traveling, false);
});

test('frame rate does not change where the walk ends up', (t) => {
  const a = setupPlayer(t).player, b = setupPlayer(t).player;
  for (const p of [a, b]) { p.teleportTo(0, 10); p.setTravelRoute([{ x: 6, z: 10 }, { x: 6, z: 2 }]); }
  step(a, 1, 1 / 30); step(b, 1, 1 / 120);
  assert.ok(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.02);
});

test('tapping the destination again skips the walk', (t) => {
  const { player } = setupPlayer(t);
  player.teleportTo(0, 10);
  player.setTravelRoute([{ x: 20, z: 10 }, { x: 20, z: -10 }]);
  step(player, 0.2);
  assert.equal(player.finishTravel(), true);
  assert.deepEqual([player.pos.x, player.pos.z], [20, -10]);
  assert.equal(player.travelArrived, true);
});

test('travel pauses while a challenge or activity freezes the world', (t) => {
  const { player, world } = setupPlayer(t);
  player.teleportTo(0, 10);
  player.setTravelRoute([{ x: 20, z: 10 }]);
  world.frozen = true;
  step(player, 2);
  assert.equal(player.pos.x, 0);
});

test('camera: one fixed angle while walking in every direction (no rotation)', (t) => {
  const { player } = setupPlayer(t);
  player.teleportTo(0, 10);
  step(player, 1);
  const ref = viewDir(player);
  for (const dest of [{ x: 20, z: 10 }, { x: 20, z: -15 }, { x: -18, z: -15 }, { x: -18, z: 18 }]) {
    player.setTravelRoute([dest]);
    step(player, 6);
    const d = viewDir(player);
    assert.ok(d.angleTo(ref) < 0.01, `view direction changed by ${d.angleTo(ref)} rad`);
  }
  assert.equal(player.camYaw, CAM_YAW);
});

test('camera follows the avatar smoothly and frames a focus point when building', (t) => {
  const { player } = setupPlayer(t);
  player.teleportTo(0, 10);
  step(player, 2);
  const before = player.camera.position.clone();
  player.teleportTo(10, 10); // teleport resets the camera to its target
  assert.ok(Math.abs(player.camera.position.x - before.x - 10) < 0.01);
  player.focus = { x: -18, z: 20 };
  step(player, 3);
  const dir = viewDir(player);
  const toFocus = new THREE.Vector3(-18, player.world.groundHeight(-18, 20) + 1, 20).sub(player.camera.position).normalize();
  assert.ok(dir.angleTo(toFocus) < 0.02, 'looks at the focus point');
});

test('camera stays above the ground and the avatar is in view (portrait and landscape)', (t) => {
  for (const size of [[390, 844], [844, 390]]) {
    const { player } = setupPlayer(t, size);
    player.teleportTo(0, 8);
    step(player, 2);
    const cam = player.camera.position;
    assert.ok(cam.y > player.world.groundHeight(cam.x, cam.z) + 5);
    const ndc = player.avatar.position.clone().project(player.camera);
    assert.ok(Math.abs(ndc.x) < 0.5 && Math.abs(ndc.y) < 0.6, `avatar near screen centre (${size})`);
  }
});

test('stops: one per creature plus hub, three theory places and the Home Plot', () => {
  const stops = buildStops(catchableCreatures());
  const ids = stops.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  assert.equal(ids[0], HUB_STOP);
  for (const id of ['workshop', 'hall', 'circle', 'plot']) assert.ok(ids.includes(id));
  assert.equal(stops.filter((s) => s.kind === 'challenge').length, catchableCreatures().length);
  assert.ok(stops.filter((s) => s.kind !== 'hub').every((s) => s.action), 'every activity has a start button');
  assert.equal(isStopId(stops, 'nowhere'), false);
});
