// Pitchlings entry point. Wires the music engine (audio, challenges, theory
// activities, park games, saves) to the music-park presentation. Presentation
// lives in src/shell + src/art; rules live in src/game, src/park, src/core and
// src/audio — so new art cannot break the learning.
import { AudioEngine } from './audio/engine.js';
import { loadSave, saveState, SAVE_KEY, saveConflicted, withSaveLock, stageDeparture, finishDeparture } from './core/storage.js';
import { creatureById, CREATURES } from './game/data/creatures.js';
import { migratePlacements } from './game/settlement.js';
import { openTheory, closeTheory } from './ui/theory/index.js';
import { startChallenge } from './game/challenges.js';
import { createSettlementView } from './shell/settlementView.js';
import { createParkView, renderActivityList } from './shell/parkView.js';
import { installOverlayFocus } from './shell/overlays.js';
import { UI } from './ui/ui.js';
import { activityById, modeById, zoneForLocation, zoneById, activityForCreature, allModes } from './park/catalog.js';
import { isBefriended as befriended, checkTheoryCreatures, activityStars, jamModes, pickJamRounds, JAM_MIN_MODES, JAM_ROUNDS } from './park/progress.js';
import { playCreatureDemo as demo, playActivityDemo } from './park/demos.js';
import { openGame, closeGame, activeGame, openJam } from './park/gameHost.js';
import { openComposer, closeComposer, pauseComposer } from './park/composer.js';
import { openBandstand, closeBandstand } from './park/bandstand.js';
import { cancelTiming, renderSettings } from './park/settings.js';
import { summarize } from './park/backup.js';
import { createSpeech } from './ui/speech.js';
import { chunkyCreature } from './art/chunky.js';
import { owns } from './game/settlement.js';
import { TUTORIAL } from './world/follow.js';
import { registerOffline } from './offline.js';
import { backupDue, requestPersistentStorage, otherTabChangedSave } from './park/saveSafety.js';

const $ = (s) => document.querySelector(s);

// ---------- state ----------
const engine = new AudioEngine();
const firstLoad = loadSave();
const loaded = firstLoad.status === 'unavailable' ? loadSave() : firstLoad;
const state = loaded.state;
if (loaded.status === 'ok') $('#start-status').textContent = summarize(state);
// A save that could not be read was copied aside first (storage.js). If even
// the copy failed, never overwrite the original text this visit.
const keepDamagedSave = loaded.status === 'damaged' && !loaded.kept;
engine.muted = state.settings.muted;
// Presentation migrations (documented in HANDOFF.md): old map / 3D stop ids
// become park zones; world-coordinate placements map onto the garden grid.
state.location = zoneForLocation(state.location);
state.placed = migratePlacements(state.placed);

let started = false;
let ui;
let saveTimer = null;
let warnedAboutSave = false;
let savesFrozen = false; // set while a restored backup reloads the page
// Another open tab or window of the game saved. From then on this page stops
// saving, so it can never write its older progress over the newer save; a
// reload picks up the latest (GREV v2, Z.ai #4).
let otherTabSaved = false;
// True only when the progress really was written: the Composer says "saved" on the strength of it.
function persist(verifyBaseline = false) {
  return withSaveLock(() => persistLocked(verifyBaseline));
}
function persistLocked(verifyBaseline = false) {
  if (savesFrozen || keepDamagedSave || otherTabSaved) return false;
  const ok = saveState(state, undefined, verifyBaseline === true);
  // This window was asleep while another one saved: nothing was written. Stop here too, and say so.
  if (ok) finishDeparture();
  if (!ok && saveConflicted(state)) { stopForOtherTab(); return false; }
  // Before Play the toast area is hidden, so a warning then would be lost;
  // the play-time save after Play warns instead (GREV v2, Z.ai #15).
  if (!ok && started && !warnedAboutSave) {
    warnedAboutSave = true;
    ui.toast('Saving is unavailable in this browser. Keep this tab open; progress may not survive reload.', 'bad');
  }
  return ok;
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 150);
}
// Hooks the activities call while a panel is open. The world needs nothing
// here (overlays make it inert and launch() quiets it). Double taps cannot
// score twice: each challenge round is guarded by its own roundOpen/finished
// flags (challenges.js finishRound; tests/noteIdFlow.test.js "double tap").
const setFrozen = () => {};
const setUIBlocked = () => {};
const playCreatureDemo = (def) => { speech.cancel(); demo(engine, def); };
const isBefriended = (id) => befriended(state, id);
// Stars on a station: one per challenge won, up to three per mode (see progress.js).
const starsFor = (activity) => activityStars(state, activity, (cid) => creatureById(cid)?.challenge?.type ?? null);
// Read-aloud (off unless the player turns it on with 🗣️).
const speech = createSpeech({ isOn: () => state.settings.readAloud === true });
const speak = (text) => speech.speak(text);
// Creature pictures in panels: the 3D model when the world is running, the flat drawing otherwise.
const creatureArt = (def, opts = {}) => {
  const mood = opts.mood ?? 'awake';
  return (world && world.portraitImg(def, mood === 'awake' ? 'awake' : 'asleep')) || chunkyCreature(def, { prop: false, ...opts, mood });
};

