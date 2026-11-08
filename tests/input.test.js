import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Input } from '../src/world/input.js';

class Surface {
  constructor() { this.handlers = new Map(); this.style = {}; }
  addEventListener(type, fn) {
    const handlers = this.handlers.get(type) ?? [];
    handlers.push(fn);
    this.handlers.set(type, handlers);
  }
  dispatch(type, values = {}) {
    const event = { preventDefault() {}, ...values };
    for (const handler of this.handlers.get(type) ?? []) handler(event);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 130, height: 130 }; }
}

function setup(t) {
  const win = new Surface();
  const doc = new Surface();
  const canvas = new Surface();
  const zone = new Surface();
  const knob = new Surface();
  doc.hidden = false;
  doc.getElementById = (id) => id === 'joystick-zone' ? zone : knob;
  const previous = ['window', 'document'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
  t.after(() => {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { input: new Input(canvas), win, doc, canvas, zone, knob };
}

const touch = (identifier, clientX, clientY) => ({ identifier, clientX, clientY });

test('joystick responds to the initial touch without requiring a drag', (t) => {
  const { input, zone } = setup(t);
  zone.dispatch('touchstart', { changedTouches: [touch(1, 110, 65)] });
  assert.deepEqual(input.moveVector(), { x: 1, y: 0, moving: true });
  zone.dispatch('touchmove', { changedTouches: [touch(1, 200, 200)] });
  assert.ok(Math.abs(Math.hypot(input.joy.x, input.joy.y) - 1) < 1e-10);
  zone.dispatch('touchend', { changedTouches: [touch(1, 200, 200)] });
  assert.deepEqual(input.moveVector(), { x: 0, y: 0, moving: false });
});

test('a second touch cannot steal the held joystick', (t) => {
  const { input, zone } = setup(t);
  zone.dispatch('touchstart', { changedTouches: [touch(1, 110, 65)] });
  zone.dispatch('touchstart', { changedTouches: [touch(2, 20, 65)] });
  zone.dispatch('touchend', { changedTouches: [touch(2, 20, 65)] });
  assert.deepEqual(input.moveVector(), { x: 1, y: 0, moving: true });
  zone.dispatch('touchcancel', { changedTouches: [touch(1, 110, 65)] });
  assert.equal(input.joy.active, false);
});

test('window blur clears keys, touch controls, and a held mouse orbit', (t) => {
  const { input, win, canvas, zone } = setup(t);
  win.dispatch('keydown', { code: 'KeyW' });
  zone.dispatch('touchstart', { changedTouches: [touch(1, 110, 65)] });
  canvas.dispatch('mousedown', { button: 0, clientX: 100, clientY: 100 });
  win.dispatch('mousemove', { clientX: 120, clientY: 130 });
  assert.notEqual(input.camDrag.dx, 0);
  win.dispatch('blur');
  assert.deepEqual(input.moveVector(), { x: 0, y: 0, moving: false });
  assert.deepEqual(input.consumeCamDrag(), { dx: 0, dy: 0 });
  win.dispatch('mousemove', { clientX: 400, clientY: 400 });
  zone.dispatch('touchmove', { changedTouches: [touch(1, 110, 65)] });
  assert.deepEqual(input.consumeCamDrag(), { dx: 0, dy: 0 });
  assert.equal(input.joy.active, false);
});

test('backgrounding clears touch-camera ownership even without touchend', (t) => {
  const { input, doc, canvas, zone } = setup(t);
  zone.dispatch('touchstart', { changedTouches: [touch(1, 65, 20)] });
  canvas.dispatch('touchstart', { changedTouches: [touch(2, 200, 200)] });
  canvas.dispatch('touchmove', { changedTouches: [touch(2, 230, 210)] });
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  canvas.dispatch('touchmove', { changedTouches: [touch(2, 300, 250)] });
  assert.deepEqual(input.moveVector(), { x: 0, y: 0, moving: false });
  assert.deepEqual(input.consumeCamDrag(), { dx: 0, dy: 0 });
  doc.hidden = false;
  canvas.dispatch('touchstart', { changedTouches: [touch(3, 100, 100)] });
  canvas.dispatch('touchmove', { changedTouches: [touch(3, 110, 105)] });
  assert.deepEqual(input.consumeCamDrag(), { dx: 10, dy: 5 });
});

test('disabling input clears held controls and ignores new gameplay gestures', (t) => {
  const { input, win, canvas, zone } = setup(t);
  win.dispatch('keydown', { code: 'KeyW' });
  zone.dispatch('touchstart', { changedTouches: [touch(1, 110, 65)] });
  input.setEnabled(false);
  win.dispatch('keydown', { code: 'KeyD' });
  zone.dispatch('touchstart', { changedTouches: [touch(2, 110, 65)] });
  canvas.dispatch('mousedown', { button: 0, clientX: 100, clientY: 100 });
  win.dispatch('mousemove', { clientX: 200, clientY: 200 });
  assert.deepEqual(input.moveVector(), { x: 0, y: 0, moving: false });
  assert.deepEqual(input.consumeCamDrag(), { dx: 0, dy: 0 });
  input.setEnabled(true);
  assert.deepEqual(input.moveVector(), { x: 0, y: 0, moving: false });
  win.dispatch('keydown', { code: 'KeyW' });
  assert.equal(input.moveVector().y, 1);
});
