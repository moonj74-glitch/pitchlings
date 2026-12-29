// Persistent player progress. Pure logic with an injectable backend
// (localStorage in the browser, a Map shim in Node tests).
import { sanitizeGames, sanitizePark, sanitizeCompositions, sanitizeJam, sanitizeDraft } from '../park/progress.js';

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
      // Starter notes C4–C5, counted in any octave (core/comfort.js). A range the player set is kept.
      vocalRange: { low: 60, high: 72 },
      inputLatencyMs: 0, // optional manual tap-latency compensation (ms)
      // 'guided' = practice with narrowing hints; 'unaided' = assessment, no hints ever.
      noteIdMode: 'guided',
      readAloud: false, // speak instructions and feedback (Web Speech, on this device)
      lastBackupAt: 0,  // when a backup file or text was last made (ms; 0 = never). Added in GREV v1.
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
    location: 'settlement', // park zone last visited (park/catalog.js; older map/3D ids are migrated)
    theory: freshTheory(),
    games: {},         // park mode id -> results (park/progress.js)
    jam: { plays: 0, best: 0, lastRunId: null }, // the mixed jam (park/progress.js)
    park: { lastActivity: null, lastMode: null }, // the Continue button
    compositions: [],  // Creature Composer songs
    composerDraft: null, // the Composer song being written, until it is saved or cleared (PL-2)
    world: { node: null, greeted: false, gift: false, companion: null }, // walkable world (world/paths.js)
    seenIntro: false,
    playTimeMs: 0,
  };
}

// Music-theory progress (Chord Workshop, Harmony Hall, Circle of Fifths).
export function freshTheory() {
  return {
    key: 'C',          // selected major key, shared by all theory activities (spelled, e.g. 'F#', 'Bb')
    readsMusic: false, // "I already read music": skip explanations, open advanced work
    chordsFound: {},   // chord type -> times built (the Chord Book)
    quests: {},        // workshop transformation id -> true once completed
    keysVisited: [],   // major keys explored on the circle
    progressions: 0,   // progressions completed in Harmony Hall
    unlocks: [],       // building unlocks earned by theory work
  };
}

export function freshChallengeStats() {
  return { attempts: 0, successes: 0, rounds: 0, correct: 0, assisted: 0, totalResponseMs: 0, bestStreak: 0, streak: 0 };
}

// A save this version can't read (cut short by a crash or a full disk) is set aside
// under DAMAGED_PREFIX + time before a new game can be saved over it, so it can be
// recovered by hand. If the copy can't be made, saving over that save is refused.
export const DAMAGED_PREFIX = `${SAVE_KEY}.damaged.`;
const unreadableNotSetAside = new WeakMap(); // store -> the unreadable text that is still the only copy

// PL-1: the exact stored text each loaded game was read from or last wrote. If the save holds anything else, another
// window has saved since, and this one must not write over it. The 'storage' event in main.js notices that at once;
// this catches the window that was asleep and never got the event.
const lastSeen = new WeakMap(); // state -> text (null: nothing was saved)
const conflicted = new WeakSet();
export const saveConflicted = (state) => conflicted.has(state);
// Play time alone is not progress: a window that only sits open must not write, or the window the player really uses
// finds a changed save and stops. This is what was last read or written, without the play time.
const lastWork = new WeakMap();
const workOf = (state) => JSON.stringify({ ...state, playTimeMs: 0 });
const seenAs = (result, raw, stored) => {
  lastSeen.set(result.state, raw);
  if (stored) lastWork.set(result.state, workOf(stored));
  return result;
};

// Returns the name of the copy, or null when no exact copy could be made.
function setAside(store, raw, now) {
  try {
    const key = `${DAMAGED_PREFIX}${now}`;
    store.setItem(key, raw);
    if (store.getItem(key) === raw) return key;
  } catch { /* fall through: keep the original in place */ }
  unreadableNotSetAside.set(store, raw);
  return null;
}

// Load with a status: 'ok', 'new' (nothing saved), 'unavailable' (storage
// blocked) or 'damaged' (saved text that does not read as a save). For a
// damaged save, keptAs names the copy; kept is false if no copy could be made,
// and then saving over the original is refused.
export function loadSave(backend, now = Date.now()) {
  let store;
  let raw;
  try {
    // Accessing the localStorage property itself can throw (for example when
    // storage is disabled). Keep that access inside the same safety boundary.
    store = backend ?? globalThis.localStorage;
    if (!store) return seenAs({ state: defaultState(), status: 'unavailable' }, null);
    raw = store.getItem(SAVE_KEY);
  } catch {
    return seenAs({ state: defaultState(), status: 'unavailable' }, null);
  }
  if (raw == null) return seenAs({ state: defaultState(), status: 'new' }, raw ?? null);
  try {
    const parsed = JSON.parse(raw);
    if (isRecord(parsed)) return seenAs({ state: migrate(parsed), status: 'ok' }, raw, parsed);
  } catch {
    // fall through: keep a copy of the unreadable text
  }
  const keptAs = setAside(store, raw, now);
  return seenAs({ state: defaultState(), status: 'damaged', kept: keptAs !== null, keptAs }, raw);
}