ui = new UI({
  engine, state, save, persist,
  onSettingsClose: () => cancelTiming($('#settings-body')),
  toast: (m, c) => ui.toast(m, c),
  playCreatureDemo,
  onRewards: () => { ui.updateResources(); },
  toggleBuild: () => (world ? walkTo('garden') : openSettlement()), resetCamera: () => {}, toggleSound, setUIBlocked,
  creatureArt,
  // Choose which friend walks with you in the world.
  companion: () => (world ? world.companion?.id ?? null : undefined),
  setCompanion: (def) => { state.world.companion = def.id; save(); world?.refresh(); ui.toast(`${def.emoji} ${def.name} is walking with you.`, 'good'); },
  // In the world, a creature's game is reached by walking to its station.
  launchCreature: (def) => {
    const hit = activityForCreature(def.id);
    if (!hit) return;
    if (world) { ui.setOverlayVisible('collection-overlay', false); walkTo(hit.activity.id); }
    else launch(hit.activity.id, hit.activity.modes.length > 1 ? hit.mode.id : undefined);
  },
});
ui.updateResources();
ui.updateSoundBtn();
ui.updateMicBtn();

function toggleSound() {
  state.settings.muted = !state.settings.muted;
  engine.setMuted(state.settings.muted);
  ui.updateSoundBtn();
  save();
}

// ---------- the park ----------
const park = createParkView({
  root: $('#park-view'),
  isBefriended,
  onLaunch: (activityId, modeId) => launch(activityId, modeId),
  onDemo: (activityId) => {
    const a = activityById(activityId);
    const host = a?.modes.find((m) => m.creature);
    playActivityDemo(engine, activityId, host ? creatureById(host.creature) : null);
  },
  onZone: (zoneId) => { state.location = zoneId; save(); },
  getContinue: () => {
    const a = activityById(state.park.lastActivity);
    if (!a) return null;
    const mode = a.modes.find((m) => m.id === state.park.lastMode);
    return { activity: a.id, mode: mode?.id, title: mode && a.modes.length > 1 ? `${a.title} · ${mode.title}` : a.title };
  },
});

// Once there is a friend to lose, ask the browser to keep this site's storage
// (Safari and others may otherwise clear it). Asked at most once per visit.
let askedPersist = false;
function protectSave() {
  if (askedPersist || !state.collection.length) return;
  askedPersist = true;
  requestPersistentStorage().catch(() => {});
}

let cancelChallenge = null;
function afterActivity() {
  protectSave();
  const newly = checkTheoryCreatures(state);
  for (const id of newly) {
    const def = creatureById(id);
    ui.toast(`${def.emoji} ${def.name} befriended through your theory work!`, 'good');
  }
  if (newly.length) save();
  ui.updateResources();
  if (world) world.refresh(); else park.refresh();
}

// ---------- the walkable 3D world (the main game) ----------
// Loaded alongside the title screen; the park view is only the fallback for
// browsers without WebGL.
let world = null;
const worldModule = import('./world/worldView.js').catch((err) => { console.error('3D world unavailable:', err); return null; });
function walkTo(activityId) {
  if (!world) { launch(activityId); return; } // no 3D world: open the activity directly
  closeAllSheets();
  if (document.body.classList.contains('in-settlement')) closeSettlement();
  const a = activityById(activityId);
  if (world.walkTo(activityId) && a) ui.toast(`🚶 Walking to ${a.icon} ${a.title}`);
}

