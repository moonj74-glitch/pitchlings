// Per-challenge statistics + adaptive difficulty. Pure module (testable in Node).

import { freshChallengeStats } from '../core/storage.js';

export function getStats(state, type) {
  if (!state.stats[type]) state.stats[type] = freshChallengeStats();
  return state.stats[type];
}

// Keep the practice window out of the on-disk schema. Until three new
// observations arrive, fall back to the saved totals, never invented rounds.
const windows = new WeakMap();

export function recordRound(state, type, { correct, responseMs = null, assisted = false }) {
  const s = getStats(state, type);
  const recent = windows.get(s) ?? [];
  recent.push({ correct: correct && !assisted, responseMs });
  if (recent.length > 10) recent.shift();
  windows.set(s, recent);
  s.rounds += 1;
  if (correct && assisted) {
    // A hinted (guided-practice) success is recorded separately. It is not an
    // unaided success, so it neither extends the streak nor raises difficulty.
    s.correct += 1;
    s.assisted = (s.assisted ?? 0) + 1;
    s.streak = 0;
  } else if (correct) {
    s.correct += 1;
    s.streak += 1;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
  } else s.streak = 0;
  if (responseMs != null) s.totalResponseMs += responseMs;
  return s;
}

export function recordAttempt(state, type, success) {
  const s = getStats(state, type);
  s.attempts += 1;
  if (success) s.successes += 1;
  return s;
}

// `correct` includes assisted successes; `assisted` is the hinted subset.
export const accuracy = (s) => (s.rounds > 0 ? s.correct / s.rounds : 0);
export const unaidedCorrect = (s) => Math.max(0, s.correct - (s.assisted ?? 0));
export const unaidedAccuracy = (s) => (s.rounds > 0 ? unaidedCorrect(s) / s.rounds : 0);
export const avgResponseMs = (s) => (s.rounds > 0 && s.totalResponseMs > 0
  ? s.totalResponseMs / Math.max(1, s.correct + (s.rounds - s.correct)) : null);

// Difficulty level 1..5 from rolling accuracy and speed.
// Designed for a player with exceptional pitch: starts respectful, not babyish.
export function difficultyLevel(state, type) {
  const s = getStats(state, type);
  if (s.rounds < 3) return unaidedCorrect(s) > 0 ? 2 : 1;
  const recent = windows.get(s);
  const rolling = recent?.length >= 3;
  // Difficulty follows unaided performance only: hints must not push a
  // learner into harder octave ranges or single-play rounds.
  const acc = rolling ? recent.filter(x => x.correct).length / recent.length : unaidedAccuracy(s);
  // Rhythm and singing rounds have no answer time: their levels rest on accuracy alone.
  const timed = recent?.filter(x => x.responseMs != null);
  const avg = type !== 'noteId' ? null : !rolling ? avgResponseMs(s)
    : timed.length ? timed.reduce((n, x) => n + x.responseMs, 0) / timed.length : null;
  const fast = (ms) => avg == null || avg < ms;
  let level = 1;
  if (acc >= 0.6) level = 2;
  if (acc >= 0.75) level = 3;
  if (acc >= 0.85 && fast(6000)) level = 4;
  if (acc >= 0.92 && fast(3500)) level = 5;
  return Math.max(1, Math.min(5, level));
}
