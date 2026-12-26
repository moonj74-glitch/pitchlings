// The code check of December 26, 2026: what can be tested without a page. Claude, Opus 5.6 (claude-opus-5-6).
// The games themselves are played by e2e/code-check.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startChallenge } from '../src/game/challenges.js';
import { defaultState } from '../src/core/storage.js';
import { difficultyLevel } from '../src/game/stats.js';
import { createPortraits } from '../src/world/portraits.js';
import { creatureById } from '../src/game/data/creatures.js';
import { installDom, installClock } from './helpers/challengeDom.js';

const root = fileURLToPath(new URL('..', import.meta.url));

test('Rhythm, which has no answer time, can reach levels 4 and 5', () => {
  const s = defaultState(), set = (type, correct, ms) => { s.stats[type] = { rounds: 100, correct, assisted: 0, attempts: 0, successes: 0, totalResponseMs: ms }; };
  set('rhythm', 100, 0); assert.equal(difficultyLevel(s, 'rhythm'), 5);
  set('rhythm', 87, 0); assert.equal(difficultyLevel(s, 'rhythm'), 4);
  set('rhythm', 76, 0); assert.equal(difficultyLevel(s, 'rhythm'), 3);
  set('noteId', 100, 700000); assert.equal(difficultyLevel(s, 'noteId'), 3, 'slow answers still count where there is a time');
});

function rhythm(t, level) {
  const doc = installDom(t), clock = installClock(t); t.mock.method(Math, 'random', () => 0);
  const state = defaultState(); if (level >= 3) state.stats.rhythm = { rounds: 100, correct: 76, assisted: 0, attempts: 0, successes: 0, totalResponseMs: 0 };
  const ticks = [];
  const engine = { now: () => clock.now() / 1000, perfTimeFor: (x) => x * 1000, stopAll() {}, playNote: () => clock.now() / 1000, playTick(o) { const at = clock.now() / 1000 + o.when; ticks.push(at * 1000); return at; } };
  startChallenge({ id: 'rhythm', emoji: '🎵', name: 'Test creature', challenge: { type: 'rhythm', rounds: 2 } }, { engine, state, save() {}, toast() {}, allSpeciesCount: () => 4, setFrozen() {}, onChallengeStart() {}, async ensureMic() {}, stopMic() {} });
  doc.cleanups.push(() => doc.getElementById('ch-close').onclick?.());
  return { doc, body: doc.getElementById('ch-body'), clock, state, ticks };
}
const until = (clock, ms) => clock.tick(Math.max(0, ms - clock.now()));

test('Rhythm Tap-Back can be played with the keyboard', (t) => {
  const { body, clock, state } = rhythm(t, 1);
  body.querySelector('.play-btn').click(); const pad = body.querySelector('.tap-pad');
  assert.equal(pad.tabIndex, 0); assert.equal(pad.getAttribute('role'), 'button');
  while (!/Your turn/.test(pad.textContent)) clock.tick(50);
  pad.dispatch('keydown', { key: ' ', repeat: true }); pad.dispatch('keydown', { key: 'a' });
  const dots = body.querySelector('.beat-dots').children, lit = () => dots.filter((d) => d.classList.contains('lit')).length;
  assert.equal(lit(), 0, 'a held key or another key is no tap');
  pad.dispatch('keydown', { key: ' ' }); clock.tick(200); pad.dispatch('keydown', { key: 'Enter' });
  assert.equal(lit(), 2); assert.equal(state.stats.rhythm.rounds, 0);
});

test('a steady-beat round takes a first tap a little before the first tick', (t) => {
  const { body, clock, state, ticks } = rhythm(t, 3);
  const asks = () => body.querySelector('.ch-instructions')?.innerHTML ?? '';
  // round 1 is a tap-back round; let its time run out, then play round 2
  body.querySelector('.play-btn').click();
  for (let i = 0; i < 600 && !/Tap in time/.test(asks()); i++) { clock.tick(100); body.querySelectorAll('.ch-btn').concat(body.querySelectorAll('button')).find((b) => /Next|Continue/.test(b.textContent))?.click(); }
  assert.match(asks(), /Tap in time/); const before = state.stats.rhythm.rounds; ticks.length = 0;
  body.querySelector('.play-btn').click(); const beats = ticks.slice(4); assert.equal(beats.length, 8); const pad = body.querySelector('.tap-pad');
  for (const at of beats) { until(clock, at - 30); pad.dispatch('pointerdown', { timeStamp: clock.now() }); }
  clock.tick(5000); assert.equal(state.stats.rhythm.rounds, before + 1); assert.equal(state.stats.rhythm.correct, 77, 'all eight taps were heard and the round is won');
});

test('a creature picture asked for while the 3D is away is not kept as a blank', () => {
  let lost = true, drawn = 0;
  const maker = createPortraits({ getContext: () => ({ isContextLost: () => lost }), getRenderTarget() { drawn++; throw new Error('test stops here'); } });
  assert.equal(maker.get(creatureById('octave')), null); assert.equal(drawn, 0); lost = false;
  const warn = console.warn; console.warn = () => {}; try { maker.get(creatureById('octave')); } finally { console.warn = warn; }
  assert.equal(drawn, 1, 'it is tried again once the 3D is back');
});

test('the server says a phone can open it only when it can', async () => {
  const said = (env) => new Promise((ok) => { const p = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, HOST: '', PORT: '0', ...env } }); let s = ''; p.stdout.on('data', (d) => { s += d; if (/Open http/.test(s)) { p.kill(); ok(s); } }); });
  assert.doesNotMatch(await said({}), /LAN IP/); assert.match(await said({}), /HOST=0\.0\.0\.0/); assert.match(await said({ HOST: '0.0.0.0' }), /LAN IP/);
});

test('asking for a browser script that does not exist is an error, not "All 0 passed"', () => {
  const r = spawnSync(process.execPath, ['e2e/run.mjs', 'nosuchscript'], { cwd: root, encoding: 'utf8', timeout: 60000 });
  assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /nosuchscript/);
});

test('the page itself counts for the version of the offline copy', () => {
  const src = readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.match(src, /name: 'pitchlings-offline',[\s\S]{0,60}enforce: 'post'/); // built and read by e2e/code-check.cjs too
});
