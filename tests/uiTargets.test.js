// Regression guard for mobile usability: parses styles.css / index.html and
// asserts the touch-target sizes, readability rules and portrait/landscape
// layout rules that Jason's playtest depends on. CSS-only changes can't be
// caught by logic tests, so this pins them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${root}styles.css`, 'utf8').replace(/\r\n/g, '\n');
const html = readFileSync(`${root}index.html`, 'utf8').replace(/\r\n/g, '\n');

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
  assert.ok(px(block('.dock-btn'), 'min-height') >= 44, 'dock buttons');
  assert.ok(px(block('.sta-play'), 'min-height') >= 44 && px(block('.sta-hear'), 'min-height') >= 44, 'station buttons');
  assert.ok(px(block('.mode-chip'), 'min-height') >= 44, 'mode chips');
  assert.ok(px(block('.back-btn'), 'min-height') >= 44, 'zone back button');
  assert.ok(px(block('.al-item'), 'min-height') >= 44, 'all-activities rows');
  assert.ok(px(block('.continue-btn'), 'min-height') >= 44, 'continue');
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

test('toasts sit under the top bar, clear of the dock and activity buttons', () => {
  const t = block('#toast-area');
  assert.match(t, /top:\s*calc\(var\(--top\)/);
  assert.doesNotMatch(t, /bottom:/);
});

test('short landscape phones: panels use nearly full height and the dock becomes a side rail', () => {
  const m = css.match(/@media \(max-height: 520px\) and \(orientation: landscape\) \{([\s\S]*?)\n\}/);
  assert.ok(m, 'landscape media query exists');
  assert.ok(/\.panel\s*\{[^}]*max-height:\s*9[0-9]vh/.test(m[1]));
  const rail = css.match(/@media \(orientation: landscape\) and \(max-height: 520px\) \{([\s\S]*?)\n\}/);
  assert.ok(rail && /--rail:\s*calc\(86px/.test(rail[1]), 'dock turns into a left rail');
  assert.ok(/\.park-grid\s*\{[^}]*repeat\(6, 1fr\)/.test(css), 'all six park entrances fit one landscape row');
});

test('index.html: safe-area viewport that lets players zoom (accessibility)', () => {
  const vp = html.match(/name="viewport" content="([^"]+)"/)[1];
  assert.match(vp, /viewport-fit=cover/);
  assert.doesNotMatch(vp, /maximum-scale/);
  assert.doesNotMatch(vp, /user-scalable\s*=\s*(no|0)/);
});

test('zoom is allowed on menus and reading screens, never on gameplay surfaces', () => {
  const rule = (sel) => {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // the selector's base rule that sets touch-action (media-query overrides only resize)
    const all = [...css.matchAll(new RegExp('(^|\\n)' + esc + '\\s*\\{([^}]*)\\}', 'g'))];
    assert.ok(all.length, sel + ' rule exists');
    const values = all.map((m) => m[2].match(/touch-action:\s*([^;]+);/)).filter(Boolean).map((t) => t[1].trim());
    assert.equal(values.length, 1, sel + ' sets touch-action exactly once');
    return values[0];
  };
  assert.equal(rule('html, body'), 'manipulation');
  assert.equal(rule('.panel > div:not(.panel-header)'), 'pan-y pinch-zoom');
  assert.equal(rule('.challenge-panel > div:not(.panel-header), .game-panel > div:not(.panel-header)'), 'pan-y');
  assert.equal(rule('.piano'), 'pan-x');
  assert.equal(rule('.game-pad'), 'none');
  assert.equal(rule('.tap-pad'), 'pan-y');
  assert.equal(rule('.w-canvas'), 'none');
  assert.match(rule('#world-view'), /^none$/);
  // Double-tap zoom stays off on controls (WCAG 1.4.4, GREV PL-12).
  assert.match(css, /button, \.ch-btn, \.file-btn \{ touch-action: manipulation; \}/);
});

test('circle of fifths wheel is large enough on a phone', () => {
  const m = block('.cof').match(/width:\s*min\((\d+)px,\s*(\d+)vw\)/);
  assert.ok(m && Number(m[2]) >= 90, 'wheel uses at least 90vw on phones');
});