// Every advertised activity launches from here (stations, the guide, the
// fallback park). opts.start === 'practice' goes straight into a practice round.
function launch(activityId, modeId, opts = {}) {
  const a = activityById(activityId);
  if (!a) return;
  closeAllSheets();
  speech.cancel();
  engine.stopAll?.(); // nothing from the world (a tune, a fanfare, a demo) may sound into an activity
  world?.quiet?.();
  const mode = (modeId && a.modes.find((m) => m.id === modeId)) || a.modes[0];
  state.park.lastActivity = a.id;
  state.park.lastMode = modeId ? mode.id : null;
  save();
  if (!world && park.zone !== a.zone && a.engine !== 'garden') park.showZone(a.zone);
  switch (a.engine) {
    case 'challenge': {
      const def = creatureById(mode.creature);
      if (def) cancelChallenge = startChallenge(def, challengeCtx);
      break;
    }
    case 'theory': openTheory(a.kind, theoryCtx); break;
    case 'game': openGame({ activity: a, modeId, ctx: gameCtx, start: opts.start }); break;
    case 'compose': openComposer({ activity: a, ctx: gameCtx }); break;
    case 'garden': openSettlement(); break;
    case 'bandstand':
      openBandstand({ activity: a, ctx: gameCtx, onWalkTo: world ? (id) => walkTo(id) : null,
        onPerform: world ? (song) => world.perform(song) : null });
      break;
    default: break;
  }
}

// The first-time guide's gift, given once when its game is first won (even a practice round).
function tutorialWin(modeId) {
  if (!world || state.world.greeted) return;
  if (!world.tutorialEvent('win', modeId)) return;
  state.world.greeted = true;
  state.resources.shards += TUTORIAL.gift;
  persist();
  ui.updateResources();
  ui.toast(`🎁 Penta gave you ${TUTORIAL.gift} ⭐ for your garden!`, 'good');
  protectSave();
}

function closeAllSheets() {
  ui.setOverlayVisible('activities-overlay', false);
  ui.setOverlayVisible('collection-overlay', false);
  ui.setOverlayVisible('settings-overlay', false);
  // The microphone dialog too, so it is never left open under an activity
  // (closing it also stops the microphone; stopMic is safe to repeat).
  if (!$('#mic-overlay').classList.contains('hidden')) ui.closeMicDialog();
}

// ---------- Home Settlement garden ----------
const settlement = createSettlementView({
  root: $('#settlement-view'),
  state, save,
  toast: (m, c) => ui.toast(m, c),
  onRewards: () => ui.updateResources(),
  onBack: () => closeSettlement(),
});
function openSettlement() {
  closeAllSheets();
  state.location = 'settlement';
  save();
  if (owns(state, 'flower-patch') && !state.placed.length) ui.toast('🎁 A Flower Patch is yours. Pick it below, then tap a spot.', 'good');
  if (world) world.hide(); else park.hide();
  document.body.classList.add('in-settlement');
  settlement.open();
  setDock('garden');
}
function closeSettlement(toPark = false) {
  if (!document.body.classList.contains('in-settlement')) return;
  settlement.close();
  document.body.classList.remove('in-settlement');
  if (world) { world.show(); world.refresh(); setDock(null); return; }
  park.show();
  if (toPark) park.showHome(); else park.showZone('settlement');
  setDock(toPark ? 'park' : null);
}

