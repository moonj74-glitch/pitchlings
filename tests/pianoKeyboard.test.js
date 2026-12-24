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
