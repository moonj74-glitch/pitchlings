import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAnswer, narrowChoices, hintSizeAfterMisses, roundScore, verdictInfo, relationText,
  maxAttemptsFor, normalizeMode, GUIDED_ATTEMPTS,
} from '../src/game/noteId.js';
import { defaultState, migrate } from '../src/core/storage.js';
import { recordRound, unaidedAccuracy, difficultyLevel } from '../src/game/stats.js';
import { makeRng } from '../src/core/rng.js';

test('evaluateAnswer: correct, wrong pc, wrong octave, both wrong', () => {
  // midi 61 = C#4 / Db4, pc 1, octave 4
  let r = evaluateAnswer(61, 1, 4);
  assert.equal(r.correct, true);
  assert.equal(r.targetName, 'C♯4');
  assert.equal(r.targetNameBoth, 'C♯/D♭4');
  r = evaluateAnswer(61, 2, 4);
  assert.equal(r.correct, false);
  assert.equal(r.pcOk, false);
  assert.equal(r.octOk, true);
  r = evaluateAnswer(61, 1, 5);
  assert.equal(r.correct, false);
  assert.equal(r.pcOk, true);
  assert.equal(r.octOk, false);
  r = evaluateAnswer(61, 11, 2);
  assert.equal(r.correct, false);
});

test('evaluateAnswer handles all 12 pitch classes and octaves 2..7', () => {
  for (let oct = 2; oct <= 7; oct++) {
    for (let pc = 0; pc < 12; pc++) {
      const midi = (oct + 1) * 12 + pc;
      const r = evaluateAnswer(midi, pc, oct);
      assert.equal(r.correct, true, `midi ${midi}`);
      assert.equal(evaluateAnswer(midi, (pc + 1) % 12, oct).correct, false);
      assert.equal(evaluateAnswer(midi, pc, oct + 1 === 8 ? 2 : oct + 1).correct, false);
    }
  }
});

test('narrowChoices always includes the correct pc and has the requested size', () => {
  const rng = makeRng(42);
  for (let correct = 0; correct < 12; correct++) {
    for (const n of [2, 4, 12]) {
      const picks = narrowChoices(correct, n, rng.next);
      assert.equal(picks.length, n);
      assert.ok(picks.includes(correct));
      assert.equal(new Set(picks).size, n, 'no duplicates');
    }
  }
});

test('narrowChoices clamps to [1..12] and stays sorted', () => {
  const picks = narrowChoices(5, 99, () => 0);
  assert.equal(picks.length, 12);
  assert.deepEqual([...picks].sort((a, b) => a - b), picks);
  assert.equal(narrowChoices(3, 0, () => 0).length, 1);
});

test('hint sizes: 12 -> 4 after one miss -> 2 after two misses', () => {
  assert.equal(hintSizeAfterMisses(0), 12);
  assert.equal(hintSizeAfterMisses(1), 4);
  assert.equal(hintSizeAfterMisses(2), 2);
  assert.equal(hintSizeAfterMisses(3), 2);
});

test('modes: guided gets 3 attempts, unaided gets exactly 1 (no hints possible)', () => {
  assert.equal(maxAttemptsFor('guided'), GUIDED_ATTEMPTS);
  assert.equal(maxAttemptsFor('unaided'), 1);
  assert.equal(maxAttemptsFor('garbage'), GUIDED_ATTEMPTS);
  assert.equal(normalizeMode('unaided'), 'unaided');
  assert.equal(normalizeMode(undefined), 'guided');
});

test('roundScore distinguishes unaided vs assisted success', () => {
  assert.equal(roundScore(true, false), 1);
  assert.equal(roundScore(true, true), 0.5);
  assert.equal(roundScore(false, true), 0);
  assert.equal(roundScore(false, false), 0);
});