// ---------- dock (always available) ----------
function setDock(which) {
  for (const [id, key] of [['dock-park', 'park'], ['dock-all', 'all'], ['btn-collection', 'creatures'], ['btn-build', 'garden']]) {
    const b = document.getElementById(id);
    b.classList.toggle('active', key === which);
    if (key === which) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
}
$('#dock-park').onclick = () => {
  if (world) { openPlaces(); return; }
  closeAllSheets();
  if (document.body.classList.contains('in-settlement')) closeSettlement(true);
  park.showHome();
  setDock('park');
};
$('#dock-all').onclick = () => {
  closeAllSheets();
  renderActivityList($('#activities-body'), { isBefriended, starsFor, onLaunch: (id) => launch(id) });
  addJamCard($('#activities-body'));
  addSafetyCard($('#activities-body'));
  ui.setOverlayVisible('activities-overlay', true);
};
// ---------- the mixed jam (a short mix of games you have already won) ----------
function jamPool() {
  return jamModes(state, allModes()).map((m) => ({ ...m, activityIcon: activityById(m.activity)?.icon ?? '' }));
}
function startJam() {
  const pool = jamPool();
  if (pool.length < JAM_MIN_MODES) { ui.toast(`Win the 🏆 challenge in ${JAM_MIN_MODES} games to unlock a mixed jam.`); return; }
  closeAllSheets();
  speech.cancel();
  engine.stopAll?.();
  world?.quiet?.();
  openJam({ rounds: pickJamRounds(pool), ctx: { ...gameCtx, onJamAgain: startJam } });
}
function addJamCard(container) {
  const pool = jamPool();
  const ready = pool.length >= JAM_MIN_MODES;
  const card = document.createElement('section');
  card.className = `jam-card${ready ? '' : ' locked'}`;
  card.innerHTML = `<div class="jam-text"><b>🎶 Mixed jam</b><small>${ready
    ? `${JAM_ROUNDS} quick rounds from games you have won${state.jam?.best ? ` · best ${state.jam.best}/${JAM_ROUNDS}` : ''}`
    : `Win the 🏆 challenge in ${JAM_MIN_MODES} games to unlock (${pool.length}/${JAM_MIN_MODES})`}</small></div>
    <button type="button" class="ch-btn${ready ? ' primary' : ''}" ${ready ? '' : 'disabled'}>${ready ? '▶ Jam' : '🔒'}</button>`;
  card.querySelector('button').onclick = startJam;
  container.prepend(card);
}
// A backup reminder on top of the list, only when one is due (saveSafety.js).
function addSafetyCard(container) {
  if (!backupDue(state)) return;
  const card = document.createElement('section');
  card.className = 'safe-card'; // not .jam-card: the jam e2e script clicks the first .jam-card
  card.innerHTML = `<div class="jam-text"><b>💾 Keep your progress safe</b><small>${state.settings.lastBackupAt
    ? 'You have new progress since your last backup.' : 'Make a backup so your friends are never lost.'}</small></div>
    <button type="button" class="ch-btn primary">Back up</button>`;
  card.querySelector('button').onclick = openSettings;
  container.prepend(card);
}
// Places: every activity, grouped by region; choosing one walks there.
function openPlaces() {
  closeAllSheets();
  $('#activities-title').textContent = '🧭 Places — choose one and walk there';
  renderActivityList($('#activities-body'), { isBefriended, starsFor, onLaunch: (id) => walkTo(id) });
  addJamCard($('#activities-body'));
  addSafetyCard($('#activities-body'));
  ui.setOverlayVisible('activities-overlay', true);
}
$('#activities-close').onclick = () => ui.setOverlayVisible('activities-overlay', false);
function openSettings() {
  closeAllSheets();
  warnedAboutSave = false; // if saving still fails, say so again (GREV v2, Z.ai #11)
  renderSettings($('#settings-body'), settingsCtx);
  ui.setOverlayVisible('settings-overlay', true);
}
$('#btn-settings').onclick = openSettings;
$('#settings-close').onclick = () => ui.setOverlayVisible('settings-overlay', false);
for (const id of ['activities-overlay', 'settings-overlay']) {
  $(`#${id}`).addEventListener('click', (e) => { if (e.target.id === id) ui.setOverlayVisible(id, false); });
}

// ---------- activity contexts ----------
async function ensureMic() { speech.cancel(); return ui.ensureTracker({ forChallenge: true }); }
function stopMic() { ui.stopMic(); }

const challengeCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  ensureMic, stopMic,
  creatureArt,
  speak, speechOn: () => state.settings.readAloud === true,
  openMicDialog: (after) => ui.showMicDialog(after),
  onRewards: () => ui.updateResources(),
  onChallengeStart: (cancel) => { cancelChallenge = cancel; },
  onChallengeEnd: () => { cancelChallenge = null; afterActivity(); },
  playCreatureDemo,
  allSpeciesCount: () => CREATURES.length,
};

// Shared by the Chord Workshop, Harmony Hall and Circle of Fifths.
const theoryCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  onRewards: () => ui.updateResources(),
  open: (kind) => { closeTheory(); openTheory(kind, theoryCtx); },
  onClose: () => afterActivity(),
};

const gameCtx = {
  engine, state, save,
  persist, // PL-4: a game that tells the player "saved" checks that it really was
  toast: (m, c) => ui.toast(m, c),
  stopMic,
  releaseMic: (tracker) => {
    if (ui.micTracker !== tracker) return false;
    ui.stopMic();
    return true;
  },
  // Park games with singing modes (directive M) use the same verified mic path
  // as the Sing It Back challenge; the host stops the mic between rounds.
  ensureMic,
  openMicDialog: (after) => ui.showMicDialog(after),
  playCreatureDemo,
  isBefriended,
  creatureArt,
  speak, speechOn: () => state.settings.readAloud === true,
  // A correct practice round or a won challenge in the guide's game ends the tutorial.
  onPracticeRound: (modeId, ok) => { if (ok) tutorialWin(modeId); },
  onRunWon: (modeId) => tutorialWin(modeId),
  onRewards: () => ui.updateResources(),
  onClose: () => afterActivity(),
};