export function loadState(backend) {
  return loadSave(backend).state;
}

export function saveState(state, backend, verifyBaseline = false) {
  try {
    const store = backend ?? globalThis.localStorage;
    if (!store) return false;
    if (unreadableNotSetAside.has(store)) {
      // The unreadable save could not be copied aside; never write over the only copy.
      if (store.getItem(SAVE_KEY) === unreadableNotSetAside.get(store)) return false;
      unreadableNotSetAside.delete(store);
    }
    const unchanged = lastWork.has(state) && lastWork.get(state) === workOf(state);
    if (unchanged && !verifyBaseline) return true;
    if (lastSeen.has(state) && (store.getItem(SAVE_KEY) ?? null) !== lastSeen.get(state)) {
      conflicted.add(state);
      return false;
    }
    if (unchanged) return true;
    const text = JSON.stringify(state);
    store.setItem(SAVE_KEY, text);
    let verified;
    try { verified = store.getItem(SAVE_KEY); }
    catch { verified = store.getItem(SAVE_KEY); } // one transient read, never repeat the write
    if (verified !== text) return false;
    if (lastSeen.has(state)) { lastSeen.set(state, text); lastWork.set(state, workOf(state)); }
    return true;
  } catch {
    return false;
  }
}

// A departing page may not survive an asynchronous lock grant. Keep its
// outstanding work separately, never race the main slot from a pagehide.
const pending = SAVE_KEY + '.pending.';
let ticket;
export function stageDeparture(state) {
  if (!navigator.locks || !lastSeen.has(state) || lastWork.get(state) === workOf(state)) return;
  try {
    const store = globalThis.localStorage;
    const baseline = lastSeen.get(state);
    if (store.getItem(SAVE_KEY) !== baseline || unreadableNotSetAside.has(store)) return;
    ticket ??= pending + crypto.randomUUID();
    store.setItem(ticket, JSON.stringify({ baseline, text: JSON.stringify(state) }));
  } catch { /* normal locked save still attempts the write */ }
}

export function finishDeparture() {
  if (!ticket) return;
  try { localStorage.removeItem(ticket); ticket = undefined; } catch { /* rechecked on launch */ }
}

// Only inside the same origin lock as all writes. Never replace an intervening
// save. The temporary ticket is consumed only after a verified decision.
export function recoverDeparture() {
  try {
    const store = globalThis.localStorage;
    for (const key of Object.keys(store).filter(k => k.startsWith(pending))) {
      const { baseline, text } = JSON.parse(store.getItem(key));
      if (!isRecord(JSON.parse(text))) continue;
      if (store.getItem(SAVE_KEY) === baseline) {
        store.setItem(SAVE_KEY, text);
        if (store.getItem(SAVE_KEY) !== text) continue;
      }
      store.removeItem(key);
    }
  } catch { /* inaccessible storage: loadSave still protects the primary slot */ }
}

export function withSaveLock(action) {
  if (!globalThis.navigator?.locks) return action();
  return navigator.locks.request(SAVE_KEY, async () => {
    // A lock grant can beat another renderer's queued storage notification.
    // Give that notification a turn before comparing the saved baseline.
    await new Promise(resolve => setTimeout(resolve, 25));
    return action();
  }).catch(() => false);
}

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonNegative = (value, fallback = 0) => Number.isFinite(value) && value >= 0 ? value : fallback;
const isId = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/i.test(value)
  && !['constructor', 'prototype', '__proto__'].includes(value);
const validRange = (range) => isRecord(range)
  && Number.isInteger(range.low) && Number.isInteger(range.high)
  && range.low >= 0 && range.high <= 127 && range.low <= range.high;

