// DOM-mock flow test: the rhythm challenge renders notation and highlights the
// notated notes in sync with playback; taps light their answered note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startChallenge } from '../src/game/challenges.js';
import { defaultState } from '../src/core/storage.js';
import { installDom, installClock } from './helpers/challengeDom.js';

function setup(t, { level3 = false } = {}) {
  const doc = installDom(t);
  const clock = installClock(t);
  t.mock.method(Math, 'random', () => 0);
  const state = defaultState();
  if (level3) {
    // Force difficulty level >= 3 so rests appear and steadyMode may trigger on round 2.
    Object.assign(state.stats.rhythm, { rounds: 10, correct: 9, attempts: 3, successes: 3, totalResponseMs: 10000, streak: 5, bestStreak: 5, assisted: 0 });
  }
  const calls = { ticks: 0 };
  const engine = {
    now: () => clock.now() / 1000,
    perfTimeFor: (time) => time * 1000,
    stopAll() {},
    playNote() { return 0; },
    playTick(options) { calls.ticks++; return clock.now() / 1000 + (options.when ?? 0); },
  };
  const ctx = {
    engine, state, save() {}, toast() {}, allSpeciesCount: () => 4,
    setFrozen() {}, async ensureMic() { return null; }, stopMic() {},
  };
  startChallenge({ id: 'rhythm', emoji: '🥁', name: 'Staccato', challenge: { type: 'rhythm', rounds: 1 } }, ctx);
  doc.cleanups.push(() => doc.getElementById('ch-close').onclick?.());
  return { doc, body: doc.getElementById('ch-body'), state, clock, calls };
}

test('rhythm challenge shows a notation staff with the time signature and note ids', (t) => {
  const { body } = setup(t);
  const notation = body.querySelector('.notation');
  assert.ok(notation, 'notation container present');
  assert.match(notation.innerHTML, /<svg/);
  assert.match(notation.innerHTML, /4\/4|&gt;4</);
  assert.match(notation.innerHTML, /timing only/); // rhythm-vs-pitch clarification
  assert.ok(notation.innerHTML.includes('id="nev-0"'));
});

test('notation highlights each note in sync with playback', (t) => {
  const { body, clock } = setup(t);
  body.querySelector('.play-btn').click();
  const notation = body.querySelector('.notation');
  assert.equal(notation.litCount, 0);
  clock.tick(6000); // count-in (4 beats @92bpm ≈ 2.6s) + one 4-beat measure
  // level 1, Math.random -> 0: pattern [1,1,1,1] => 4 notes
  assert.equal(notation.litCount, 4, 'all 4 notated notes lit during playback');
  assert.ok(notation.querySelector('#nev-3').classList.contains('lit'));
});

test('tapping back lights the notated note being answered', (t) => {
  const { body, clock } = setup(t);
  body.querySelector('.play-btn').click();
  clock.tick(6000);
  const pad = body.querySelector('.tap-pad');
  assert.match(pad.textContent, /Your turn/);
  pad.dispatch('pointerdown');
  const notation = body.querySelector('.notation');
  assert.ok(notation.querySelector('#nev-0').classList.contains('tapped'));
});

test('higher-level round notates the original pattern and lights every click exactly once', (t) => {
  const { body, clock, state } = setup(t, { level3: true });
  const roundsBefore = state.stats.rhythm.rounds;
  const notation = body.querySelector('.notation');
  body.querySelector('.play-btn').click();
  clock.tick(9000);
  const noteIds = [...notation.innerHTML.matchAll(/id="nev-(\d+)"/g)].length;
  assert.ok(noteIds >= 2);
  assert.ok(!/id="rev-/.test(notation.innerHTML), 'click patterns have no invented rests');
  assert.equal(notation.litCount, noteIds, 'every played note lit exactly once');
  assert.match(body.querySelector('.tap-pad').textContent, new RegExp(`\\(${noteIds} taps\\)`));
  assert.ok(state.stats.rhythm.rounds - roundsBefore <= 1, 'at most one round scored');
});

test('highlights follow the audio clock, not the queueing time', (t) => {
  const { body, clock, doc } = setup(t);
  const notation = body.querySelector('.notation');
  body.querySelector('.play-btn').click();
  // level 1 @ 92 BPM: first pattern click at 0.4 + 4 beats = 3.009 s
  clock.tick(2990);
  assert.equal(notation.litCount, 0, 'not lit before its click');
  clock.tick(40);
  assert.equal(notation.litCount, 1, 'lit when the first click sounds');
});

test('closing mid-playback stops pending highlights and scoring', (t) => {
  const { body, clock, doc, state } = setup(t);
  const notation = body.querySelector('.notation');
  body.querySelector('.play-btn').click();
  clock.tick(3100);
  const lit = notation.litCount;
  doc.getElementById('ch-close').onclick();
  clock.tick(20000);
  assert.equal(notation.litCount, lit);
  assert.equal(state.stats.rhythm.rounds, 0);
});
