// Regression guard for mobile usability: parses styles.css / index.html and
// asserts the touch-target sizes, readability rules and portrait/landscape
// layout rules that Jason's playtest depends on. CSS-only changes can't be
// caught by logic tests, so this pins them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${root}styles.css`, 'utf8');
const html = readFileSync(`${root}index.html`, 'utf8');

function block(selector) {
  // match the selector only at a rule boundary (avoids .ws-quest matching .ws-quests)
  const re = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[,{]`);
  const m = css.match(re);
  assert.ok(m, `selector missing from styles.css: ${selector}`);
  const open = css.indexOf('{', m.index);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}
function px(body, prop) {
  const m = body.match(new RegExp(`${prop}\\s*:\\s*([\\d.]+)px`));
  return m ? Number(m[1]) : null;
}
function has(body, prop, valueRe) {
  return new RegExp(`${prop}\\s*:\\s*${valueRe}`).test(body);
}

test('core touch targets are at least 44px (48 for HUD buttons)', () => {
  assert.ok(px(block('.hud-btn'), 'width') >= 48);
  assert.ok(px(block('.close-btn'), 'width') >= 44 && px(block('.close-btn'), 'height') >= 44);
  assert.ok(px(block('.ws-op'), 'min-width') >= 44 && px(block('.ws-op'), 'min-height') >= 44);
  assert.ok(px(block('.ws-quest'), 'min-height') >= 44);
  assert.ok(px(block('.cof-key.inner'), 'min-width') >= 44);
  assert.ok(px(block('.cof-key.outer'), 'min-width') >= 44);
  assert.ok(px(block('.place-pin .pin-hit'), 'width') >= 64 && px(block('.place-pin .pin-hit'), 'height') >= 64, 'map places are big targets');
  assert.ok(px(block('#place-card .pc-action'), 'min-height') >= 44);
  assert.ok(px(block('.st-back'), 'min-height') >= 44);
  assert.ok(has(block('.st-actions button'), 'min-height', '44px'));
  assert.ok(px(block('.st-item'), 'min-height') >= 44 && px(block('.st-item'), 'width') >= 44);
});

test('form controls are thumb-sized', () => {
  const sel = block('.key-picker select');
  assert.ok(px(sel, 'font-size') >= 16, 'select font readable');
  assert.match(sel, /padding:\s*10px/, 'select padding tall enough');
  assert.ok(px(block('.reader-toggle input'), 'width') >= 24);
});

test('notation and staff stay readable on narrow screens (scroll, not shrink)', () => {
  assert.ok(has(block('.notation'), 'overflow-x', 'auto'));
  assert.equal(px(block('.notation svg'), 'min-width'), null, 'no fixed floor: it hid half a bar at 320 px');
  assert.ok(has(block('.staff-view'), 'overflow-x', 'auto'));
  assert.equal(px(block('.staff-view svg'), 'min-width'), null, 'no fixed floor: it hid the Workshop result chord at 320 px');
  assert.ok(/#theory-body > \*[^{]*\{[^}]*flex-shrink:\s*0/.test(css), 'panel sections never collapse');
});

test('piano strip scrolls instead of shrinking keys', () => {
  assert.ok(has(block('.piano'), 'overflow-x', 'auto'));
});

test('portrait phones: toasts clear the place card', () => {
  const m = css.match(/@media[^{]*orientation:\s*portrait[^{]*\{([\s\S]*?)\n\}/);
  assert.ok(m, 'portrait media query exists');
  assert.ok(/#toast-area\s*\{[^}]*bottom:\s*calc\(2[4-9]\dpx/.test(m[1]), 'toast-area raised above the place card in portrait');
});

test('short landscape phones: panels use nearly full height, chrome is tightened', () => {
  const m = css.match(/@media[^{]*orientation:\s*landscape[^{]*\{([\s\S]*?)\n\}/);
  assert.ok(m, 'landscape media query exists');
  assert.ok(/\.panel\s*\{[^}]*max-height:\s*9[0-9]vh/.test(m[1]));
  assert.ok(/#toast-area\s*\{[^}]*bottom:/.test(m[1]));
  const card = css.match(/@media \(orientation: landscape\) and \(max-height: 520px\) \{([\s\S]*?)\n\}/);
  assert.ok(card && /#place-card\s*\{[^}]*right:/.test(card[1]), 'landscape place card moves to the side');
});

test('index.html: iOS viewport locked with safe-area support, no pinch zoom', () => {
  const vp = html.match(/name="viewport" content="([^"]+)"/)[1];
  assert.match(vp, /viewport-fit=cover/);
  assert.match(vp, /maximum-scale=1/);
  assert.match(vp, /user-scalable=no/);
});

test('circle of fifths wheel is large enough on a phone', () => {
  const m = block('.cof').match(/width:\s*min\((\d+)px,\s*(\d+)vw\)/);
  assert.ok(m && Number(m[2]) >= 90, 'wheel uses at least 90vw on phones');
});
