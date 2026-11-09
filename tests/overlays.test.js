// Dialog focus behaviour for overlays (DOM doubles; not a screen-reader test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topOverlay } from '../src/shell/overlays.js';

const ov = (hidden) => ({ classList: { contains: (c) => c === 'hidden' && hidden } });

test('topOverlay picks the last open overlay, or none', () => {
  const a = ov(false), b = ov(true), c = ov(false);
  assert.equal(topOverlay([a, b, c]), c, 'modal opened over a challenge wins');
  assert.equal(topOverlay([ov(true), ov(true)]), null);
});
