// Backup export / import. Pure: builds and validates backup text. The settings
// screen does the file handling. An invalid or empty import never replaces the
// current save; a restore first keeps a copy of the save it replaces.
import { migrate, SAVE_KEY, defaultState } from '../core/storage.js';

export const BACKUP_APP = 'pitchlings';
export const BACKUP_FORMAT = 1;
export const BEFORE_RESTORE_KEY = `${SAVE_KEY}.before-restore`;

export function makeBackup(state, now = new Date()) {
  return JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now.toISOString(), save: state }, null, 1);
}

export function backupFileName(now = new Date()) {
  const d = now.toISOString().slice(0, 10);
  return `Pitchlings backup ${d}.json`;
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Returns { ok: true, state, summary } or { ok: false, error } — never throws.
export function parseBackup(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'The backup is empty.' };
  if (text.length > 2_000_000) return { ok: false, error: 'That file is too large to be a Pitchlings backup.' };
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'That is not a Pitchlings backup (it could not be read).' }; }
  if (!isRecord(data) || data.app !== BACKUP_APP || !isRecord(data.save)) {
    return { ok: false, error: 'That file is not a Pitchlings backup.' };
  }
  if (data.format > BACKUP_FORMAT) return { ok: false, error: 'This backup comes from a newer version of Pitchlings.' };
  const raw = data.save;
  if (!Number.isFinite(raw.version) || !Array.isArray(raw.collection) || !isRecord(raw.resources) || !isRecord(raw.settings)) {
    return { ok: false, error: 'The backup is missing saved progress.' };
  }
  const state = migrate(raw);
  return { ok: true, state, summary: summarize(state), exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null };
}

export function summarize(state) {
  const species = new Set(state.collection.map((c) => c.speciesId)).size;
  return `${species} creature friend${species === 1 ? '' : 's'}, ${state.resources.shards} ⭐, ${state.resources.notes} 🎵, `
    + `${state.placed.length} garden decoration${state.placed.length === 1 ? '' : 's'}, ${state.compositions?.length ?? 0} saved song${state.compositions?.length === 1 ? '' : 's'}`;
}

// false: no replacement; true: verified; 'uncertain': write returned but
// verification failed. Never retry or overwrite a concurrent writer here.
export function restoreBackup(store, newState) {
  let written = false;
  let prior, staged;
  try {
    const text = JSON.stringify(newState);
    const current = store.getItem(SAVE_KEY);
    if (current != null) {
      prior = store.getItem(BEFORE_RESTORE_KEY);
      store.setItem(BEFORE_RESTORE_KEY, current);
      staged = current;
      if (store.getItem(BEFORE_RESTORE_KEY) !== current) return false;
    }
    if (store.getItem(SAVE_KEY) !== current) return false;
    store.setItem(SAVE_KEY, text);
    written = true;
    return store.getItem(SAVE_KEY) === text ? true : 'uncertain';
  } catch {
    return written ? 'uncertain' : false;
  } finally {
    // A refused replacement must not turn Undo into a copy of the current game.
    if (!written && staged != null && prior != null && prior !== staged) {
      try {
        if (store.getItem(BEFORE_RESTORE_KEY) === staged) store.setItem(BEFORE_RESTORE_KEY, prior);
      } catch { /* the store can also refuse rollback; leave the primary alone */ }
    }
  }
}

// The copy kept by the last restore, if it still reads as a save. Returns
// { ok: true, state, summary } or { ok: false } — never throws.
export function readBeforeRestore(store) {
  try {
    const raw = store?.getItem(BEFORE_RESTORE_KEY);
    if (!raw) return { ok: false };
    const data = JSON.parse(raw);
    if (!isRecord(data) || !Array.isArray(data.collection) || !isRecord(data.resources)) return { ok: false };
    const state = migrate(data);
    return { ok: true, state, summary: summarize(state) };
  } catch {
    return { ok: false };
  }
}

// Undo the last restore: put the kept copy back. The progress it replaces is
// kept in its place (so an undo can itself be undone). Propagates the restore outcome.
export function undoRestore(store) {
  const prev = readBeforeRestore(store);
  if (!prev.ok) return false;
  return restoreBackup(store, prev.state);
}

// ---------- Start over (GREV v3, Vibe C4) ----------
// The words the player types to confirm, so a stray tap can never wipe a game.
export const START_OVER_WORDS = 'start over';
export function startOverConfirmed(text) {
  return typeof text === 'string' && text.trim().toLowerCase().replace(/\s+/g, ' ') === START_OVER_WORDS;
}

// A brand-new game that keeps this device's own choices (sound, tap timing,
// read-aloud, Note Names mode). Friends, resources, garden, songs, stats, the
// singing range and the guide all start fresh. Same save format as always.
export function freshStartState(current, fresh = defaultState()) {
  const old = isRecord(current?.settings) ? current.settings : {};
  for (const k of ['muted', 'readAloud']) if (typeof old[k] === 'boolean') fresh.settings[k] = old[k];
  if (Number.isFinite(old.inputLatencyMs)) fresh.settings.inputLatencyMs = old.inputLatencyMs;
  if (old.noteIdMode === 'guided' || old.noteIdMode === 'unaided') fresh.settings.noteIdMode = old.noteIdMode;
  return fresh;
}

// Write the fresh game the same way a restore does: the progress it replaces
// is kept as the before-restore copy, so "Undo last restore" brings it back.
// Propagates the restore outcome, including an uncertain write.
export function startOver(store, current) {
  return restoreBackup(store, freshStartState(current));
}
