import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordRound, recordAttempt, difficultyLevel, accuracy, avgResponseMs, getStats } from '../src/game/stats.js';
import { defaultState } from '../src/core/storage.js';

test('recordRound tracks accuracy, streaks, response times', () => {
  const s = defaultState();
  recordRound(s, 'noteId', { correct: true, responseMs: 2000 });
  recordRound(s, 'noteId', { correct: true, responseMs: 3000 });
  recordRound(s, 'noteId', { correct: false, responseMs: 5000 });
  const st = getStats(s, 'noteId');
  assert.equal(st.rounds, 3);
  assert.equal(st.correct, 2);
  assert.ok(Math.abs(accuracy(st) - 2 / 3) < 1e-9);
  assert.equal(st.bestStreak, 2);
  assert.equal(st.streak, 0);
  assert.equal(avgResponseMs(st), (2000 + 3000 + 5000) / 3);
});

test('difficulty rises with accuracy and speed, capped 1..5', () => {
  const s = defaultState();
  assert.equal(difficultyLevel(s, 'noteId'), 1);
  // poor accuracy stays low
  for (let i = 0; i < 10; i++) recordRound(s, 'noteId', { correct: i < 4, responseMs: 9000 });
  assert.ok(difficultyLevel(s, 'noteId') <= 2);
  // excellent fast play reaches high level
  const s2 = defaultState();
  for (let i = 0; i < 10; i++) recordRound(s2, 'noteId', { correct: true, responseMs: 1500 });
  assert.equal(difficultyLevel(s2, 'noteId'), 5);
});

test('recordAttempt tracks successes', () => {
  const s = defaultState();
  recordAttempt(s, 'rhythm', true);
  recordAttempt(s, 'rhythm', false);
  const st = getStats(s, 'rhythm');
  assert.equal(st.attempts, 2);
  assert.equal(st.successes, 1);
});
