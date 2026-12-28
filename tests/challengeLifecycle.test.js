import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startChallenge, createChallengeScope } from '../src/game/challenges.js';
import { defaultState } from '../src/core/storage.js';
import { midiToFreq } from '../src/core/notes.js';
import { installDom, installClock, fakeTracker } from './helpers/challengeDom.js';

function setup(t, type, options = {}) {
  const doc = installDom(t);
  const clock = installClock(t);
  t.mock.method(Math, 'random', () => 0);
  const state = defaultState();
  Object.assign(state.settings, options.settings);
  const tracker = fakeTracker();
  const calls = { stops: 0, synthStops: 0, starts: 0, frozen: false, notes: [], ticks: [] };
  const engine = {
    now: () => clock.now() / 1000,
    perfTimeFor: (time) => time * 1000,
    stopAll() { calls.synthStops++; },
    playNote(midi) { calls.notes.push(midi); return clock.now() / 1000; },
    playTick(options) { calls.ticks.push(options); return clock.now() / 1000 + options.when; },
  };
  options.configureEngine?.(engine, clock);
  const ctx = {
    engine, state, save() {}, toast() {}, allSpeciesCount: () => 4,
    setFrozen(v) { calls.frozen = v; },
    onChallengeStart() { calls.starts++; },
    async ensureMic() { tracker.active = true; return tracker; },
    stopMic() { calls.stops++; tracker.stop(); },
    ...options.ctx,
  };
  const creature = { id: type, emoji: '🎵', name: 'Test creature', challenge: { type, rounds: options.rounds ?? 1 } };
  const close = startChallenge(creature, ctx);
  doc.cleanups.push(() => doc.getElementById('ch-close').onclick?.());
  const body = doc.getElementById('ch-body');
  return { doc, body, state, clock, tracker, calls, close, ctx, engine };
}

test('challenge scope cancels delayed work and runs cleanup only once', (t) => {
  const clock = installClock(t);
  const scope = createChallengeScope();
  let work = 0, cleanup = 0;
  scope.later(() => work++, 100);
  scope.onCleanup(() => cleanup++);
  scope.cancel(); scope.cancel();
  scope.later(() => work++, 1);
  clock.tick(1000);
  assert.equal(work, 0);
  assert.equal(cleanup, 1);
});

test('closing after an answer cancels the pending result and cannot catch a creature', (t) => {
  const { body, state, clock, close, calls, doc } = setup(t, 'noteId');
  body.querySelector('.note-grid').children[0].click();
  body.querySelector('.octave-row').children[0].click();
  body.querySelector('.check-btn').click();
  assert.equal(state.stats.noteId.rounds, 1);
  close();
  clock.tick(10000);
  assert.equal(state.collection.length, 0);
  assert.equal(state.stats.noteId.attempts, 0);
  assert.equal(state.resources.shards, 0);
  assert.equal(calls.frozen, false);
  assert.equal(doc.getElementById('challenge-overlay').classList.contains('hidden'), true);
});

test('rhythm input waits for the entire count-in and reference before accepting taps', (t) => {
  const { body, state, clock } = setup(t, 'rhythm');
  body.querySelector('.play-btn').click();
  const pad = body.querySelector('.tap-pad');
  clock.tick(3500);
  assert.match(pad.textContent, /Listen/);
  pad.dispatch('pointerdown');
  assert.equal(body.querySelector('.beat-dots').children[0].classList.contains('lit'), false);
  clock.tick(2500);
  assert.match(pad.textContent, /Your turn/);
  for (let i = 0; i < 4; i++) { pad.dispatch('pointerdown'); if (i < 3) clock.tick(60000 / 92); }
  assert.equal(state.stats.rhythm.rounds, 1);
  assert.equal(state.stats.rhythm.correct, 1);
});

