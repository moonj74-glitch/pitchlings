// Reward + rarity logic. Pure and seedable for tests.

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const RARITY_WEIGHTS = { common: 50, uncommon: 30, rare: 14, epic: 5, legendary: 1 };

// performance: 0..1 (1 = flawless). Higher performance shifts rolls toward rarer creatures.
export function rollRarity(rng, performance = 0.5) {
  const p = Math.max(0, Math.min(1, performance));
  // Boost: each 0.1 of performance moves ~4 weight from common to the top rarities.
  const entries = RARITIES.map((r, i) => {
    let w = RARITY_WEIGHTS[r];
    if (i === 0) w -= p * 30;
    else w += p * (30 / (RARITIES.length - 1));
    return [r, Math.max(0.5, w)];
  });
  return rng.weighted(entries);
}

// Resources earned from a challenge. performance 0..1.
export function awardForPerformance(performance = 0.5) {
  const p = Math.max(0, Math.min(1, performance));
  return {
    shards: 3 + Math.round(p * 9),      // 3..12 star shards
    notes: 1 + Math.round(p * 4),       // 1..5 note coins
  };
}

export const RARITY_MULTIPLIER = { common: 1, uncommon: 1.5, rare: 2, epic: 3, legendary: 5 };

export function addCreature(collection, entry) {
  const uid = `c${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  const creature = { uid, ...entry };
  collection.push(creature);
  return creature;
}

export function countBySpecies(collection, speciesId) {
  return collection.filter((c) => c.speciesId === speciesId).length;
}

export const ACHIEVEMENTS = {
  FIRST_CATCH: 'first-catch',
  COLLECTOR_3: 'collector-3',
  COLLECTOR_ALL: 'collector-all',
  PERFECT_ROUND: 'perfect-round',
  SPEED_DEMON: 'speed-demon',
  BUILDER: 'builder',
  PITCH_PRO: 'pitch-pro',
};

export function checkAchievements(state, speciesCount, allSpeciesCount) {
  const got = new Set(state.achievements);
  const add = (id) => { if (!got.has(id)) { state.achievements.push(id); return id; } return null; };
  const out = [];
  if (state.collection.length >= 1) out.push(add(ACHIEVEMENTS.FIRST_CATCH));
  if (state.collection.length >= 3) out.push(add(ACHIEVEMENTS.COLLECTOR_3));
  if (allSpeciesCount > 0 && speciesCount >= allSpeciesCount) out.push(add(ACHIEVEMENTS.COLLECTOR_ALL));
  if (state.placed.length >= 1) out.push(add(ACHIEVEMENTS.BUILDER));
  const sm = state.stats.singMatch;
  const smem = state.stats.singMemory;
  if ((sm.successes + smem.successes) >= 5) out.push(add(ACHIEVEMENTS.PITCH_PRO));
  return out.filter(Boolean);
}
