// Piano interaction on phones: keys stay thumb-sized (the strip scrolls
// instead of shrinking); a touch press fires on lift without movement, so a
// scroll swipe never presses a key, and the follow-up click cannot double-fire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers/challengeDom.js';
import { createPiano, keyLabel, MIN_WHITE_KEY_PX } from '../src/ui/piano.js';

function setup(t, opts = {}) {
  installDom(t);
  const pressed = [];
  const piano = createPiano({ lo: 60, hi: 83, onPress: (m) => pressed.push(m), ...opts });
  return { piano, pressed };
}

test('piano keeps a minimum thumb-sized key width and scrolls instead', (t) => {
  const { piano } = setup(t);
  const whites = [...piano.keys.keys()].filter((m) => ![1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)).length;
  assert.equal(whites, 14); // C4..B5 = two octaves
  assert.equal(piano.el.style.minWidth, `${14 * MIN_WHITE_KEY_PX}px`);
  assert.ok(MIN_WHITE_KEY_PX >= 34, 'white keys must be at least ~34px wide');
  // 3-octave piano (Harmony Hall) is even wider but still one key per >= MIN px
  const big = createPiano({ lo: 48, hi: 84, onPress: () => {} });
  const whites3 = [...big.keys.keys()].filter((m) => ![1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)).length;
  assert.equal(big.el.style.minWidth, `${whites3 * MIN_WHITE_KEY_PX}px`);
});

test('touch plays on lift without movement, once; the follow-up click does not double-fire', (t) => {
  const { piano, pressed } = setup(t);
  const key = piano.keys.get(60);
  key.dispatch('pointerdown', { pointerType: 'touch', clientX: 10, clientY: 10 });
  assert.deepEqual(pressed, [], 'nothing yet: this might be the start of a scroll');
  key.dispatch('pointerup', { pointerType: 'touch', clientX: 12, clientY: 11 });
  assert.deepEqual(pressed, [60], 'a tap plays');
  key.dispatch('click'); // synthetic click right after the touch
  assert.deepEqual(pressed, [60], 'no double-fire');
});

test('a swipe that scrolls the strip never presses a key (Claude review fix)', (t) => {
  const { piano, pressed } = setup(t);
  const key = piano.keys.get(62);
  key.dispatch('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 10 });
  key.dispatch('pointerup', { pointerType: 'touch', clientX: 40, clientY: 12 });
  key.dispatch('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 10 });
  key.dispatch('pointercancel', { pointerType: 'touch' });
  key.dispatch('pointerup', { pointerType: 'touch', clientX: 100, clientY: 10 });
  assert.deepEqual(pressed, []);
});

test('mouse path still works via click, and mouse pointerdown does not fire', (t) => {
  const { piano, pressed } = setup(t);
  const key = piano.keys.get(64);
  key.dispatch('pointerdown', { pointerType: 'mouse' });
  assert.deepEqual(pressed, [], 'mouse pointerdown alone does not play');
  key.dispatch("click");
  assert.deepEqual(pressed, [64]);
});

test('key labels are spelled with sharp/flat names and aria labels exist', (t) => {
  const { piano } = setup(t);
  assert.equal(keyLabel(61), 'C♯4 / D♭4');
  assert.equal(keyLabel(60), 'C4');
  const key = piano.keys.get(61);
  assert.equal(key.getAttribute('aria-label'), 'C♯4 / D♭4');
  assert.equal(key.dataset.midi, '61');
});

test('mark() sets pressed state and labels; flash() toggles the animation class', (t) => {
  const { piano } = setup(t);
  piano.mark(new Map([[60, { cls: 'root', label: 'C4' }]]));
  const c = piano.keys.get(60);
  assert.ok(c.classList.contains('on'));
  assert.ok(c.classList.contains('root'));
  assert.equal(c.getAttribute('aria-pressed'), 'true');
  assert.equal(c.firstChild.textContent, 'C4');
  assert.equal(piano.keys.get(62).getAttribute('aria-pressed'), 'false');
  piano.flash(60);
  assert.ok(c.classList.contains('flash'));
});