const settingsCtx = {
  engine, state, save, persist,
  toast: (m, c) => ui.toast(m, c),
  toggleSound: () => { toggleSound(); renderSettings($('#settings-body'), settingsCtx); },
  openMic: () => { ui.setOverlayVisible('settings-overlay', false); ui.showMicDialog(); },
  // A restored backup must not be overwritten by this page's own save on unload.
  isFrozen: () => savesFrozen,
  replaceLocked: action => withSaveLock(() => persistLocked(true) && action()),
  freezeSaves: (frozen = true) => { savesFrozen = frozen; clearTimeout(saveTimer); },
  // Shown in Settings (GREV v3, Vibe C1, C7).
  otherTabSaved: () => otherTabSaved,
  micStatus: () => ui?.micStatus,
};

// Overlays behave as modal dialogs: focus moves in, the park behind is inert,
// Escape closes, focus returns.
installOverlayFocus({
  overlays: ['challenge-overlay', 'theory-overlay', 'game-overlay', 'activities-overlay', 'settings-overlay',
    'collection-overlay', 'mic-overlay', 'modal-overlay'].map((id) => document.getElementById(id)),
  background: [$('#world-view'), $('#park-view'), $('#settlement-view'), $('#topbar'), $('#dock')], // toasts stay readable
});

// ---------- starter gift: the garden never starts as an empty, unaffordable field ----------
if (!state.world.gift) {
  state.world.gift = true;
  if (!Object.keys(state.inventory).length && !state.placed.length) state.inventory['flower-patch'] = 1;
}

// ---------- read-aloud toggle ----------
function updateSpeakBtn() {
  const b = $('#btn-speak');
  const on = state.settings.readAloud === true;
  b.classList.toggle('active', on);
  b.setAttribute('aria-pressed', String(on));
  b.title = on ? 'Read aloud is on' : 'Read aloud is off';
  b.classList.toggle('hidden', !speech.supported);
}
$('#btn-speak').onclick = () => {
  state.settings.readAloud = !state.settings.readAloud;
  save();
  updateSpeakBtn();
  if (state.settings.readAloud) speech.speak('Read aloud is on. I will read instructions and answers to you.', { force: true });
  else speech.cancel();
  ui.toast(state.settings.readAloud ? '🗣️ Read aloud is on.' : '🗣️ Read aloud is off.');
};
updateSpeakBtn();

// ---------- title screen ----------
$('#btn-start').onclick = async () => {
  if (started) return;
  const startButton = $('#btn-start');
  startButton.disabled = true;
  try {
    const audioReady = await engine.start();
    if (!audioReady) throw new Error('Audio could not start');
  } catch {
    startButton.disabled = false;
    $('#start-status').textContent = 'Sound could not start. Tap Play to retry, or open this link directly in Safari or Chrome.';
    return;
  }
  started = true;
  $('#title-screen').classList.add('hidden');
  ui.show();
  $('#topbar').classList.remove('hidden');
  $('#dock').classList.remove('hidden');
  const mod = await worldModule;
  if (mod?.webglAvailable()) {
    try {
      world = mod.createWorldView({
        root: $('#world-view'), state, engine, isBefriended, speak, starsFor,
        onEnter: (id, opts = {}) => launch(id, opts.mode, opts),
        onTutorial: (what) => { if (what === 'skip') { state.world.greeted = true; save(); } },
        onDemo: (id) => {
          const a = activityById(id);
          const host = a?.modes.find((m) => m.creature);
          playActivityDemo(engine, id, host ? creatureById(host.creature) : null);
        },
        onPosition: (node, zone) => { state.world.node = node; state.location = zone; save(); },
      });
    } catch (err) { console.error('3D world failed to start:', err); world = null; $('#world-view').innerHTML = ''; }
  }
  if (world) {
    document.body.classList.add('in-world');
    $('#dock-park').innerHTML = '<span aria-hidden="true">🧭</span><b>Places</b>';
    $('#dock-all').classList.add('hidden');
    world.show();
  } else {
    park.show();
    park.showHome();
    setDock('park');
  }
  // In the world a new player is met by the guide (Penta), not a page of text.
  if (!state.seenIntro && world) { state.seenIntro = true; save(); }
  if (!state.seenIntro) {
    state.seenIntro = true;
    save();
    ui.modal('🎵 Welcome to Pitchlings Park! 🎵',
      `<p>Meet musical creatures and play your way through music.</p>
       <p>• <b>Tap a place</b> in the park to see its activities, then tap <b>▶ Play</b>.<br/>
       • <b>🎯 All activities</b> at the bottom jumps straight to any game.<br/>
       • Each game starts with free <b>🧭 Practice</b>; win the <b>🏆 Challenge</b> to befriend its creature.<br/>
       • <b>📖 Creatures</b> shows your friends, <b>🏡 Garden</b> is yours to decorate.</p>
       <p>🎙️ Singing games use your microphone (processed only on this device — never recorded or sent anywhere).</p>
       <p style="opacity:.8">Progress saves automatically on this device. Make a backup any time in ⚙️ Settings. 💾</p>`);
  }
  if (loaded.status === 'damaged') {
    ui.modal('💾 Your save could not be read',
      loaded.kept
        ? `<p>The saved progress on this device was damaged, so the game started fresh.</p>
           <p>A copy of the damaged save was kept. If you have a backup, restore it in ⚙️ <b>Settings</b>.</p>`
        : `<p>The saved progress on this device was damaged, so the game started fresh.</p>
           <p>To keep the damaged save as it is, <b>this visit will not be saved</b>. If you have a backup, restore it in ⚙️ <b>Settings</b>.</p>`);
  }
  if (otherTabSaved) showOtherTabNotice();
  else persist(); // Retry a failed title-screen migration while warnings are visible.
};

