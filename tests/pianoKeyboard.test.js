// PL-5 (Round 5 medium, Claude Code PC seat): with no microphone, none of the 24 keys of the practice piano
// could take focus or had a role, so it could not be played from the keyboard. Checked on the page source;
// a browser run (e2e) is the real check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/ui/ui.js', import.meta.url), 'utf8');
const piano = src.slice(src.indexOf('renderPiano(container'), src.indexOf('renderPiano(container') + 2000);

test('PL-5: every practice-piano key can take focus, is a button and plays on Enter or Space', () => {
  assert.match(piano, /key\.tabIndex = 0/);
  assert.match(piano, /setAttribute\('role', 'button'\)/);
  assert.match(piano, /setAttribute\('aria-label', keyLabel\(midi\)\)/);
  assert.match(piano, /e\.key !== 'Enter' && e\.key !== ' '/);
});

const composer = readFileSync(new URL('../src/park/composer.js', import.meta.url), 'utf8');
const overlays = readFileSync(new URL('../src/shell/overlays.js', import.meta.url), 'utf8');

test('PL-6: after a note is toggled the keyboard stays on that note', () => {
  assert.match(composer, /\.cmp-cell\[data-step="\$\{step\}"\]\[data-row="\$\{row\}"\]`\)\?\.focus/);
});

test('PL-7: Composer notes are plain toggle buttons; Escape closes the microphone box', () => {
  assert.doesNotMatch(composer, /'gridcell'/);
  assert.match(overlays, /\.close-btn, \[data-escape\]/);
  assert.match(src, /id="mic-close" data-escape/);
});
