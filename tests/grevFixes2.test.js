// GREV v2 fixes (outside review "GREV PL REV Zai - Pitchlings"): a second open
// tab stops this one saving, the microphone dialog's ✖, the build's
// Content-Security-Policy, the noscript message and one theme colour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY, DAMAGED_PREFIX, defaultState } from '../src/core/storage.js';
import { BEFORE_RESTORE_KEY } from '../src/park/backup.js';
import { otherTabChangedSave } from '../src/park/saveSafety.js';
import { CSP, addCsp } from '../scripts/csp.mjs';
import { UI } from '../src/ui/ui.js';
import { installDom, installClock, fakeTracker } from './helpers/challengeDom.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(`${root}index.html`, 'utf8').replace(/\r\n/g, '\n');
const main = readFileSync(`${root}src/main.js`, 'utf8').replace(/\r\n/g, '\n');

// ---------- Z.ai #4: two open tabs ----------
test('another tab writing or clearing the save is noticed', () => {
  assert.equal(otherTabChangedSave({ key: SAVE_KEY, oldValue: '{"a":1}', newValue: '{"a":2}' }, SAVE_KEY), true);
  assert.equal(otherTabChangedSave({ key: SAVE_KEY, oldValue: null, newValue: '{"a":2}' }, SAVE_KEY), true, 'first save from the other tab');
  assert.equal(otherTabChangedSave({ key: SAVE_KEY, oldValue: '{"a":1}', newValue: null }, SAVE_KEY), true, 'save removed (reset)');
  assert.equal(otherTabChangedSave({ key: null, oldValue: null, newValue: null }, SAVE_KEY), true, 'all storage cleared');
});

test('other keys and unchanged values are ignored', () => {
  assert.equal(otherTabChangedSave({ key: `${DAMAGED_PREFIX}5`, oldValue: null, newValue: 'x' }, SAVE_KEY), false);
  assert.equal(otherTabChangedSave({ key: BEFORE_RESTORE_KEY, oldValue: null, newValue: 'x' }, SAVE_KEY), false);
  assert.equal(otherTabChangedSave({ key: 'someone.else', oldValue: null, newValue: 'x' }, SAVE_KEY), false);
  assert.equal(otherTabChangedSave({ key: SAVE_KEY, oldValue: 'same', newValue: 'same' }, SAVE_KEY), false);
  assert.equal(otherTabChangedSave(null, SAVE_KEY), false);
  assert.equal(otherTabChangedSave({ key: SAVE_KEY, oldValue: 'a', newValue: 'b' }), true, 'default key is the save key');
});

test('main.js stops saving after another tab saves, and warns only once Play is pressed', () => {
  assert.match(main, /window\.addEventListener\('storage'/);
  assert.match(main, /if \(savesFrozen \|\| keepDamagedSave \|\| otherTabSaved\) return false;/, 'and never reports a save that was not made');
  assert.match(main, /if \(!ok && started && !warnedAboutSave\)/, 'the unavailable-save toast is not spent on the hidden title screen');
  assert.match(main, /function openSettings\(\) \{\n  closeAllSheets\(\);\n  warnedAboutSave = false;/, 'Settings re-arms the warning');
  assert.match(main, /if \(otherTabSaved\) showOtherTabNotice\(\);/, 'shown after Play if it happened on the title screen');
  // No new field was added for this (composerDraft is the Composer's own, PL-2).
  assert.deepEqual(Object.keys(defaultState()).sort(), ['achievements', 'collection', 'composerDraft', 'compositions', 'createdAt', 'games', 'inventory',
    'jam', 'location', 'park', 'placed', 'playTimeMs', 'resources', 'seenIntro', 'settings', 'stats', 'theory', 'version', 'world']);
});

// ---------- Z.ai #9, #12 ----------
test('walkTo opens the activity when there is no 3D world; closeAllSheets closes the mic dialog', () => {
  assert.match(main, /function walkTo\(activityId\) \{\n  if \(!world\) \{ launch\(activityId\); return; \}/);
  assert.match(main, /function closeAllSheets\(\) \{[\s\S]*?ui\.closeMicDialog\(\);\n\}/);
});

// ---------- Z.ai #2: the microphone dialog has a ✖ ----------
test('index.html gives the microphone dialog a header close button', () => {
  const mic = html.slice(html.indexOf('id="mic-overlay"'), html.indexOf('id="mic-body"'));
  assert.match(mic, /<button class="close-btn" id="mic-dialog-close" aria-label="Close">/);
});

test('the ✖ closes the microphone dialog and stops the microphone', async (t) => {
  const doc = installDom(t);
  installClock(t);
  const trackers = [];
  const ui = new UI({
    state: defaultState(), engine: { playNote() {} }, save() {}, toast() {},
    toggleBuild() {}, resetCamera() {}, toggleSound() {}, playCreatureDemo() {},
    createMicTracker() { const tr = fakeTracker(); trackers.push(tr); return tr; },
  });
  doc.cleanups.push(() => ui.stopMic());
  ui.showMicDialog();
  await ui.enableMic(doc.getElementById('mic-body'));
  assert.equal(trackers[0].active, true);
  doc.getElementById('mic-dialog-close').click();
  assert.equal(doc.getElementById('mic-overlay').classList.contains('hidden'), true);
  assert.equal(trackers[0].active, false);
  assert.equal(ui.micStatus, 'off');
  doc.getElementById('mic-dialog-close').click(); // a second close is harmless
  assert.equal(ui.micStatus, 'off');
});

// ---------- Z.ai #5: Content-Security-Policy on the built page ----------
test('the policy allows only this site, plus blob: for the worklet and data: for icons', () => {
  assert.doesNotMatch(CSP, /https?:|\*/, 'nothing from another site');
  assert.match(CSP, /default-src 'self'/);
  assert.match(CSP, /script-src 'self' blob:(;|$)/, 'no unsafe-inline or unsafe-eval for scripts');
  assert.match(CSP, /img-src 'self' data: blob:/);
  assert.match(CSP, /object-src 'none'/);
});

test('addCsp puts the meta right after charset, once', () => {
  const once = addCsp(html);
  assert.ok(once.indexOf('Content-Security-Policy') > once.indexOf('<meta charset="UTF-8" />'));
  assert.ok(once.indexOf('Content-Security-Policy') < once.indexOf('<link rel="stylesheet"'), 'before the styles');
  assert.equal(addCsp(once), once, 'never added twice');
  assert.equal(once.split('Content-Security-Policy').length, 2);
});

test('the page has nothing the policy would block: no inline scripts or inline event handlers', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+=["']/i);
  assert.doesNotMatch(html, /(src|href)="https?:/);
});

// ---------- Z.ai #8, #6 ----------
test('a noscript message on the title screen, and one theme colour', () => {
  assert.match(html, /<noscript>[\s\S]*Pitchlings needs JavaScript[\s\S]*<\/noscript>/);
  const page = html.match(/<meta name="theme-color" content="([^"]+)"/)[1];
  const manifest = JSON.parse(readFileSync(`${root}public/manifest.webmanifest`, 'utf8').replace(/\r\n/g, '\n'));
  assert.equal(manifest.theme_color, page);
});
