// Focused tests for the reworked note-identification flow: visible answer
// feedback, verdict panel with answer reveal + explicit Next progression,
// guided hint narrowing (12 -> 4 -> 2, always containing the answer), and
// the unaided assessment path (one attempt, no hints, ever).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startChallenge } from '../src/game/challenges.js';
import { defaultState } from '../src/core/storage.js';
import { installDom, installClock } from './helpers/challengeDom.js';

function setup(t, options = {}) {
  const doc = installDom(t);
  const clock = installClock(t);
  t.mock.method(Math, 'random', () => 0); // deterministic: target = C4 (midi 60), octave 4, pc 0
  const state = defaultState();
  const calls = { notes: [] };
  const engine = {
    now: () => clock.now() / 1000,
    perfTimeFor: (time) => time * 1000,
    stopAll() {},
    playNote(midi) { calls.notes.push(midi); return clock.now() / 1000; },
    playTick() { return clock.now() / 1000; },
  };
  const ctx = {
    engine, state, save() {}, toast() {}, allSpeciesCount: () => 4,
    setFrozen() {}, onChallengeStart() {},
    async ensureMic() { return null; }, stopMic() {},
    ...options.ctx,
  };
  const creature = { id: 'noteId', emoji: '🎵', name: 'Test', challenge: { type: 'noteId', rounds: options.rounds ?? 1 } };
  startChallenge(creature, ctx);
  doc.cleanups.push(() => doc.getElementById('ch-close').onclick?.());
  return { doc, body: doc.getElementById('ch-body'), state, clock, calls };
}

const grid = (body) => body.querySelector('.note-grid');
const verdictNext = (body) => body.querySelector('.verdict')?.children.find((c) => c.classList.contains('ch-btn'));
const octRow = (body) => body.querySelector('.octave-row');
const enabledPcs = (body) => grid(body).children.map((b, i) => ({ i, disabled: b.disabled, dimmed: b.classList.contains('dimmed') }));

test('correct answer shows a verdict panel, reveals the target, and records the round at once', (t) => {
  const { body, state } = setup(t);
  grid(body).children[0].click(); // C (correct pc)
  octRow(body).children[0].click(); // Octave 4 (correct)
  assert.equal(state.stats.noteId.rounds, 1);
  assert.equal(state.stats.noteId.correct, 1);
  assert.equal(state.stats.noteId.assisted, 0);
  const verdict = body.querySelector('.verdict');
  assert.ok(verdict, 'verdict panel must be visible');
  assert.match(verdict.innerHTML, /Exactly right/);
  assert.match(verdict.innerHTML, /C4/); // target revealed
  assert.ok(verdictNext(body), 'explicit Next/See-results button');
  assert.ok(grid(body).children[0].classList.contains('correct'), 'correct button highlighted');
});

test('wrong answer in guided mode narrows 12 -> 4 (containing the answer) and keeps the round open', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  grid(body).children[5].click(); // F — wrong
  octRow(body).children[0].click(); // Octave 4
  assert.equal(state.stats.noteId.rounds, 0, 'round not finished after first miss');
  const pcs = enabledPcs(body);
  const enabled = pcs.filter((p) => !p.disabled);
  assert.equal(enabled.length, 4, 'narrowed to 4 choices');
  assert.ok(enabled.some((p) => p.i === 0), 'correct answer (C) stays available');
  assert.equal(pcs.filter((p) => p.dimmed).length, 8);
  assert.ok(grid(body).children[5].classList.contains('wrong'), 'picked wrong answer visibly marked');
  assert.match(body.querySelector('.ch-feedback').textContent, /attempt 1\/3/);
  assert.ok(!body.querySelector('.verdict'), 'no verdict yet — round still open');
});

