// Pitchlings entry point: renderer, world, player, input, audio, state, UI.
import * as THREE from 'three';
import { AudioEngine } from './audio/engine.js';
import { loadState, saveState } from './core/storage.js';
import { catchableCreatures, creatureById } from './game/data/creatures.js';
import { CHORDS, midiToName } from './core/notes.js';
import { buildWorld } from './world/world.js';
import { Player } from './world/player.js';
import { trailRoute, destinationPoint, nearestStop } from './world/navigation.js';
import { buildStops, isStopId, HUB_STOP } from './world/stops.js';
import { openTheory, closeTheory } from './ui/theory/index.js';
import { BuildingSystem } from './game/building.js';
import { startChallenge } from './game/challenges.js';
import { UI } from './ui/ui.js';

const $ = (s) => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------- boot ----------
const container = $('#game-canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd0ff);

const world = buildWorld(scene);
const player = new Player(scene, world);

const engine = new AudioEngine();
const state = loadState();
engine.muted = state.settings.muted;

let started = false;
let challengeFrozen = false;
let uiBlocked = false;
let frozen = true;
let ui;
world.frozen = true;
function refreshPause() {
  frozen = !started || challengeFrozen || uiBlocked || document.hidden;
  world.frozen = frozen;
}
const setFrozen = (v) => {
  challengeFrozen = v;
  refreshPause();
};
const setUIBlocked = (v) => { uiBlocked = v; refreshPause(); };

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

const building = new BuildingSystem({
  scene, world, state, save,
  toast: (m, c) => ui.toast(m, c),
  onChange: () => ui.updateResources(),
});
building.setCamera(player.camera);

ui = new UI({
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  playCreatureDemo,
  onRewards: () => ui.updateResources(),
  toggleBuild: () => buildButton(), resetCamera: () => {}, toggleSound, setUIBlocked,
});
ui.updateResources();
ui.updateSoundBtn();
ui.updateMicBtn();

// ---------- creature sound demos (encyclopedia) ----------
function playCreatureDemo(def) {
  const d = def.demo;
  if (!d || !engine.ctx) return;
  switch (d.kind) {
    case 'arpeggio': {
      const chord = CHORDS[d.chord] ?? CHORDS.major;
      const notes = [...chord.map((s) => d.root + s), d.root + 12];
      engine.playSequence(notes, { instrument: 'flute', noteDur: 0.42, gain: 0.5 });
      break;
    }
    case 'rhythm':
      engine.playRhythm(d.pattern, { bpm: d.bpm, gain: 0.6 });
      break;
    case 'legato':
      engine.playSequence(d.notes.map((m) => ({ midi: m, dur: 0.55, gap: 0 })), { instrument: 'flute', noteDur: 0.55, gain: 0.5 });
      break;
    case 'hold':
      engine.playNote(d.note, { instrument: 'voice', dur: d.seconds, gain: 0.55 });
      break;
    case 'crescendo': {
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        engine.playNote(d.note, { instrument: 'voice', when: (i * d.seconds) / steps, dur: d.seconds / steps * 0.95, gain: 0.08 + (i / steps) * 0.5 });
      }
      break;
    }
    case 'octave':
      engine.playNote(d.note, { instrument: 'bell', dur: 1.4, gain: 0.5 });
      engine.playNote(d.note + 12, { instrument: 'bell', when: 0.05, dur: 1.4, gain: 0.4 });
      break;
    case 'cadence':
      engine.playNote(d.from, { instrument: 'piano', dur: 0.6, gain: 0.5 });
      engine.playNote(d.to, { instrument: 'piano', when: 0.7, dur: 1.2, gain: 0.55 });
      break;
    default:
      engine.playNote(69, { instrument: 'bell', dur: 1, gain: 0.5 });
  }
}

// ---------- microphone context for challenges ----------
async function ensureMic() {
  return ui.ensureTracker({ forChallenge: true });
}
function stopMic() { ui.stopMic(); }

// ---------- build mode (only at the Home Plot) ----------
let buildMode = false;
function setBuildMode(on) {
  if (on === buildMode) return;
  buildMode = on;
  $('#hud').classList.toggle('building', buildMode);
  $('#btn-build').classList.toggle('active', buildMode);
  $('#build-bar').classList.toggle('hidden', !buildMode);
  building.setActive(buildMode);
  // The fixed camera frames the whole plot while building.
  player.focus = buildMode ? { x: world.plot.x, z: world.plot.z } : null;
  if (buildMode) ui.banner('🔨 Pick an item, then tap inside the 🏠 Home Plot fence. Tap a placed item to move/remove.', 0);
  else $('#objective-banner').classList.add('hidden');
  renderTrailUi();
}
let buildOnArrival = false;
// The 🔨 HUD button: build here, or walk to the Home Plot and start building.
function buildButton() {
  if (buildMode) { setBuildMode(false); return; }
  if (currentStop === 'plot') { setBuildMode(true); return; }
  buildOnArrival = true;
  goTo('plot');
}

