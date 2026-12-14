// Keeping progress safe (pure rules; the settings sheet and Places show them).
// Safari can delete a website's saved data after about a week without a
// visit, so players there are nudged to add the game to the Home Screen and to
// make a backup file now and then. Nothing here touches storage.

export const BACKUP_REMIND_MS = 7 * 24 * 60 * 60 * 1000;

// The newest time something worth keeping was earned: a friend or a saved song.
export function newestProgressAt(state) {
  let newest = 0;
  for (const c of state?.collection ?? []) if (Number.isFinite(c?.caughtAt) && c.caughtAt > newest) newest = c.caughtAt;
  for (const s of state?.compositions ?? []) if (Number.isFinite(s?.savedAt) && s.savedAt > newest) newest = s.savedAt;
  return newest;
}

// A reminder is due when there is something to lose and either no backup was
// ever made, or the last one is over a week old and newer progress exists.
export function backupDue(state, now = Date.now()) {
  const hasProgress = (state?.collection?.length ?? 0) > 0 || (state?.compositions?.length ?? 0) > 0;
  if (!hasProgress) return false;
  const last = Number(state?.settings?.lastBackupAt) || 0;
  if (!last) return true;
  return now - last > BACKUP_REMIND_MS && newestProgressAt(state) > last;
}

// iPhone or iPad (every browser there uses Safari's engine), when the game is
// not already running as a Home Screen app. env is injectable for tests.
export function homeScreenTipNeeded(env = {}) {
  const ua = env.userAgent ?? globalThis.navigator?.userAgent ?? '';
  const touchMac = (env.platform ?? globalThis.navigator?.platform) === 'MacIntel'
    && (env.maxTouchPoints ?? globalThis.navigator?.maxTouchPoints ?? 0) > 1;
  if (!/iP(hone|ad|od)/.test(ua) && !touchMac) return false;
  let standalone = env.standalone;
  if (standalone === undefined) {
    try {
      standalone = globalThis.navigator?.standalone === true
        || globalThis.matchMedia?.('(display-mode: standalone)')?.matches === true;
    } catch { standalone = false; }
  }
  return !standalone;
}

// Ask the browser to keep this site's storage (no-op where unsupported).
// Resolves to true when storage is (now) persistent. Never throws.
export async function requestPersistentStorage(storage = globalThis.navigator?.storage) {
  try {
    if (!storage?.persist) return false;
    if (storage.persisted && await storage.persisted()) return true;
    return (await storage.persist()) === true;
  } catch {
    return false;
  }
}

export function lastBackupText(state) {
  const last = Number(state?.settings?.lastBackupAt) || 0;
  return last ? new Date(last).toLocaleDateString() : 'never';
}

// Another tab or window of the game wrote (or cleared) the save. Browsers send
// the 'storage' event only to the *other* pages of the site, never to the page
// that wrote, so this is how a second open copy of the game is noticed. A
// null key means all of the site's storage was cleared. Added in GREV v2.
export function otherTabChangedSave(event, key = 'pitchlings.save.v1') {
  if (!event || (event.key !== key && event.key !== null)) return false;
  if (event.key === null) return true;
  return event.newValue !== event.oldValue;
}