export function migrate(parsed) {
  if (!isRecord(parsed)) return defaultState();
  const base = defaultState();
  const merged = { ...base, ...parsed };
  const settings = isRecord(parsed.settings) ? parsed.settings : {};
  merged.settings = { ...base.settings, ...settings };
  merged.settings.muted = typeof settings.muted === 'boolean' ? settings.muted : base.settings.muted;
  merged.settings.vocalRange = validRange(settings.vocalRange)
    ? { ...settings.vocalRange } : { ...base.settings.vocalRange };
  merged.settings.micCalibrated = settings.micCalibrated === true && validRange(settings.vocalRange);
  merged.settings.inputLatencyMs = Number.isFinite(settings.inputLatencyMs) ? Math.round(Math.max(-80, Math.min(400, settings.inputLatencyMs))) : 0;
  merged.settings.noteIdMode = settings.noteIdMode === 'unaided' ? 'unaided' : 'guided';
  const resources = isRecord(parsed.resources) ? parsed.resources : {};
  merged.resources = { ...base.resources, ...resources };
  for (const key of Object.keys(base.resources)) merged.resources[key] = nonNegative(resources[key]);
  merged.stats = { ...base.stats };
  for (const k of Object.keys(base.stats)) {
    const old = isRecord(parsed.stats?.[k]) ? parsed.stats[k] : {};
    merged.stats[k] = { ...old, ...freshChallengeStats() };
    for (const key of Object.keys(freshChallengeStats())) merged.stats[k][key] = nonNegative(old[key]);
  }
  // A damaged entry must not prevent the rest of a save from loading. Keep
  // usable progress and discard only entries the renderer cannot consume.
  merged.collection = Array.isArray(parsed.collection) ? parsed.collection
    .filter((entry) => isRecord(entry) && isId(entry.speciesId))
    .map((entry) => ({ ...entry,
      rarity: ['common', 'uncommon', 'rare', 'epic', 'legendary'].includes(entry.rarity) ? entry.rarity : 'common',
    })) : [];
  merged.inventory = Object.fromEntries(Object.entries(isRecord(parsed.inventory) ? parsed.inventory : {})
    .filter(([id, count]) => isId(id) && Number.isInteger(count) && count >= 0));
  const placementIds = new Set();
  // A placement has a position as old 3D world metres (x, z), a garden-grid
  // cell [col, row] (illustrated settlement), or is kept in storage.
  const validCell = (c) => Array.isArray(c) && c.length === 2 && c.every((n) => Number.isInteger(n) && n >= 0 && n < 64);
  merged.placed = Array.isArray(parsed.placed) ? parsed.placed
    .filter((entry) => {
      if (!isRecord(entry) || !isId(entry.id) || !isId(entry.itemId) || placementIds.has(entry.id)) return false;
      const hasWorld = Number.isFinite(entry.x) && Number.isFinite(entry.z);
      if (!hasWorld && !validCell(entry.cell) && entry.stored !== true) return false;
      placementIds.add(entry.id);
      return true;
    })
    .map((entry) => {
      const out = { ...entry };
      if ('rotY' in out || Number.isFinite(out.x)) out.rotY = Number.isFinite(entry.rotY) ? entry.rotY : 0;
      if (out.cell !== undefined && !validCell(out.cell)) delete out.cell;
      if (out.stored !== undefined && out.stored !== true) delete out.stored;
      return out;
    }) : [];
  merged.achievements = Array.isArray(parsed.achievements) ? parsed.achievements.filter(isId) : [];
  merged.createdAt = nonNegative(parsed.createdAt, base.createdAt);
  merged.playTimeMs = nonNegative(parsed.playTimeMs);
  merged.seenIntro = parsed.seenIntro === true;
  merged.location = isId(parsed.location) ? parsed.location : 'settlement';
  merged.theory = migrateTheory(parsed.theory);
  merged.games = sanitizeGames(parsed.games);
  merged.jam = sanitizeJam(parsed.jam);
  merged.park = sanitizePark(parsed.park);
  merged.compositions = sanitizeCompositions(parsed.compositions);
  merged.composerDraft = sanitizeDraft(parsed.composerDraft);
  const w = isRecord(parsed.world) ? parsed.world : {};
  merged.world = {
    node: isId(w.node) ? w.node : null,
    greeted: w.greeted === true,                       // the first-time guide has finished (or was skipped)
    gift: w.gift === true,                             // the starter garden gift has been given
    companion: isId(w.companion) ? w.companion : null, // the friend chosen to walk with the player
  };
  merged.settings.readAloud = settings.readAloud === true;
  merged.settings.lastBackupAt = nonNegative(settings.lastBackupAt);
  merged.version = SAVE_VERSION;
  return merged;
}

const KEY_TEXT = /^[A-G](#|b)?$/;
function migrateTheory(raw) {
  const base = freshTheory();
  const t = isRecord(raw) ? raw : {};
  return {
    key: typeof t.key === 'string' && KEY_TEXT.test(t.key) ? t.key : base.key,
    readsMusic: t.readsMusic === true,
    chordsFound: Object.fromEntries(Object.entries(isRecord(t.chordsFound) ? t.chordsFound : {})
      .filter(([k, v]) => isId(k) && Number.isInteger(v) && v > 0)),
    quests: Object.fromEntries(Object.entries(isRecord(t.quests) ? t.quests : {}).filter(([k, v]) => isId(k) && v === true)),
    keysVisited: Array.isArray(t.keysVisited) ? [...new Set(t.keysVisited.filter((k) => typeof k === 'string' && KEY_TEXT.test(k)))] : [],
    progressions: nonNegative(t.progressions),
    unlocks: Array.isArray(t.unlocks) ? [...new Set(t.unlocks.filter(isId))] : [],
  };
}

export function resetState(backend) {
  try {
    const store = backend ?? globalThis.localStorage;
    store?.removeItem(SAVE_KEY);
  } catch {
    // The in-memory reset remains available even when browser storage is blocked.
  }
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