function toggleSound() {
  state.settings.muted = !state.settings.muted;
  engine.setMuted(state.settings.muted);
  ui.updateSoundBtn();
  save();
}

// ---------- canvas pointer → building ----------
renderer.domElement.addEventListener('pointermove', (e) => {
  if (buildMode && !frozen) building.onPointerMove(e.clientX, e.clientY, renderer.domElement);
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (buildMode && !frozen) building.onPointerDown(e.clientX, e.clientY, renderer.domElement);
});
$('#build-exit').onclick = () => setBuildMode(false);
$('#build-move').onclick = () => building.moveSelected();
$('#build-remove').onclick = () => building.removeSelected();
$('#build-cancel').onclick = () => { building.selectedPlaced = null; document.getElementById('build-actions').classList.add('hidden'); };

// ---------- guided trails ----------
// The avatar is always at a stop or walking the trail between two stops.
// One tap on a stop walks there; a second tap skips the walk.
const stops = buildStops(catchableCreatures());
const stopById = (id) => stops.find((s) => s.id === id) ?? null;
let currentStop = isStopId(stops, state.location) ? state.location : HUB_STOP;
let travelingTo = null;
{
  const p = destinationPoint(world.nav, currentStop) ?? destinationPoint(world.nav, HUB_STOP);
  player.teleportTo(p.x, p.z);
}

function goTo(id) {
  if (frozen || buildMode || !stopById(id)) return;
  if (travelingTo === id) { player.finishTravel(); return; }
  if (!travelingTo && currentStop === id) { pulseStopCard(); return; } // chips only travel; the card button starts things
  const route = trailRoute(world.nav, player.pos, id);
  if (!route) return;
  travelingTo = id;
  currentStop = null;
  player.setTravelRoute(route);
  renderTrailUi();
}

function arrive() {
  currentStop = travelingTo ?? currentStop ?? HUB_STOP;
  travelingTo = null;
  state.location = currentStop;
  save();
  renderTrailUi();
  if (buildOnArrival && currentStop === 'plot') setBuildMode(true);
  buildOnArrival = false;
}

let cancelChallenge = null;
function activateStop(id) {
  const stop = stopById(id);
  if (!stop || frozen || travelingTo || currentStop !== id) return;
  if (stop.kind === 'challenge') {
    const def = creatureById(stop.creatureId);
    if (def) cancelChallenge = startChallenge(def, challengeCtx);
  } else if (stop.kind === 'build') {
    setBuildMode(true);
  } else if (['workshop', 'hall', 'circle'].includes(stop.kind)) {
    openTheory(stop.kind, theoryCtx);
  }
}

function pulseStopCard() {
  const card = $('#stop-card');
  card.classList.remove('pulse');
  void card.offsetWidth; // restart the animation
  card.classList.add('pulse');
}

const caughtIds = () => new Set(state.collection.map((c) => c.speciesId));
function renderTrailUi() {
  const bar = $('#trail-bar');
  const caught = caughtIds();
  bar.innerHTML = '';
  for (const stop of stops) {
    const b = document.createElement('button');
    b.className = 'stop-chip';
    b.dataset.stop = stop.id;
    if (stop.id === currentStop) b.classList.add('here');
    if (stop.id === travelingTo) b.classList.add('going');
    const done = stop.kind === 'challenge' && caught.has(stop.creatureId);
    b.innerHTML = `<span class="stop-icon" aria-hidden="true">${stop.icon}</span><span>${stop.label}</span>${done ? '<span class="stop-done" aria-hidden="true">✓</span>' : ''}`;
    b.setAttribute('aria-label', `${stop.label}${done ? ' (befriended)' : ''}${stop.id === currentStop ? ', you are here' : ''}`);
    if (stop.id === currentStop) b.setAttribute('aria-current', 'location');
    b.onclick = () => goTo(stop.id);
    bar.appendChild(b);
  }
  const card = $('#stop-card');
  const title = $('#stop-card-title');
  const blurb = $('#stop-card-blurb');
  const action = $('#stop-card-action');
  card.classList.remove('hidden');
  if (travelingTo) {
    const s = stopById(travelingTo);
    title.textContent = `🚶 Walking to ${s.icon} ${s.label}…`;
    blurb.textContent = `Tap ${s.label} again to arrive now.`;
    action.classList.add('hidden');
    return;
  }
  const s = stopById(currentStop);
  const done = s.kind === 'challenge' && caught.has(s.creatureId);
  title.textContent = `${s.icon} ${s.label}${done ? ' ✓' : ''}`;
  blurb.textContent = s.blurb;
  action.classList.toggle('hidden', !s.action);
  action.textContent = s.action ?? '';
  action.onclick = () => activateStop(s.id);
}

