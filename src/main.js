// Pitchlings entry point. Wires the music engine (audio, challenges, theory
// activities, saves) to the illustrated presentation shell (world map and
// Home Settlement). Presentation lives in src/shell + src/art; rules live in
// src/game, src/core and src/audio — so new art cannot break the learning.
import { AudioEngine } from './audio/engine.js';
import { loadState, saveState } from './core/storage.js';
import { catchableCreatures, creatureById } from './game/data/creatures.js';
import { buildableById } from './game/data/buildables.js';
import { CHORDS } from './core/notes.js';
import { placeById, migrateLocation } from './map/places.js';
import { migratePlacements, visiblePlacements } from './game/settlement.js';
import { openTheory, closeTheory } from './ui/theory/index.js';
import { startChallenge } from './game/challenges.js';
import { createMapView } from './shell/mapView.js';
import { createSettlementView } from './shell/settlementView.js';
import { installOverlayFocus } from './shell/overlays.js';
import { UI } from './ui/ui.js';

const $ = (s) => document.querySelector(s);

// ---------- state ----------
const engine = new AudioEngine();
const state = loadState();
engine.muted = state.settings.muted;
// Presentation migrations (documented in HANDOFF.md): 3D-era stop ids and
// world-coordinate placements map onto the illustrated map and garden grid.
state.location = migrateLocation(state.location);
state.placed = migratePlacements(state.placed);

let started = false;
let ui;
let saveTimer = null;
let warnedAboutSave = false;
function persist() {
  const ok = saveState(state);
  if (!ok && !warnedAboutSave) {
    warnedAboutSave = true;
    ui.toast('Saving is unavailable in this browser. Keep this tab open; progress may not survive reload.', 'bad');
  }
  return ok;
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 150);
}
// Overlays (challenge, theory, dialogs) pause nothing in the illustrated
// world; the hooks remain for the shared UI code.
const setFrozen = () => {};
const setUIBlocked = () => {};

ui = new UI({
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  playCreatureDemo,
  onRewards: () => { ui.updateResources(); },
  toggleBuild: () => openSettlement(), resetCamera: () => {}, toggleSound, setUIBlocked,
});
ui.updateResources();
ui.updateSoundBtn();
ui.updateMicBtn();

// ---------- creature sound demos (collection book) ----------
function playCreatureDemo(def) {
  const d = def.demo;
  if (!d || !engine.ctx) return;
  switch (d.kind) {
    case 'arpeggio': {
      const chord = CHORDS[d.chord] ?? CHORDS.major;
      engine.playSequence([...chord.map((s) => d.root + s), d.root + 12], { instrument: 'flute', noteDur: 0.42, gain: 0.5 });
      break;
    }
    case 'rhythm': engine.playRhythm(d.pattern, { bpm: d.bpm, gain: 0.6 }); break;
    case 'legato': engine.playSequence(d.notes.map((m) => ({ midi: m, dur: 0.55, gap: 0 })), { instrument: 'flute', noteDur: 0.55, gain: 0.5 }); break;
    case 'hold': engine.playNote(d.note, { instrument: 'voice', dur: d.seconds, gain: 0.55 }); break;
    case 'crescendo':
      for (let i = 0; i < 8; i++) engine.playNote(d.note, { instrument: 'voice', when: (i * d.seconds) / 8, dur: d.seconds / 8 * 0.95, gain: 0.08 + (i / 8) * 0.5 });
      break;
    case 'octave':
      engine.playNote(d.note, { instrument: 'bell', dur: 1.4, gain: 0.5 });
      engine.playNote(d.note + 12, { instrument: 'bell', when: 0.05, dur: 1.4, gain: 0.4 });
      break;
    case 'cadence':
      engine.playNote(d.from, { instrument: 'piano', dur: 0.6, gain: 0.5 });
      engine.playNote(d.to, { instrument: 'piano', when: 0.7, dur: 1.2, gain: 0.55 });
      break;
    default: engine.playNote(69, { instrument: 'bell', dur: 1, gain: 0.5 });
  }
}

function toggleSound() {
  state.settings.muted = !state.settings.muted;
  engine.setMuted(state.settings.muted);
  ui.updateSoundBtn();
  save();
}

