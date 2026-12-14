// Backup export / import. Pure: builds and validates backup text. The settings
// screen does the file handling. An invalid or empty import never replaces the
// current save; a restore first keeps a copy of the save it replaces.
import { migrate, SAVE_KEY } from '../core/storage.js';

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

// Write a validated backup. Keeps a copy of the current save first. Returns
// true only if the new save was really written; on failure the old save stays.
export function restoreBackup(store, newState) {
  try {
    const current = store.getItem(SAVE_KEY);
    if (current) store.setItem(BEFORE_RESTORE_KEY, current);
    store.setItem(SAVE_KEY, JSON.stringify(newState));
    return store.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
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
// kept in its place (so an undo can itself be undone). True only if written.
export function undoRestore(store) {
  const prev = readBeforeRestore(store);
  if (!prev.ok) return false;
  return restoreBackup(store, prev.state);
}
