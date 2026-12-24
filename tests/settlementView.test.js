// Settlement presentation guards: garden tiles must be real, comfortably
// tappable targets (>= ~44 px tall at the rendered size), the viewBox must
// cover every tile, and nearest-cell selection must pick the right tile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TW, TH, VB, tileCenter, tilePoly, nearestCell, isTap, acceptClick } from '../src/shell/settlementView.js';
import { GRID } from '../src/game/settlement.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${root}styles.css`, 'utf8').replace(/\r\n/g, '\n');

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

test('edge and corner tiles (0,0) (6,0) (0,6) (6,6) are selectable by exact and near taps', () => {
  for (const [c, r] of [[0, 0], [GRID - 1, 0], [0, GRID - 1], [GRID - 1, GRID - 1]]) {
    const p = tileCenter(c, r);
    assert.deepEqual(nearestCell(p.x, p.y), { c, r }, `corner ${c},${r} exact`);
    assert.deepEqual(nearestCell(p.x + TW * 0.2, p.y - TH * 0.2), { c, r }, `corner ${c},${r} near`);
  }
  // just outside the corner tile's reach -> null (no accidental neighbour pick)
  const corner = tileCenter(GRID - 1, GRID - 1);
  assert.equal(nearestCell(corner.x + TW * 0.9, corner.y + TH * 0.9), null);
});

test('isTap separates taps from scrolls (garden panning must not place items)', () => {
  const down = { x: 100, y: 200, t: 1000 };
  assert.equal(isTap(down, { x: 104, y: 203, t: 1200 }), true, 'small quick tap');
  assert.equal(isTap(down, { x: 160, y: 260, t: 1300 }), false, 'drag/scroll distance');
  assert.equal(isTap(down, { x: 102, y: 201, t: 2200 }), false, 'too slow (long press)');
  assert.equal(isTap(null, { x: 1, y: 1, t: 1 }), false);
  assert.equal(isTap(down, null), false);
});

test('garden clicks: drags are ignored, but activation without a pointer-down still works (Claude review fix)', () => {
  const down = { x: 100, y: 200, t: 1000 };
  assert.equal(acceptClick(down, { x: 103, y: 202, t: 1100 }), true, 'a tap acts');
  assert.equal(acceptClick(down, { x: 180, y: 200, t: 1100 }), false, 'a pan does not place anything');
  assert.equal(acceptClick(down, { x: 100, y: 200, t: 2000 }), false, 'a long press does not act');
  assert.equal(acceptClick(null, { x: 5, y: 5, t: 9999 }), true, 'VoiceOver / scripted activation is not dropped');
});