test('closing during rhythm playback clears all later input/deadline callbacks', (t) => {
  const { body, state, clock, close } = setup(t, 'rhythm');
  body.querySelector('.play-btn').click();
  close();
  clock.tick(60000);
  assert.equal(state.stats.rhythm.rounds, 0);
  assert.equal(state.collection.length, 0);
});

test('singing silence times out without callbacks and offers an unscored retry', async (t) => {
  const { body, state, clock, tracker } = setup(t, 'singMemory');
  await body.querySelector('.ch-btn.primary').click();
  clock.tick(12000);
  assert.match(body.querySelector('.ch-feedback').textContent, /not scored/);
  assert.equal(state.stats.singMemory.rounds, 0);
  assert.equal(tracker.active, false);
  assert.equal(body.querySelector('.ch-btn.primary').disabled, false);
});

test('permission failure does not turn into a singing mistake or advance the round', async (t) => {
  const { body, state, clock } = setup(t, 'singMemory', { ctx: { ensureMic: async () => null } });
  await body.querySelector('.ch-btn.primary').click();
  clock.tick(20000);
  assert.match(body.querySelector('.ch-feedback').textContent, /Microphone unavailable/);
  assert.equal(state.stats.singMemory.rounds, 0);
});

test('matching reference finishes before recording and cannot be replayed during capture', async (t) => {
  const { body, clock, calls } = setup(t, 'singMatch');
  const hear = body.querySelector('.play-btn');
  const sing = body.querySelector('.ch-btn.primary');
  assert.equal(sing.disabled, true);
  clock.tick(2200);
  assert.equal(sing.disabled, false);
  await sing.click();
  assert.equal(hear.disabled, true);
  hear.click();
  assert.equal(calls.notes.length, 1);
});

test('late pitch after closing cannot score or start another round', async (t) => {
  const { body, state, clock, tracker, close } = setup(t, 'singMemory');
  await body.querySelector('.ch-btn.primary').click();
  const staleCallback = tracker.onPitch;
  close();
  for (let i = 0; i < 30; i++) { clock.tick(50); staleCallback({ rawFreq: midiToFreq(60), nameBoth: 'C4' }); }
  clock.tick(15000);
  assert.equal(state.stats.singMemory.rounds, 0);
  assert.equal(state.collection.length, 0);
});

test('a long callback gap does not count as a long in-tune hold', async (t) => {
  const { body, state, clock, tracker } = setup(t, 'singMemory');
  await body.querySelector('.ch-btn.primary').click();
  const pitch = { rawFreq: midiToFreq(60), nameBoth: 'C4' };
  tracker.onPitch(pitch);
  clock.tick(2000);
  tracker.onPitch(pitch);
  assert.equal(state.stats.singMemory.rounds, 0);
  assert.equal(body.querySelector('.hold-fill').style.width, `${100 / 9}%`);
});

test('backgrounding cancels an unfinished singing attempt without marking it wrong', async (t) => {
  const { body, doc, state, clock, calls } = setup(t, 'singMemory');
  await body.querySelector('.ch-btn.primary').click();
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  clock.tick(20000);
  assert.equal(state.stats.singMemory.rounds, 0);
  assert.equal(calls.frozen, false);
});

test('a successful singing round releases capture and Play again reports the new cancel handler', async (t) => {
  const { body, state, clock, tracker, calls } = setup(t, 'singMemory');
  await body.querySelector('.ch-btn.primary').click();
  const pitch = { rawFreq: midiToFreq(60), nameBoth: 'C4' };
  for (let i = 0; i < 20; i++) { clock.tick(50); tracker.onPitch(pitch); }
  assert.equal(state.stats.singMemory.correct, 1);
  assert.equal(tracker.active, false);
  clock.tick(900);
  assert.equal(state.collection.length, 1);
  body.querySelector('.ch-actions').children[0].click();
  assert.equal(calls.starts, 2);
  assert.equal(body.querySelector('.ch-btn.primary').disabled, false);
});

