// Park progress: per-mode results, creature befriending for park modes and
// theory goals, compositions, and the "continue" pointer. Pure (no DOM).
//
// Award rules (documented in HANDOFF.md):
// - Practice never awards anything and never touches assessed stats.
// - A finished challenge run is recorded exactly once per runId: repeated calls
//   (double taps, a delayed callback, a close during the results screen) are
//   ignored.
// - Success (>= 60 % correct) befriends the mode's creature the first time;
//   later successes award stars and coins only, so repeats never duplicate a
//   park creature. (The four original challenges keep their own behaviour.)
// - Assisted (hinted) correct answers count at half weight for performance and
//   are stored separately from unaided ones.
import { rollRarity, awardForPerformance, addCreature, checkAchievements, RARITY_MULTIPLIER } from '../game/rewards.js';
import { creatureById, CREATURES } from '../game/data/creatures.js';

export const SUCCESS_THRESHOLD = 0.6;
export const MAX_COMPOSITIONS = 8;

export function freshModeStats() {
  return { plays: 0, wins: 0, best: 0, rounds: 0, correct: 0, assisted: 0, practiceRounds: 0 };
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]*$/i.test(v) && !['constructor', 'prototype', '__proto__'].includes(v);
const nonNeg = (v) => (Number.isFinite(v) && v >= 0 ? v : 0);

export function sanitizeGames(raw) {
  const out = {};
  if (!isRecord(raw)) return out;
  for (const [id, s] of Object.entries(raw)) {
    if (!isId(id) || !isRecord(s)) continue;
    const clean = freshModeStats();
    for (const k of Object.keys(clean)) clean[k] = k === 'best' ? nonNeg(s[k]) : Math.floor(nonNeg(s[k]));
    clean.best = Math.min(1, clean.best);
    if (typeof s.lastRunId === 'string' && s.lastRunId.length < 64) clean.lastRunId = s.lastRunId;
    out[id] = clean;
  }
  return out;
}

export function sanitizePark(raw) {
  const p = isRecord(raw) ? raw : {};
  return {
    lastActivity: isId(p.lastActivity) ? p.lastActivity : null,
    lastMode: isId(p.lastMode) ? p.lastMode : null,
  };
}

