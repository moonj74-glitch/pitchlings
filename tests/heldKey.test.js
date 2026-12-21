import test from 'node:test';
import assert from 'node:assert/strict';
import { focusFresh } from '../src/core/heldKey.js';

function button() {
  const on = {}; let focused = null;
  const b = { addEventListener: (t, f) => { (on[t] ??= []).push(f); }, focus: (o) => { focused = o ?? true; } };
  const send = (type, key, repeat = false) => { let stopped = false; on[type]?.forEach((f) => f({ key, repeat, preventDefault() { stopped = true; } })); return stopped; };
  return { b, send, focused: () => focused };
}
for (const key of [' ', 'Enter']) {
  test(`a held ${key === ' ' ? 'Space' : key} does not press the new button; the next press does`, () => {
    const { b, send, focused } = button();
    focusFresh(b, { preventScroll: true });
    assert.deepEqual(focused(), { preventScroll: true });
    assert.equal(send('keydown', key, true), true);
    assert.equal(send('keydown', key, true), true);
    assert.equal(send('keyup', key), true);
    assert.equal(send('keydown', key), false);
    assert.equal(send('keydown', key, true), false);
    assert.equal(send('keyup', key), false);
  });
}
test('letting go without any repeat is not a press; other keys are left alone', () => {
  const { b, send } = button();
  focusFresh(b);
  assert.equal(send('keyup', ' '), true);
  assert.equal(send('keydown', 'Tab', true), false);
  assert.equal(send('keyup', 'Tab'), false);
});
