// Settlement presentation guards: garden tiles must be real, comfortably
// tappable targets (>= ~44 px tall at the rendered size), the viewBox must
// cover every tile, and nearest-cell selection must pick the right tile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TW, TH, VB, tileCenter, tilePoly, nearestCell } from '../src/shell/settlementView.js';
import { GRID } from '../src/game/settlement.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${root}styles.css`, 'utf8');

test('tile geometry gives comfortable touch targets at the rendered size', () => {
  assert.ok(TW >= 88, `tile width ${TW} should be >= 88 svg px (renders >= 88 css px)`);
  assert.ok(TH >= 44, `tile height ${TH} must be >= 44 px — the reported 52x26 defect`);
});

test('the settlement svg renders at its viewBox size (min-width), not shrunk', () => {
  const m = css.match(/\.st-svg\s*\{([^}]*)\}/);
  assert.ok(m, '.st-svg rule exists');
  assert.match(m[1], /min-width:\s*740px/, 'svg keeps >= 740 css px so tiles stay ~96x48');
  const sc = css.match(/\.st-scene\s*\{([^}]*)\}/);
  assert.match(sc[1], /overflow:\s*auto/, 'scene pans instead of shrinking');
});

test('viewBox covers every tile polygon and the fence corners', () => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      for (const pt of tilePoly(c, r).split(' ')) {
        const [x, y] = pt.split(',').map(Number);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  assert.ok(minX >= VB.x && maxX <= VB.x + VB.w, `tiles x [${minX},${maxX}] inside viewBox [${VB.x},${VB.x + VB.w}]`);
  assert.ok(minY >= VB.y && maxY <= VB.y + VB.h, `tiles y [${minY},${maxY}] inside viewBox [${VB.y},${VB.y + VB.h}]`);
});

test('tile polygons are diamonds centred on tileCenter', () => {
  const { x, y } = tileCenter(3, 2);
  const pts = tilePoly(3, 2).split(' ').map((p) => p.split(',').map(Number));
  assert.equal(pts.length, 4);
  const cx = pts.reduce((s, p) => s + p[0], 0) / 4;
  const cy = pts.reduce((s, p) => s + p[1], 0) / 4;
  assert.ok(Math.abs(cx - x) < 1e-6 && Math.abs(cy - y) < 1e-6);
  // width = TW, height = TH
  assert.ok(Math.abs(pts[1][0] - pts[3][0] - TW) < 1e-6);
  assert.ok(Math.abs(pts[2][1] - pts[0][1] - TH) < 1e-6);
});

test('nearestCell picks the exact cell at a centre and the nearer cell between centres', () => {
  const a = tileCenter(2, 2), b = tileCenter(3, 2);
  assert.deepEqual(nearestCell(a.x, a.y), { c: 2, r: 2 });
  const mid = { x: (a.x + b.x) / 2 + 6, y: (a.y + b.y) / 2 }; // slightly toward b
  assert.deepEqual(nearestCell(mid.x, mid.y), { c: 3, r: 2 });
});

test('nearestCell returns null when the tap is far from any tile', () => {
  assert.equal(nearestCell(VB.x + 5, VB.y + 5), null);
  assert.equal(nearestCell(tileCenter(0, 0).x, tileCenter(0, 0).y + 500), null);
});
