// World-beauty + performance guards: no SVG blur filters in the map (they
// cost frames on iOS), gradient-based region glows, foam, vignette, and the
// responsive/reduced-motion rules the polish brief requires.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mapSvg } from '../src/art/mapScene.js';
import { catchableCreatures } from '../src/game/data/creatures.js';
import { REGIONS } from '../src/map/places.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${root}styles.css`, 'utf8');
const svg = mapSvg({ creatures: catchableCreatures(), caught: new Set(), itemIcons: [] });

test('map uses no SVG filters (blur is frame-costly on phones)', () => {
  assert.doesNotMatch(svg, /<filter/, 'no <filter> in the map svg');
  assert.doesNotMatch(svg, /filter="url\(#/, 'no filter= references');
});

test('region glows are radial gradients tinted per region', () => {
  for (const [id, r] of Object.entries(REGIONS)) {
    assert.ok(svg.includes(`id="g-glow-${id}"`), `gradient for region ${id}`);
    assert.ok(svg.includes(`fill="url(#g-glow-${id})"`), `glow uses gradient for ${id}`);
    assert.ok(svg.includes(r.tint), `gradient tinted ${r.tint}`);
  }
});

test('atmosphere: shoreline foam + vignette + aurora + moon', () => {
  assert.match(svg, /class="island-foam"/);
  assert.match(svg, /id="g-vignette"/);
  assert.match(svg, /class="atm-aurora"/);
  assert.match(svg, /g-moon/);
});

test('css: no backdrop blur on overlays; notation highlight without filter', () => {
  const ov = css.match(/\.overlay\s*\{([^}]*)\}/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(ov, /backdrop-filter/);
  assert.ok(css.includes('.notation .nev.lit .head { stroke-width: 2.5; }'));
  assert.ok(css.includes('#world-map .island-foam'));
});

test('css: wide-screen iPad layout and 320px phone layout exist', () => {
  assert.match(css, /@media \(min-width: 900px\)/);
  assert.match(css, /@media \(max-width: 360px\)/);
});

test('css: reduced-motion covers the whole map view, not just art', () => {
  const m = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/);
  assert.ok(m);
  assert.match(m[1], /#map-view \*/);
  assert.match(m[1], /#place-card/);
  assert.match(m[1], /scroll-behavior:\s*auto/);
});