// ---------- the illustrated world map ----------
const creatures = catchableCreatures();
const caughtIds = () => new Set(state.collection.map((c) => c.speciesId));
const itemIcons = () => visiblePlacements(state.placed).map((p) => buildableById(p.itemId)?.emoji).filter(Boolean);
let cancelChallenge = null;

const map = createMapView({
  root: $('#map-view'),
  creatures,
  getCaught: caughtIds,
  getItemIcons: itemIcons,
  onArrive: (id) => { state.location = id; save(); },
  onAction: (id) => startPlace(id),
});
map.render();
map.setPlace(state.location);

function startPlace(id) {
  const p = placeById(id);
  if (!p) return;
  if (p.kind === 'habitat') {
    const def = creatureById(p.creatureId);
    if (def) cancelChallenge = startChallenge(def, challengeCtx);
  } else if (p.kind === 'home') {
    openSettlement();
  } else {
    openTheory(p.kind, theoryCtx);
  }
}

// ---------- Home Settlement ----------
const settlement = createSettlementView({
  root: $('#settlement-view'),
  state, save,
  toast: (m, c) => ui.toast(m, c),
  onRewards: () => ui.updateResources(),
  onBack: () => closeSettlement(),
});
function openSettlement() {
  if (state.location !== 'settlement') { map.setPlace('settlement'); state.location = 'settlement'; save(); }
  map.hide();
  document.body.classList.add('in-settlement');
  settlement.open();
  $('#btn-build').classList.add('active');
}
function closeSettlement() {
  settlement.close();
  document.body.classList.remove('in-settlement');
  map.refresh(); // the garden on the map shows what was placed
  map.show();
  $('#btn-build').classList.remove('active');
}

// ---------- activity contexts ----------
async function ensureMic() { return ui.ensureTracker({ forChallenge: true }); }
function stopMic() { ui.stopMic(); }

const challengeCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  ensureMic, stopMic,
  openMicDialog: () => ui.showMicDialog(),
  onRewards: () => ui.updateResources(),
  onChallengeStart: (cancel) => { cancelChallenge = cancel; },
  // A newly befriended creature wakes up on the map.
  onChallengeEnd: () => { cancelChallenge = null; map.refresh(); },
  playCreatureDemo,
  allSpeciesCount: () => catchableCreatures().length,
};

// Shared by the Chord Workshop, Harmony Hall and Circle of Fifths.
const theoryCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  onRewards: () => ui.updateResources(),
  open: (kind) => { closeTheory(); openTheory(kind, theoryCtx); },
};

// Overlays behave as modal dialogs: focus moves in, the world behind is inert,
// Escape closes, focus returns.
installOverlayFocus({
  overlays: ['challenge-overlay', 'theory-overlay', 'collection-overlay', 'mic-overlay', 'modal-overlay'].map((id) => document.getElementById(id)),
  background: [$('#map-view'), $('#settlement-view'), $('#hud-top-right')], // toasts stay readable
});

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
  map.show();
  if (!state.seenIntro) {
    state.seenIntro = true;
    save();
    ui.modal('🎵 Welcome to Pitchlings! 🎵',
      `<p>Meet musical creatures, build chords, and grow your own musical settlement.</p>
       <p>• <b>Tap any place on the map</b> and you travel there along the path. Tap it again to arrive at once.<br/>
       • The card at the bottom starts that place's activity: creature challenges, the 🎹 Chord Workshop,
       🏛️ Harmony Hall and the 🔭 Circle of Fifths Observatory.<br/>
       • Sleepy creatures 💤 are waiting to be befriended.<br/>
       • 🔨 opens your 🏡 Home Settlement to decorate.</p>
       <p>🎙️ Singing challenges use your microphone (processed only on this device — never recorded or sent anywhere).</p>
       <p style="opacity:.8">Progress saves automatically on this device. 💾</p>`);
  }
};

// ---------- persistence ----------
function suspendSession() {
  cancelChallenge?.();
  ui.stopMic();
  engine.stopAll();
  closeTheory();
  persist();
}
window.addEventListener('pagehide', suspendSession);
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

// Tiny debug handle (development only; no secrets).
window.__pitchlings = { state, engine, map, settlement, version: '0.3.0-dev' };
