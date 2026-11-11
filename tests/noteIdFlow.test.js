// Focused tests for the reworked note-identification flow: visible answer
// feedback, verdict panel with answer reveal + explicit Next progression,
// guided hint narrowing (12 -> 4 -> 2, always containing the answer), and
// the unaided assessment path (one attempt, no hints, ever).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startChallenge } from '../src/game/challenges.js';
import { defaultState } from '../src/core/storage.js';
import { installDom, installClock } from './helpers/challengeDom.js';

// Note and octave taps only select; Check answer submits.
const check = (b) => b.querySelector('.check-btn')?.click();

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
  octRow(body).children[0].click(); check(body); // Octave 4 (correct)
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
  octRow(body).children[0].click(); check(body); // Octave 4
  assert.equal(state.stats.noteId.rounds, 0, 'round not finished after first miss');
  const pcs = enabledPcs(body);
  const enabled = pcs.filter((p) => !p.disabled);
  assert.equal(enabled.length, 4, 'narrowed to 4 choices');
  assert.ok(enabled.some((p) => p.i === 0), 'correct answer (C) stays available');
  assert.equal(pcs.filter((p) => p.dimmed).length, 8);
  assert.ok(grid(body).children[5].classList.contains('wrong'), 'picked wrong answer visibly marked');
  assert.match(body.querySelector('.ch-feedback').textContent, /Try 2 of 3/);
  assert.ok(!body.querySelector('.verdict'), 'no verdict yet — round still open');
});

test('second miss narrows to 2; third miss reveals the target and finishes the round wrong', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body); // miss 1 -> 4 choices
  const nextWrong = enabledPcs(body).find((p) => !p.disabled && p.i !== 0);
  grid(body).children[nextWrong.i].click();
  octRow(body).children[0].click(); check(body); // miss 2 -> 2 choices
  let enabled = enabledPcs(body).filter((p) => !p.disabled);
  assert.equal(enabled.length, 2);
  assert.ok(enabled.some((p) => p.i === 0));
  assert.match(body.querySelector('.ch-feedback').textContent, /Try 3 of 3/);
  const lastWrong = enabledPcs(body).find((p) => !p.disabled && p.i !== 0);
  grid(body).children[lastWrong.i].click();
  octRow(body).children[0].click(); check(body); // miss 3 -> reveal
  assert.equal(state.stats.noteId.rounds, 1);
  assert.equal(state.stats.noteId.correct, 0);
  const verdict = body.querySelector('.verdict');
  assert.ok(verdict);
  assert.match(verdict.innerHTML, /Not this time/);
  assert.match(verdict.innerHTML, /C4/); // target revealed
  assert.match(verdict.innerHTML, /You picked/); // comparison with selected
  assert.ok(grid(body).children[0].classList.contains('correct'), 'correct note revealed on grid');
});

test('assisted success is recorded as assisted and labelled in the verdict', (t) => {
  const { body, state } = setup(t, { rounds: 1 });
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body); // miss -> narrow
  grid(body).children[0].click(); // C — correct on attempt 2
  octRow(body).children[0].click(); check(body);
  assert.equal(state.stats.noteId.rounds, 1);
  assert.equal(state.stats.noteId.correct, 1);
  assert.equal(state.stats.noteId.assisted, 1, 'assisted success tracked separately');
  const verdict = body.querySelector('.verdict');
  assert.match(verdict.innerHTML, /with hints/);
  assert.match(verdict.innerHTML, /try 2 of 3/i);
});

test('unaided mode: one attempt only, full grid, no narrowing ever, verdict reveals answer', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  body.querySelector('.mode-row').children[1].click(); // "Test myself"
  assert.equal(state.settings.noteIdMode, 'unaided');
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body); // wrong, single attempt
  assert.equal(state.stats.noteId.rounds, 1, 'unaided round ends after one attempt');
  assert.equal(state.stats.noteId.correct, 0);
  assert.equal(enabledPcs(body).filter((p) => p.dimmed).length, 0, 'no dimming/hints in unaided mode');
  const verdict = body.querySelector('.verdict');
  assert.ok(verdict);
  assert.match(verdict.innerHTML, /C4/);
});

test('Next button advances to the next round immediately (clear progression)', (t) => {
  const { body, state, clock } = setup(t, { rounds: 2 });
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body); // correct round 1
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
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body);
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
  assert.match(play.textContent, /No replays left/);
  assert.ok(play.disabled);
});

// ---- Claude review regressions (PITCHLINGS CLAUDEv1) ----
const fb = (body) => body.querySelector('.ch-feedback').textContent;
const listenBtns = (body) => body.querySelector('.verdict-listen')?.children ?? [];