// A composition: melody steps (null = rest, else a scale degree 0..7 index into
// the composer's note rows) and a chord lane of Roman numerals per bar.
const ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
export function sanitizeCompositions(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const ids = new Set();
  for (const c of raw) {
    if (!isRecord(c) || !isId(c.id) || ids.has(c.id)) continue;
    if (!Array.isArray(c.melody) || c.melody.length < 1 || c.melody.length > 32) continue;
    const melody = c.melody.map((v) => (Number.isInteger(v) && v >= 0 && v < 8 ? v : null));
    const chords = Array.isArray(c.chords) ? c.chords.slice(0, 8).map((r) => (ROMANS.includes(r) ? r : 'I')) : [];
    const bpm = Number.isFinite(c.bpm) ? Math.max(60, Math.min(160, Math.round(c.bpm))) : 100;
    const voices = Array.isArray(c.voices) ? c.voices.filter(isId).slice(0, 2) : [];
    const name = typeof c.name === 'string' ? c.name.replace(/[<>&"]/g, '').slice(0, 40) : 'My song';
    ids.add(c.id);
    out.push({ id: c.id, name: name || 'My song', melody, chords, bpm, voices,
      savedAt: nonNeg(c.savedAt) });
    if (out.length >= MAX_COMPOSITIONS) break;
  }
  return out;
}

// PL-2 (Round 5): the song being written in the Composer, kept in the save until the player saves it or starts
// a new one, so Escape, switching apps or a closed tab never empties the grid. id is the saved song it edits, or null.
export function sanitizeDraft(raw) {
  if (!isRecord(raw)) return null;
  const id = isId(raw.id) ? raw.id : null;
  const [c] = sanitizeCompositions([{ ...raw, id: id ?? 'draft' }]);
  if (!c) return null;
  return { id, name: c.name, melody: c.melody, chords: c.chords, bpm: c.bpm, voices: c.voices };
}

export const isBefriended = (state, creatureId) => state.collection.some((c) => c.speciesId === creatureId);
export const modeStats = (state, modeId) => state.games?.[modeId] ?? freshModeStats();

function ensureMode(state, modeId) {
  state.games ??= {};
  state.games[modeId] ??= freshModeStats();
  return state.games[modeId];
}

export function recordPractice(state, modeId) {
  ensureMode(state, modeId).practiceRounds++;
}

const rngAdapter = (rng) => ({
  next: () => rng(),
  weighted: (entries) => {
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = rng() * total;
    for (const [v, w] of entries) { r -= w; if (r <= 0) return v; }
    return entries[entries.length - 1][0];
  },
});

export function performanceOf({ rounds, correct, assisted = 0 }) {
  if (!rounds) return 0;
  return Math.max(0, Math.min(1, (correct - assisted * 0.5) / rounds));
}

// Record one finished challenge run. Returns the award (or null if this run
// was already recorded). `rng` is injectable for tests.
export function recordRun(state, { modeId, creatureId = null, runId, rounds, correct, assisted = 0 }, rng = Math.random) {
  const s = ensureMode(state, modeId);
  if (!runId || s.lastRunId === runId) return null;
  s.lastRunId = runId;
  const acc = rounds > 0 ? correct / rounds : 0;
  const success = acc >= SUCCESS_THRESHOLD;
  const performance = performanceOf({ rounds, correct, assisted });
  s.plays++;
  s.rounds += rounds;
  s.correct += correct;
  s.assisted += assisted;
  if (success) s.wins++;
  s.best = Math.max(s.best, Math.round(acc * 100) / 100);
  const award = { success, accuracy: acc, performance, shards: 0, notes: 0, creature: null, rarity: null, achievements: [] };
  if (!success) {
    award.shards = 2; award.notes = 1;
  } else {
    const base = awardForPerformance(performance);
    award.shards = base.shards; award.notes = base.notes;
    const def = creatureId ? creatureById(creatureId) : null;
    if (def && !isBefriended(state, def.id)) {
      const rarity = rollRarity(rngAdapter(rng), performance);
      addCreature(state.collection, { speciesId: def.id, rarity, caughtAt: Date.now(), source: modeId, performance: Math.round(performance * 100) / 100 });
      award.creature = def.id;
      award.rarity = rarity;
      award.shards += Math.round((RARITY_MULTIPLIER[rarity] - 1) * 3);
    }
  }
  state.resources.shards += award.shards;
  state.resources.notes += award.notes;
  award.achievements = checkAchievements(state, new Set(state.collection.map((c) => c.speciesId)).size, CREATURES.length);
  return award;
}

// Theory goals befriend Triad (three Chord Workshop transformations) and
// Harmony (a completed Harmony Hall progression). Returns newly befriended ids.
export const THEORY_GOALS = {
  'workshop-quests-3': (state) => Object.keys(state.theory?.quests ?? {}).length >= 3,
  'hall-progression': (state) => (state.theory?.progressions ?? 0) >= 1,
};
export function checkTheoryCreatures(state, rng = Math.random) {
  const out = [];
  for (const def of CREATURES) {
    if (def.challenge.type !== 'theory' || isBefriended(state, def.id)) continue;
    const goal = THEORY_GOALS[def.challenge.goal];
    if (!goal || !goal(state)) continue;
    const rarity = rollRarity(rngAdapter(rng), 0.7);
    addCreature(state.collection, { speciesId: def.id, rarity, caughtAt: Date.now(), source: def.challenge.goal, performance: 0.7 });
    state.resources.shards += 6;
    state.resources.notes += 2;
    out.push(def.id);
  }
  return out;
}

export const newRunId = () => `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

// ---------------- stars: a reason to come back ----------------
// Each mode with a challenge earns up to three stars: one for each challenge won,
// and each win also raises the level (the hardest level is reached at two wins).
// Park games count their own wins; the original challenges count their
// successes by challenge type. Theory, composing and the garden have no stars.
export const MAX_STARS = 3;
export function modeStars(state, mode, challengeType = null) {
  const wins = challengeType ? (state.stats?.[challengeType]?.successes ?? 0) : modeStats(state, mode.id).wins;
  return Math.max(0, Math.min(MAX_STARS, Math.floor(Number(wins) || 0)));
}
// typeOf(creatureId) -> the original challenge's type, for 'challenge' activities.
export function activityStars(state, activity, typeOf = () => null) {
  if (activity.engine !== 'game' && activity.engine !== 'challenge') return null;
  const modes = activity.modes.filter((m) => m.creature || activity.engine === 'game');
  if (!modes.length) return null;
  const per = modes.map((m) => modeStars(state, m, activity.engine === 'challenge' ? typeOf(m.creature) : null));
  return { earned: per.reduce((a, b) => a + b, 0), total: modes.length * MAX_STARS, per };
}
export const starText = (n, of = MAX_STARS) => '⭐'.repeat(n) + '☆'.repeat(Math.max(0, of - n));

// ---------------- the mixed jam ----------------
// A short session that revisits what you have already learned: one round each
// from park games whose challenge you have won, at your level in each. It never
// changes a game's stars or creatures; it gives a few stars and coins, once per
// jam, and remembers your best score.
export const JAM_ROUNDS = 5;
export const JAM_MIN_MODES = 2;
export function sanitizeJam(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const n = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { plays: n(r.plays), best: Math.min(JAM_ROUNDS, n(r.best)), lastRunId: typeof r.lastRunId === 'string' ? r.lastRunId.slice(0, 40) : null };
}
// The modes a jam can draw from: park games (not composing) you have won at least once.
export function jamModes(state, modes) {
  return modes.filter((m) => m.engine === 'game' && m.game && modeStats(state, m.id).wins >= 1);
}
// Pick the rounds: as many different games as possible, never the same mode twice in a row.
export function pickJamRounds(modes, rng = Math.random, n = JAM_ROUNDS) {
  if (!modes.length) return [];
  const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const byGame = new Map();
  for (const m of shuffle(modes)) { if (!byGame.has(m.game)) byGame.set(m.game, []); byGame.get(m.game).push(m); }
  const firsts = [...byGame.values()].map((list) => list[0]);
  const rest = shuffle(modes.filter((m) => !firsts.includes(m)));
  const pool = [...firsts, ...rest];
  const out = [];
  for (let i = 0; out.length < n; i++) {
    let m = pool[i % pool.length];
    if (out.length && out[out.length - 1].id === m.id && modes.length > 1) m = pool[(i + 1) % pool.length];
    out.push(m);
  }
  return out;
}
export function recordJam(state, { runId, rounds, correct, assisted = 0 }) {
  const j = sanitizeJam(state.jam);
  if (!runId || j.lastRunId === runId) return null;
  j.lastRunId = runId;
  j.plays++;
  j.best = Math.max(j.best, correct);
  state.jam = j;
  const unaided = correct - assisted;
  const award = { correct, rounds, shards: correct * 2 + (unaided === rounds ? 3 : 0), notes: correct, best: j.best };
  state.resources.shards += award.shards;
  state.resources.notes += award.notes;
  return award;
}