// ---------- persistence ----------
function suspendSession() {
  speech.cancel();
  cancelChallenge?.();
  if (activeGame()) ui.toast('Game paused. Any unfinished round was not scored.');
  closeGame();
  pauseComposer(); // PL-2: quiet, not closed; the song stays on screen and in the save
  closeBandstand();
  ui.stopMic();
  engine.stopAll();
  closeTheory();
  if (!savesFrozen && !keepDamagedSave && !otherTabSaved) stageDeparture(state);
  persist();
}
window.addEventListener('pagehide', suspendSession);
// A second open copy of the game saved (GREV v2, Z.ai #4). Stop saving here
// and say so once; the player keeps the other tab or reloads this one.
window.addEventListener('storage', (e) => {
  if (otherTabSaved || !otherTabChangedSave(e, SAVE_KEY)) return;
  stopForOtherTab();
});
function stopForOtherTab() {
  otherTabSaved = true;
  clearTimeout(saveTimer);
  if (!started) return; // the title screen has nothing to lose; Play shows the message
  showOtherTabNotice();
}
function showOtherTabNotice() {
  ui.modal('💾 Pitchlings is open somewhere else',
    `<p>Your progress was just saved from another tab or window.</p>
     <p>So nothing gets mixed up, <b>this tab has stopped saving</b>.</p>
     <p>Keep playing in the other one, or reload here to carry on with the latest progress.</p>
     <div class="kbd-row"><button class="ch-btn primary" id="other-tab-reload" type="button">🔄 Reload</button></div>`);
  const b = document.getElementById('other-tab-reload');
  if (b) b.onclick = () => location.reload();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspendSession();
  else if (started) engine.start().catch(() => {});
});
// iOS may suspend playback after a microphone/audio-route interruption. Retry
// from the next actual gesture, which also satisfies autoplay restrictions.
document.addEventListener('pointerdown', () => {
  if (started && engine.ctx?.state !== 'running') engine.start().catch(() => {});
}, { capture: true, passive: true });
setInterval(() => {
  if (!started || document.hidden) return;
  state.playTimeMs += 10000;
  persist();
}, 10000);
persist(); // write the migrated save once

// Tiny debug handle used by the browser tests (no secrets). Only in the dev
// server, with ?test=1, or under browser automation (the e2e scripts), so the
// public game does not hand its save and engine to the console.
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const debugHandle = (() => {
  try {
    return !!import.meta.env?.DEV || navigator.webdriver === true || new URLSearchParams(location.search).get('test') === '1';
  } catch { return false; }
})();
if (debugHandle) {
  window.__pitchlings = { state, engine, park, settlement, launch, startJam, ui, version: APP_VERSION, zoneById, modeById, activityById, get world() { return world; } };
}

// Home-screen install and offline play (built game on https or localhost only).
// (This module loads after the title screen, often after the page's load event.)
async function checkOffline() {
  document.documentElement.dataset.offlineReady = String(await registerOffline());
}
if (document.readyState === 'complete') checkOffline(); else window.addEventListener('load', checkOffline);