test('verdictInfo reveals the target after final attempt and compares picks', () => {
  const res = evaluateAnswer(70, 0, 4); // wrong (A#4 target)
  const v = verdictInfo(res, { pc: 0, octave: 4 }, { attempt: 3, maxAttempts: 3, guided: true });
  assert.equal(v.reveal, true);
  assert.match(v.detail, /A♯\/B♭4/);
  assert.match(v.detail, /C4/); // picked name shown for comparison
  const mid = verdictInfo(res, { pc: 0, octave: 4 }, { attempt: 1, maxAttempts: 3, guided: true });
  assert.equal(mid.reveal, false);
  assert.match(mid.detail, /narrowed/);
  const ok = verdictInfo(evaluateAnswer(70, 10, 4), { pc: 10, octave: 4 }, { attempt: 1, maxAttempts: 3 });
  assert.match(ok.title, /Exactly right/);
  const assistedOk = verdictInfo(evaluateAnswer(70, 10, 4), { pc: 10, octave: 4 }, { attempt: 2, maxAttempts: 3, assisted: true });
  assert.match(assistedOk.detail, /with hints/);
  const octaveMiss = verdictInfo(evaluateAnswer(70, 10, 5), { pc: 10, octave: 5 }, { attempt: 1, maxAttempts: 3, guided: true });
  assert.match(octaveMiss.title, /wrong octave/);
  assert.equal(octaveMiss.reveal, false);
  // In unaided mode there is only one attempt, so it is always the final one:
  const unaidedMiss = verdictInfo(evaluateAnswer(70, 10, 5), { pc: 10, octave: 5 }, { attempt: 1, maxAttempts: 1, guided: false });
  assert.equal(unaidedMiss.reveal, true);
  assert.match(unaidedMiss.detail, /A♯\/B♭4/);
});

test('recordRound tracks assisted successes separately from unaided accuracy', () => {
  const s = defaultState();
  recordRound(s, 'noteId', { correct: true, responseMs: 1000 });
  recordRound(s, 'noteId', { correct: true, responseMs: 1000, assisted: true });
  recordRound(s, 'noteId', { correct: false });
  const st = s.stats.noteId;
  assert.equal(st.rounds, 3);
  assert.equal(st.correct, 2);
  assert.equal(st.assisted, 1);
  assert.ok(Math.abs(unaidedAccuracy(st) - 1 / 3) < 1e-9);
});

test('noteIdMode setting defaults to guided and migrates to a valid value', () => {
  assert.equal(defaultState().settings.noteIdMode, 'guided');
  assert.equal(migrate({ settings: { noteIdMode: 'unaided' } }).settings.noteIdMode, 'unaided');
  assert.equal(migrate({ settings: { noteIdMode: 'hacked' } }).settings.noteIdMode, 'guided');
});

test('assisted successes do not raise difficulty or extend the streak', () => {
  const s = defaultState();
  for (let i = 0; i < 10; i++) recordRound(s, 'noteId', { correct: true, responseMs: 1500, assisted: true });
  assert.equal(s.stats.noteId.correct, 10);
  assert.equal(s.stats.noteId.streak, 0);
  assert.equal(s.stats.noteId.bestStreak, 0);
  assert.equal(difficultyLevel(s, 'noteId'), 1, 'all-hinted play stays at level 1');
  const u = defaultState();
  for (let i = 0; i < 10; i++) recordRound(u, 'noteId', { correct: true, responseMs: 1500 });
  assert.equal(difficultyLevel(u, 'noteId'), 5);
});

test('migration keeps old progress and adds assisted = 0', () => {
  const old = { version: 1, stats: { noteId: { attempts: 4, successes: 3, rounds: 20, correct: 15, totalResponseMs: 50000, bestStreak: 6, streak: 2 } },
    collection: [{ uid: 'a', speciesId: 'staccato', rarity: 'rare' }], resources: { shards: 40, notes: 7 } };
  const m = migrate(old);
  assert.deepEqual({ ...m.stats.noteId }, { attempts: 4, successes: 3, rounds: 20, correct: 15, assisted: 0, totalResponseMs: 50000, bestStreak: 6, streak: 2 });
  assert.equal(m.collection.length, 1);
  assert.equal(m.resources.shards, 40);
  assert.equal(m.settings.noteIdMode, 'guided');
});

test('narrowChoices excludes ruled-out pitch classes and keeps the answer', () => {
  for (let seed = 0; seed < 50; seed++) {
    const rng = () => ((seed * 9301 + 49297) % 233280) / 233280;
    const out = narrowChoices(3, 2, rng, [5, 7]);
    assert.equal(out.length, 2);
    assert.ok(out.includes(3));
    assert.ok(!out.includes(5) && !out.includes(7));
  }
});

test('relationText describes octave and interval differences', () => {
  assert.match(relationText(60, 72), /one octave higher/);
  assert.match(relationText(60, 57), /3 semitones lower .*minor 3rd/);
  assert.match(relationText(60, 79), /19 semitones higher .*an octave \+ a perfect 5th/);
  assert.match(relationText(60, 60), /Same note/);
});