test('finished note-ID round waits for Next: no timed auto-advance, scored exactly once', (t) => {
  const { body, state, clock } = setup(t, { rounds: 2 });
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body);
  octRow(body).children[0].click(); check(body); // double tap after the verdict
  clock.tick(120000);
  assert.equal(state.stats.noteId.rounds, 1, 'one round recorded despite double tap');
  assert.ok(body.querySelector('.verdict'), 'verdict still visible — no hidden advance');
  assert.match(body.querySelector('.ch-instructions').innerHTML, /Round 1\/2/);
  verdictNext(body).click();
  verdictNext(body)?.click(); // stale/second click cannot skip a round
  assert.match(body.querySelector('.ch-instructions').innerHTML, /Round 2\/2/);
  assert.equal(state.stats.noteId.rounds, 1);
});

test('hints leave exactly 4 then 2 live choices for many random sequences (browser-found regression)', (t) => {
  for (let seed = 1; seed <= 40; seed++) {
    const { body, doc } = setup(t, { rounds: 1 });
    let x = seed;
    Math.random.mock.mockImplementation(() => { x = (x * 16807) % 2147483647; return x / 2147483647; });
    grid(body).children[11].click(); octRow(body).children[0].click(); check(body); // B4 wrong
    let live = enabledPcs(body).filter((p) => !p.disabled).map((p) => p.i);
    assert.equal(live.length, 4, `seed ${seed}: 4 after first miss`);
    const second = live.find((i) => i !== 0);
    grid(body).children[second].click(); octRow(body).children[1].click(); check(body); // wrong name and octave
    live = enabledPcs(body).filter((p) => !p.disabled).map((p) => p.i);
    assert.equal(live.length, 2, `seed ${seed}: 2 after second miss`);
    assert.ok(live.includes(0));
    Math.random.mock.mockImplementation(() => 0);
    doc.getElementById('ch-close').onclick();
  }
});

test('guided hints never re-offer a pitch class already answered wrongly', (t) => {
  const { body } = setup(t, { rounds: 2 });
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body); // F wrong
  let live = enabledPcs(body).filter((p) => !p.disabled).map((p) => p.i);
  assert.equal(live.length, 4);
  assert.ok(!live.includes(5), 'F already ruled out');
  const second = live.find((i) => i !== 0);
  grid(body).children[second].click(); octRow(body).children[0].click(); check(body);
  live = enabledPcs(body).filter((p) => !p.disabled).map((p) => p.i);
  assert.equal(live.length, 2, 'two live choices');
  assert.ok(live.includes(0) && !live.includes(5) && !live.includes(second));
});

test('right octave + wrong name keeps the right octave available; right name + wrong octave keeps the name', (t) => {
  const { body, state } = setup(t, { rounds: 1 });
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body); // F4: octave right
  assert.equal(octRow(body).children[0].disabled, false, 'correct octave still selectable');
  assert.ok(octRow(body).children[0].classList.contains('correct'), 'octave marked right');
  grid(body).children[0].click(); octRow(body).children[1].click(); check(body); // C5: name right, octave wrong
  assert.match(fb(body), /Right note name, wrong octave/);
  assert.ok(grid(body).children[0].classList.contains('picked'), 'right name stays selected');
  assert.equal(octRow(body).children[1].disabled, true, 'wrong octave ruled out');
  octRow(body).children[0].click(); check(body); // C4 on try 3, no need to re-pick the name
  assert.equal(state.stats.noteId.correct, 1);
  assert.equal(state.stats.noteId.assisted, 1);
});

test('mode is fixed for the whole challenge after the first answer', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  body.querySelector('.mode-row').children[1].click(); // Test myself
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body);
  verdictNext(body).click();
  const [guided] = body.querySelector('.mode-row').children;
  assert.ok(guided.disabled, 'mode buttons locked in round 2');
  guided.click();
  assert.equal(state.settings.noteIdMode, 'unaided');
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body);
  assert.equal(state.stats.noteId.rounds, 2, 'still one try per round');
  assert.equal(state.stats.noteId.assisted, 0);
});

test('verdict offers listening comparison; stale buttons are silent after Next', (t) => {
  const { body, calls } = setup(t, { rounds: 2 });
  body.querySelector('.mode-row').children[1].click(); // Test myself: one try
  grid(body).children[7].click(); octRow(body).children[1].click(); check(body); // G5 vs C4
  const verdict = body.querySelector('.verdict');
  assert.match(verdict.innerHTML, /19 semitones higher than the answer/);
  const [hearAnswer, hearPick, both] = listenBtns(body);
  calls.notes.length = 0;
  hearAnswer.click();
  assert.deepEqual(calls.notes, [60]);
  hearPick.click();
  assert.deepEqual(calls.notes, [60, 79]);
  both.click();
  assert.deepEqual(calls.notes, [60, 79, 79, 60], 'your pick, then the answer');
  verdictNext(body).click();
  calls.notes.length = 0;
  hearAnswer.click();
  assert.equal(calls.notes.length, 0, 'old round button does nothing');
});

test('closing during the verdict prevents any further advance or reward', (t) => {
  const { body, state, clock, doc } = setup(t, { rounds: 1 });
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body);
  const next = verdictNext(body);
  doc.getElementById('ch-close').onclick();
  next.click();
  clock.tick(60000);
  assert.equal(state.collection.length, 0, 'no hidden reward after closing');
  assert.equal(state.stats.noteId.attempts, 0, 'no challenge result recorded');
});

