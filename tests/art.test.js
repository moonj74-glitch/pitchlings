// Art/shell presentation guards: creature illustrations, celebration burst,
// map composition, and the CSS that drives creature personality animations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { creatureSvg, creaturePortrait } from '../src/art/creatures.js';
import { mapSvg, bridges } from '../src/art/mapScene.js';
import { newlyCaughtIds } from '../src/shell/mapView.js';
import { catchableCreatures } from '../src/game/data/creatures.js';
import { PLACES, REGIONS } from '../src/map/places.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${root}styles.css`, 'utf8');
const creatures = catchableCreatures();
const arpeggio = creatures.find((c) => c.id === 'arpeggio');

test('creatureSvg: moods and celebration flag', () => {
  const awake = creatureSvg(arpeggio, { mood: 'awake' });
  assert.match(awake, /class="creature cr-arpeggio awake"/);
  assert.doesNotMatch(awake, /cr-burst/);
  const shy = creatureSvg(arpeggio, { mood: 'shy' });
  assert.match(shy, /shy/);
  assert.match(shy, /cr-zzz/, 'sleeping creatures get zzz');
  const fest = creatureSvg(arpeggio, { mood: 'awake', celebrate: true });
  assert.match(fest, /celebrate/);
  assert.match(fest, /cr-burst/, 'celebration adds the burst ring');
});

test('creaturePortrait wraps the illustration with an accessible label', () => {
  const p = creaturePortrait(arpeggio, 'awake');
  assert.match(p, /<svg[^>]*class="creature-portrait"/);
  assert.match(p, /aria-label="Arpeggio"/);
});

test('mapSvg: every place gets a landmark group, plus avatar, bridges, labels', () => {
  const svg = mapSvg({ creatures, caught: new Set(), itemIcons: [] });
  assert.match(svg, /<svg id="world-map"/);
  for (const p of PLACES) assert.ok(svg.includes(`data-place="${p.id}"`), `landmark for ${p.id}`);
  assert.match(svg, /id="map-avatar"/);
  assert.ok(bridges().length >= 1, 'at least one bridge over the river');
  assert.ok((svg.match(/class="bridge"/g) ?? []).length >= 1);
  for (const r of Object.values(REGIONS)) assert.ok(svg.includes(r.name), `region label ${r.name}`);
});

test('mapSvg: celebrate set marks exactly those creatures', () => {
  const svg = mapSvg({ creatures, caught: new Set(['arpeggio']), celebrate: new Set(['arpeggio']) });
  assert.match(svg, /cr-arpeggio awake celebrate/);
  assert.doesNotMatch(svg, /cr-staccato awake celebrate/);
});

test('newlyCaughtIds: only new ids, order preserved', () => {
  assert.deepEqual(newlyCaughtIds(new Set(['a']), new Set(['a', 'b', 'c'])), ['b', 'c']);
  assert.deepEqual(newlyCaughtIds(new Set(['a', 'b']), new Set(['a'])), []);
  assert.deepEqual(newlyCaughtIds(new Set(), new Set(['x'])), ['x']);
});

test('styles.css drives each creature personality + celebration + sparkles', () => {
  for (const sel of ['.cr-arpeggio .cr-idle', '.cr-staccato .cr-bounce', '.cr-legato .cr-idle', '.cr-fermata .cr-idle', '.creature.celebrate .cr-idle', '.cr-burst', '.fx-spark']) {
    assert.ok(css.includes(sel), `missing selector ${sel}`);
  }
  for (const kf of ['noteSteps', 'hopBurst', 'glide', 'holdStill', 'celebrate', 'burst', 'spark']) {
    assert.ok(css.includes(`@keyframes ${kf}`), `missing keyframes ${kf}`);
  }
  // animations stay transform/opacity based (mobile performance)
  const kf = (name) => css.slice(css.indexOf(`@keyframes ${name}`), css.indexOf('}', css.indexOf(`@keyframes ${name}`)));
  for (const name of ['noteSteps', 'hopBurst', 'glide', 'holdStill', 'celebrate', 'burst', 'spark', 'bob', 'hop', 'flap', 'blink']) {
    const body = kf(name);
    assert.doesNotMatch(body, /filter|blur|box-shadow|width|height|left|top\s*:/, `${name} animates a layout/paint property`);
  }
});

test('reduced-motion disables map/settlement/creature animation', () => {
  const m = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/);
  assert.ok(m, 'reduced-motion media query exists');
  assert.match(m[1], /#world-map \*/);
  assert.match(m[1], /\.creature \*/);
});