test('second miss narrows to 2; third miss reveals the target and finishes the round wrong', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  grid(body).children[5].click(); octRow(body).children[0].click(); // miss 1 -> 4 choices
  const nextWrong = enabledPcs(body).find((p) => !p.disabled && p.i !== 0);
  grid(body).children[nextWrong.i].click();
  octRow(body).children[0].click(); // miss 2 -> 2 choices
  let enabled = enabledPcs(body).filter((p) => !p.disabled);
  assert.equal(enabled.length, 2);
  assert.ok(enabled.some((p) => p.i === 0));
  assert.match(body.querySelector('.ch-feedback').textContent, /attempt 2\/3/);
  const lastWrong = enabledPcs(body).find((p) => !p.disabled && p.i !== 0);
  grid(body).children[lastWrong.i].click();
  octRow(body).children[0].click(); // miss 3 -> reveal
  assert.equal(state.stats.noteId.rounds, 1);
  assert.equal(state.stats.noteId.correct, 0);
  const verdict = body.querySelector('.verdict');
  assert.ok(verdict);
  assert.match(verdict.innerHTML, /answer was/);
  assert.match(verdict.innerHTML, /C4/); // target revealed
  assert.match(verdict.innerHTML, /You picked/); // comparison with selected
  assert.ok(grid(body).children[0].classList.contains('correct'), 'correct note revealed on grid');
});

test('assisted success is recorded as assisted and labelled in the verdict', (t) => {
  const { body, state } = setup(t, { rounds: 1 });
  grid(body).children[5].click(); octRow(body).children[0].click(); // miss -> narrow
  grid(body).children[0].click(); // C — correct on attempt 2
  octRow(body).children[0].click();
  assert.equal(state.stats.noteId.rounds, 1);
  assert.equal(state.stats.noteId.correct, 1);
  assert.equal(state.stats.noteId.assisted, 1, 'assisted success tracked separately');
  const verdict = body.querySelector('.verdict');
  assert.match(verdict.innerHTML, /assisted/);
  assert.match(verdict.innerHTML, /attempt 2\/3/);
});

test('unaided mode: one attempt only, full grid, no narrowing ever, verdict reveals answer', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  body.querySelector('.mode-row').children[1].click(); // "Test myself (no hints)"
  assert.equal(state.settings.noteIdMode, 'unaided');
  grid(body).children[5].click(); octRow(body).children[0].click(); // wrong, single attempt
  assert.equal(state.stats.noteId.rounds, 1, 'unaided round ends after one attempt');
  assert.equal(state.stats.noteId.correct, 0);
  assert.equal(enabledPcs(body).filter((p) => p.dimmed).length, 0, 'no dimming/hints in unaided mode');
  const verdict = body.querySelector('.verdict');
  assert.ok(verdict);
  assert.match(verdict.innerHTML, /C4/);
});

test('Next button advances to the next round immediately (clear progression)', (t) => {
  const { body, state, clock } = setup(t, { rounds: 2 });
  grid(body).children[0].click(); octRow(body).children[0].click(); // correct round 1
  assert.equal(state.stats.noteId.rounds, 1);
  const next = verdictNext(body);
  assert.match(next.innerHTML, /Next round/);
  next.click(); // advanceNow — no waiting for the timer
  assert.match(body.querySelector('.ch-instructions').innerHTML, /Round 2\/2/);
  clock.tick(60000); // no double-advance from the pending timer
  assert.match(body.querySelector('.ch-instructions').innerHTML, /Round 2\/2/);
});

test('final round verdict button leads to results and the creature reward', (t) => {
  const { body, state, clock } = setup(t, { rounds: 1 });
  grid(body).children[0].click(); octRow(body).children[0].click();
  const next = verdictNext(body);
  assert.match(next.innerHTML, /See results/);
  next.click();
  assert.equal(state.stats.noteId.attempts, 1);
  assert.equal(state.collection.length, 1, 'creature caught after successful challenge');
  assert.equal(state.resources.shards > 0, true);
  clock.tick(60000);
});

test('replay button never uses the word "choice" (regression for misread countdown)', (t) => {
  const { body } = setup(t, { rounds: 2 });
  const play = body.querySelector('.play-btn');
  play.click();
  assert.doesNotMatch(play.textContent, /choice/i);
  assert.match(play.textContent, /replay/i);
  play.click(); play.click();
  assert.match(play.textContent, /Replays used/);
  assert.ok(play.disabled);
});
