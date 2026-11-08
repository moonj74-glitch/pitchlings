// Persistent player progress. Pure logic with an injectable backend
// (localStorage in the browser, a Map shim in Node tests).

export const SAVE_KEY = 'pitchlings.save.v1';
export const SAVE_VERSION = 1;

export function defaultState() {
  return {
    version: SAVE_VERSION,
    createdAt: Date.now(),
    settings: {
      muted: false,
      micCalibrated: false,
      // Comfortable singing range in MIDI notes, filled by calibration.
      // Conservative defaults for a young singer: C4..A5. Never ask outside this.
      vocalRange: { low: 60, high: 81 },
      inputLatencyMs: 0, // optional manual tap-latency compensation (ms)
    },
    resources: { shards: 0, notes: 0 },
    collection: [], // [{ uid, speciesId, rarity, caughtAt, source, performance }]
    inventory: {},  // itemId -> count owned (unlimited-use placeables once bought)
    placed: [],     // [{ id, itemId, x, z, rotY }]
    stats: {
      // per challenge type: { attempts, successes, rounds, correct, totalResponseMs, bestStreak }
      noteId: freshChallengeStats(),
      rhythm: freshChallengeStats(),
      singMatch: freshChallengeStats(),
      singMemory: freshChallengeStats(),
    },
    achievements: [], // strings
    seenIntro: false,
    playTimeMs: 0,
  };
}

export function freshChallengeStats() {
  return { attempts: 0, successes: 0, rounds: 0, correct: 0, totalResponseMs: 0, bestStreak: 0, streak: 0 };
}

export function loadState(backend) {
  const store = backend ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return defaultState();
  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return migrate(parsed);
  } catch {
    return defaultState();
  }
}

export function saveState(state, backend) {
  const store = backend ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function migrate(parsed) {
  if (!parsed || typeof parsed !== 'object') return defaultState();
  const base = defaultState();
  const merged = { ...base, ...parsed };
  merged.settings = { ...base.settings, ...(parsed.settings ?? {}) };
  merged.resources = { ...base.resources, ...(parsed.resources ?? {}) };
  merged.stats = { ...base.stats };
  for (const k of Object.keys(base.stats)) {
    merged.stats[k] = { ...freshChallengeStats(), ...(parsed.stats?.[k] ?? {}) };
  }
  merged.collection = Array.isArray(parsed.collection) ? parsed.collection : [];
  merged.inventory = parsed.inventory ?? {};
  merged.placed = Array.isArray(parsed.placed) ? parsed.placed : [];
  merged.achievements = Array.isArray(parsed.achievements) ? parsed.achievements : [];
  merged.version = SAVE_VERSION;
  return merged;
}

export function resetState(backend) {
  const store = backend ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (store) store.removeItem(SAVE_KEY);
  return defaultState();
}

// In-memory shim for tests / SSR.
export function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