test('an unsupported saved singing range falls back to the starter notes and scores nothing by itself', (t) => {
  const { body, state, calls } = setup(t, 'singMemory', { settings: { vocalRange: { low: 20, high: 30 }, micCalibrated: true } });
  assert.match(body.querySelector('.ch-instructions').innerHTML, /whichever octave/);
  assert.match(body.querySelector('.ch-instructions').innerHTML, /[A-G](♯|♭|#|b)?[45]/);
  assert.equal(calls.notes.length, 0);
  assert.equal(state.stats.singMemory.rounds, 0);
});

test('note identification requires a successful gesture-driven audio start before enabling answers', async (t) => {
  const audio = { state: 'suspended', currentTime: 0 };
  let allow = false;
  let resumes = 0;
  const f = setup(t, 'noteId', { configureEngine(engine) {
    engine.ctx = audio;
    engine.start = async () => { resumes++; if (allow) audio.state = 'running'; return allow; };
  } });
  const play = f.body.querySelector('.play-btn');
  const answer = f.body.querySelector('.note-grid').children[0];
  assert.equal(resumes, 0, 'an automatic round must not attempt a non-gesture resume');
  assert.equal(f.calls.notes.length, 0);
  assert.equal(answer.disabled, true);
  await play.click();
  assert.equal(resumes, 1);
  assert.equal(f.calls.notes.length, 0);
  assert.equal(answer.disabled, true);
  assert.equal(f.state.stats.noteId.rounds, 0);
  allow = true;
  await play.click();
  assert.equal(f.calls.notes.length, 1);
  assert.equal(answer.disabled, false);
  audio.currentTime += 1.5; // A successful start must also play the queued note.
  answer.click();
  f.body.querySelector('.octave-row').children[0].click();
  f.body.querySelector('.check-btn').click();
  assert.equal(f.state.stats.noteId.correct, 1);
});

test('an interrupted note-identification output offers replay instead of scoring an unheard answer', (t) => {
  const audio = { state: 'running', currentTime: 0 };
  const f = setup(t, 'noteId', { configureEngine(engine) { engine.ctx = audio; } });
  assert.equal(f.calls.notes.length, 1);
  audio.state = 'interrupted';
  f.body.querySelector('.note-grid').children[0].click();
  assert.equal(f.state.stats.noteId.rounds, 0);
  assert.equal(f.body.querySelector('.note-grid').children[0].disabled, true);
  assert.equal(f.body.querySelector('.play-btn').disabled, false);
});

test('matching waits for successful audio resume and real reference-clock completion', async (t) => {
  const audio = { state: 'suspended', currentTime: 0 };
  let allow = false;
  const f = setup(t, 'singMatch', { configureEngine(engine) {
    engine.ctx = audio;
    engine.start = async () => { if (allow) audio.state = 'running'; return allow; };
  } });
  const hear = f.body.querySelector('.play-btn');
  const sing = f.body.querySelector('.ch-btn.primary');
  assert.equal(f.calls.notes.length, 0);
  f.clock.tick(3000);
  assert.equal(sing.disabled, true);
  await hear.click();
  assert.equal(f.calls.notes.length, 0);
  assert.equal(sing.disabled, true);
  allow = true;
  await hear.click();
  assert.equal(f.calls.notes.length, 1);
  assert.equal(sing.disabled, true);
  audio.currentTime = 2.2;
  f.clock.tick(2200);
  assert.equal(sing.disabled, false);
});

test('a stalled or interrupted matching reference cannot enable singing on a wall-clock timer', async (t) => {
  const audio = { state: 'running', currentTime: 0 };
  const f = setup(t, 'singMatch', { configureEngine(engine) {
    engine.ctx = audio;
    engine.start = async () => { audio.state = 'running'; return true; };
  } });
  const hear = f.body.querySelector('.play-btn');
  const sing = f.body.querySelector('.ch-btn.primary');
  f.clock.tick(2200); // The audio clock did not advance at all.
  assert.equal(sing.disabled, true);
  assert.equal(hear.disabled, false);
  assert.equal(f.state.stats.singMatch.rounds, 0);
  await hear.click();
  audio.currentTime = 0.5;
  audio.state = 'interrupted';
  f.clock.tick(2200);
  assert.equal(sing.disabled, true);
  assert.equal(hear.disabled, false);
  await hear.click();
  audio.currentTime = 2.7;
  f.clock.tick(2200);
  assert.equal(sing.disabled, false);
});

test('closing while audio resume is pending cannot queue a stale reference afterward', async (t) => {
  const audio = { state: 'suspended', currentTime: 0 };
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const f = setup(t, 'singMatch', { configureEngine(engine) {
    engine.ctx = audio;
    engine.start = async () => { await gate; audio.state = 'running'; return true; };
  } });
  const pending = f.body.querySelector('.play-btn').click();
  f.close();
  release();
  await pending;
  f.clock.tick(10000);
  assert.equal(f.calls.notes.length, 0);
  assert.equal(f.state.stats.singMatch.rounds, 0);
});

test('rhythm count-in and timers start only after successful output resume', async (t) => {
  const audio = { state: 'suspended', currentTime: 0 };
  let allow = false;
  const f = setup(t, 'rhythm', { configureEngine(engine) {
    engine.ctx = audio;
    engine.start = async () => { if (allow) audio.state = 'running'; return allow; };
  } });
  const play = f.body.querySelector('.play-btn');
  await play.click();
  f.clock.tick(20000);
  assert.equal(f.calls.ticks.length, 0);
  assert.equal(f.state.stats.rhythm.rounds, 0);
  assert.equal(play.disabled, false);
  allow = true;
  await play.click();
  assert.equal(f.calls.ticks.length, 8);
  audio.currentTime = 6;
  f.clock.tick(6000);
  assert.match(f.body.querySelector('.tap-pad').textContent, /Your turn/);
});

// The page is busy, so each tap reaches the game late by a different amount. The finger kept perfect time.
for (const [stamped, name] of [[true, 'is scored by when the finger landed'], [false, 'without a time stamp is scored as before']]) {
  test(`an even tap-back delivered late ${name}`, async (t) => {
    const f = setup(t, 'rhythm', { rounds: 2 });
    f.body.querySelector('.play-btn').click();
    const pad = f.body.querySelector('.tap-pad');
    while (!/Your turn/.test(pad.textContent)) f.clock.tick(50);
    const heard = f.calls.ticks.slice(4).map((x) => x.when * 1000); // after the four-beat count-in
    const start = f.clock.now() + 500;
    const late = [0, 190, 10, 180, 0, 170, 20, 190];
    heard.forEach((h, i) => {
      const at = start + h - heard[0];
      f.clock.tick(at + late[i] - f.clock.now());
      pad.dispatch('pointerdown', stamped ? { timeStamp: at } : {});
    });
    assert.ok(heard.length >= 4);
    const score = Number(f.body.querySelector('.ch-feedback').textContent.match(/score (\d+)%/)[1]);
    if (stamped) assert.equal(score, 100); else assert.ok(score < 80, `score ${score}`);
    assert.equal(f.state.stats.rhythm.rounds, 1);
  });
}

test('rhythm with a stalled reference clock offers unscored replay rather than tap-back', (t) => {
  const audio = { state: 'running', currentTime: 0 };
  const f = setup(t, 'rhythm', { configureEngine(engine) { engine.ctx = audio; } });
  f.body.querySelector('.play-btn').click();
  f.clock.tick(20000);
  assert.equal(f.body.querySelector('.tap-pad').classList.contains('hidden'), true);
  assert.equal(f.body.querySelector('.play-btn').disabled, false);
  assert.equal(f.state.stats.rhythm.rounds, 0);
  assert.match(f.body.querySelector('.ch-feedback').textContent, /no round was scored/);
});