test('round dots show right, hinted and missed rounds distinctly', (t) => {
  const { body } = setup(t, { rounds: 3 });
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body); // right
  verdictNext(body).click();
  grid(body).children[5].click(); octRow(body).children[0].click(); check(body);
  grid(body).children[0].click(); octRow(body).children[0].click(); check(body); // hinted
  verdictNext(body).click();
  const dots = body.querySelector('.ch-rounds').children;
  assert.ok(dots[0].classList.contains('ok'));
  assert.ok(dots[1].classList.contains('assist'));
  assert.ok(dots[2].classList.contains('now'));
});

// ---- PREDEPLOYv6 answer repair: selection never submits; Check answer does ----
const status = (body) => body.querySelector('.answer-status').textContent;
const checkBtn = (body) => body.querySelector('.check-btn');

test('selecting a note name only selects, says so, and keeps the answer bar visible', (t) => {
  const { body, state } = setup(t);
  assert.ok(checkBtn(body), 'a Check answer button is shown with the choices');
  assert.ok(octRow(body).classList && !octRow(body).classList.contains('hidden'), 'octave choices are visible from the start');
  grid(body).children[0].click();
  assert.match(status(body), /Selected C\. Choose an octave\./);
  assert.ok(grid(body).children[0].classList.contains('picked'));
  assert.equal(state.stats.noteId.rounds, 0, 'nothing scored');
  assert.equal(body.querySelector('.verdict'), null);
});

test('selecting an octave never submits; the full answer is shown before checking', (t) => {
  const { body, state } = setup(t);
  octRow(body).children[0].click();
  assert.match(status(body), /Selected octave 4\. Choose a note name\./);
  grid(body).children[0].click();
  assert.match(status(body), /Your answer: C4\. Tap Check answer\./);
  assert.equal(state.stats.noteId.rounds, 0, 'octave tap did not submit');
  assert.equal(body.querySelector('.verdict'), null);
  check(body);
  assert.equal(state.stats.noteId.rounds, 1);
});

test('Check with a missing choice explains it and consumes no attempt', (t) => {
  const { body, state } = setup(t);
  check(body);
  assert.match(status(body), /Choose a note name first — nothing was checked/);
  grid(body).children[5].click(); // F
  check(body);
  assert.match(status(body), /Choose an octave — nothing was checked/);
  assert.equal(state.stats.noteId.rounds, 0);
  octRow(body).children[0].click();
  check(body); // first real attempt: still guided try 1 of 3, so the round stays open
  assert.equal(body.querySelector('.verdict'), null, 'a guided first miss keeps the round open');
  assert.match(body.querySelector('.ch-feedback').textContent, /Incorrect: F4/);
  assert.match(status(body), /F4 was incorrect/);
});

test('correct and incorrect verdicts say so in words and stay on screen', (t) => {
  const a = setup(t);
  grid(a.body).children[0].click(); octRow(a.body).children[0].click(); check(a.body);
  const v = a.body.querySelector('.verdict');
  assert.match(v.innerHTML, /verdict-word">Correct</);
  assert.match(status(a.body), /✅ Correct: you answered C4/);
});

test('unaided wrong answer: one check, verdict says Incorrect and reveals the note', (t) => {
  const { body, state } = setup(t);
  body.querySelector('.mode-row').children[1].click(); // Test myself
  grid(body).children[2].click(); octRow(body).children[1].click(); check(body); // D5
  const v = body.querySelector('.verdict');
  assert.match(v.innerHTML, /verdict-word">Incorrect</);
  assert.match(v.innerHTML, /C4/);
  assert.equal(state.stats.noteId.rounds, 1);
  assert.equal(state.stats.noteId.correct, 0);
});

test('repeated Check taps score once; selection after the verdict changes nothing', (t) => {
  const { body, state } = setup(t);
  grid(body).children[0].click(); octRow(body).children[0].click();
  check(body); check(body); checkBtn(body).onclick?.();
  assert.equal(state.stats.noteId.rounds, 1);
  grid(body).children[3].click();
  assert.equal(state.stats.noteId.rounds, 1);
  assert.match(status(body), /✅ Correct/);
});

test('guided retry keeps the right part selected and needs an explicit Next to advance', (t) => {
  const { body, state } = setup(t, { rounds: 2 });
  grid(body).children[0].click(); octRow(body).children[1].click(); check(body); // C5: name right
  assert.match(status(body), /Selected C\. Choose an octave\./, 'the right name stays selected');
  octRow(body).children[0].click(); check(body);
  assert.equal(state.stats.noteId.assisted, 1, 'hinted win recorded separately');
  assert.ok(verdictNext(body));
  assert.equal(body.querySelector('.ch-rounds').children[1].classList.contains('now'), false, 'no auto-advance');
  verdictNext(body).click();
  assert.match(body.querySelector('.ch-instructions').innerHTML, /Round 2\/2/);
});