// Tap a place in the scene to walk to the nearest stop there.
const raycaster = new THREE.Raycaster();
let tapStart = null;
let lastTapHint = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) { tapStart = null; return; }
  tapStart = (buildMode || frozen || tapStart) ? null : { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
});
renderer.domElement.addEventListener('pointercancel', () => { tapStart = null; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!tapStart || e.pointerId !== tapStart.id) return;
  const start = tapStart;
  tapStart = null;
  if (buildMode || frozen) return;
  if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14 || performance.now() - start.t > 600) return;
  const rect = renderer.domElement.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  ), player.camera);
  const hit = raycaster.intersectObject(world.terrain)[0];
  if (!hit) return;
  const id = nearestStop(world.nav, stops.map((s) => s.id), { x: hit.point.x, z: hit.point.z }, 7);
  if (id && id !== currentStop) { goTo(id); return; }
  // Tapped open ground far from any stop: point at the trail bar (throttled).
  if (!id && performance.now() - lastTapHint > 8000) {
    lastTapHint = performance.now();
    ui.toast('👆 Tap a place in the bottom trail bar to walk there');
  }
});

const challengeCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  ensureMic, stopMic,
  openMicDialog: () => ui.showMicDialog(),
  onRewards: () => ui.updateResources(),
  onChallengeStart: (cancel) => { cancelChallenge = cancel; },
  onChallengeEnd: () => { cancelChallenge = null; renderTrailUi(); },
  playCreatureDemo,
  allSpeciesCount: () => catchableCreatures().length,
};

// Shared by the Chord Workshop, Harmony Hall and Circle of Fifths.
const theoryCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  onRewards: () => ui.updateResources(),
  // Activities link to each other (e.g. a key chosen on the circle opens in the workshop).
  open: (kind) => { closeTheory(); openTheory(kind, theoryCtx); },
};

// ---------- objective hints ----------
const HINTS = [
  '👇 Tap any place in the trail bar to walk there. Tap it again to skip the walk.',
  '🎹 Chord Workshop: change one note and hear one chord turn into another.',
  '🏛️ Harmony Hall: Roman numerals, progressions and inversions.',
  '🔭 Circle of Fifths: pick a key and see its scale, signature and chords.',
  '🎙️ Singing challenges need the mic — enable it from the 🎙️ button.',
  '📖 Open your collection book to see creatures and play their sounds.',
  '🔨 The hammer takes you to your Home Plot to build (earn ⭐ first!).',
]
let hintIdx = 0;
function rotateHints() {
  ui.banner(HINTS[hintIdx % HINTS.length], 6500);
  hintIdx++;
}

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
  refreshPause();
  $('#title-screen').classList.add('hidden');
  ui.show();
  renderTrailUi();
  rotateHints();
  setInterval(rotateHints, 14000);
  if (!state.seenIntro) {
    state.seenIntro = true;
    save();
    ui.modal('🎵 Welcome to Pitchlings! 🎵',
      `<p>Meet musical creatures, build chords, and grow your own musical settlement.</p>
       <p>• <b>Tap a place</b> in the trail bar at the bottom 👇 and you walk there along the trail. Tap it again to arrive straight away.<br/>
       • At each place, the big button starts its activity: creature challenges ✨, the 🎹 Chord Workshop,
       🏛️ Harmony Hall and the 🔭 Circle of Fifths.<br/>
       • 🔨 takes you to your 🏠 Home Plot to build.</p>
       <p>🎙️ Singing challenges use your microphone (processed only on this device — never recorded or sent anywhere).
       If you skip the mic, the 🎹 piano playground is always there.</p>
       <p>🏆 Earn creatures, ⭐ shards and 🎵 note coins — then build your own corner of the island!</p>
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
  refreshPause();
});
// iOS may suspend playback after a microphone/audio-route interruption. Retry
// from the next actual gesture, which also satisfies autoplay restrictions.
document.addEventListener('pointerdown', () => {
  if (started && engine.ctx?.state !== 'running') engine.start().catch(() => {});
}, { capture: true, passive: true });

// ---------- resize ----------
window.addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  player.updateCamera(1);
});

// ---------- main loop ----------
const clock = new THREE.Clock();
let elapsed = 0;
let saveAccum = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += dt;
  player.update(dt);
  world.update(elapsed, dt);
  if (player.travelArrived) {
    player.travelArrived = false;
    arrive();
  }
  if (started && !document.hidden) saveAccum += dt;
  if (saveAccum > 10) {
    saveAccum = 0;
    state.playTimeMs += 10000;
    persist();
  }
  renderer.render(scene, player.camera);
}
loop();

// Expose a tiny debug handle (handy for development; no secrets).
window.__pitchlings = { state, engine, world, player, goTo, stops, version: '0.2.0-dev' };
