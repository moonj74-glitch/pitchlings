// Pitchlings entry point: renderer, world, player, input, audio, state, UI.
import * as THREE from 'three';
import { AudioEngine } from './audio/engine.js';
import { loadState, saveState } from './core/storage.js';
import { catchableCreatures, creatureById } from './game/data/creatures.js';
import { CHORDS, midiToName } from './core/notes.js';
import { buildWorld } from './world/world.js';
import { Player, compassAngleDeg } from './world/player.js';
import { planRoute, destinationPoint, inPlot } from './world/navigation.js';
import { Input } from './world/input.js';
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
const input = new Input(renderer.domElement);

const engine = new AudioEngine();
const state = loadState();
engine.muted = state.settings.muted;

let started = false;
let challengeFrozen = false;
let uiBlocked = false;
let frozen = true;
let ui;
world.frozen = true;
input.setEnabled?.(false);
function refreshPause() {
  frozen = !started || challengeFrozen || uiBlocked || document.hidden;
  world.frozen = frozen;
  input.setEnabled?.(!frozen);
  if (frozen) { input.reset?.(); ui?.setInteract(false); }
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
  toggleBuild, resetCamera, toggleSound, setUIBlocked,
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

// ---------- build mode ----------
let buildMode = false;
function toggleBuild() {
  buildMode = !buildMode;
  closeTravelMenu();
  player.clearTravel();
  if (buildMode && !inPlot(player.pos.x, player.pos.z, 1.5)) { // build where you can see the plot
    travelTo(destinationPoint(world.nav, 'plot'), '🏠 Home Plot');
  }
  input.buildMode = buildMode;
  input.reset?.(); // the joystick is hidden while building: drop any held direction
  $('#hud').classList.toggle('building', buildMode);
  $('#btn-build').classList.toggle('active', buildMode);
  $('#build-bar').classList.toggle('hidden', !buildMode);
  building.setActive(buildMode);
  ui.banner(buildMode ? '🔨 Build mode: pick an item, then tap inside the 🏠 Home Plot fence. Tap a placed item to move/remove.' : 'Exploring…', buildMode ? 0 : 4000);
}

function resetCamera() { player.resetCamera(); }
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

// ---------- travel: tap the ground, or pick a place from the compass menu ----------
// A walk goes straight when nothing is in the way, otherwise along the trails.
// Joystick / keys take over at any time.
function travelTo(target, label = null) {
  const goal = player.reachablePoint(target.x, target.z);
  const route = planRoute(world.nav, player.pos, goal, world.obstacles);
  player.setTravelRoute(route.points);
  travelLabel = label;
  closeTravelMenu();
}
let travelLabel = null;
// A tap on or right next to a shrine means "take me to that shrine".
function shrineNear(x, z) {
  return world.shrines.find((s) => Math.hypot(x - s.x, z - s.z) < s.radius + 1.5) ?? null;
}
const shrineTarget = (s) => destinationPoint(world.nav, `shrine-${world.shrines.indexOf(s)}`) ?? { x: s.x, z: s.z };

const raycaster = new THREE.Raycaster();
let tapStart = null;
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
  if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14 || performance.now() - start.t > 600) return; // was a camera drag
  if (!travelMenu.classList.contains('hidden')) { closeTravelMenu(); return; } // first tap just closes the menu
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, player.camera);
  const hits = raycaster.intersectObject(world.terrain);
  if (hits.length > 0 && Math.hypot(hits[0].point.x, hits[0].point.z) < world.islandRadius - 1) {
    const { x, z } = hits[0].point;
    const shrine = shrineNear(x, z);
    if (shrine) travelTo(shrineTarget(shrine), `${shrine.def.emoji} ${shrine.def.name}`);
    else travelTo({ x, z });
    try { navigator.vibrate?.(8); } catch { /* vibration is optional */ }
  }
});

// Compass "Go to" menu: the four shrines, the Home Plot and the fountain.
const travelMenu = $('#travel-menu');
function closeTravelMenu() { travelMenu.classList.add('hidden'); $('#compass').setAttribute('aria-expanded', 'false'); }
function openTravelMenu() {
  if (frozen) return;
  const caught = new Set(state.collection.map((c) => c.speciesId));
  const dist = (p) => `${Math.max(1, Math.round(Math.hypot(player.pos.x - p.x, player.pos.z - p.z)))}m`;
  travelMenu.innerHTML = '';
  const add = (text, go) => {
    const b = document.createElement('button');
    b.className = 'travel-item';
    b.textContent = text;
    b.onclick = (ev) => { ev.stopPropagation(); go(); };
    travelMenu.appendChild(b);
  };
  world.shrines.forEach((s) => {
    const p = shrineTarget(s);
    add(`${s.def.emoji} ${s.def.name}${caught.has(s.def.id) ? ' ✓' : ''} · ${dist(p)}`, () => travelTo(p, `${s.def.emoji} ${s.def.name}`));
  });
  const plot = destinationPoint(world.nav, 'plot');
  add(`🏠 Home Plot · ${dist(plot)}`, () => travelTo(plot, '🏠 Home Plot'));
  const fountain = destinationPoint(world.nav, 'fountain');
  add(`⛲ Fountain · ${dist(fountain)}`, () => travelTo(fountain, '⛲ Fountain'));
  travelMenu.classList.remove('hidden');
  $('#compass').setAttribute('aria-expanded', 'true');
}
$('#compass').onclick = () => { if (travelMenu.classList.contains('hidden')) openTravelMenu(); else closeTravelMenu(); };

$('#build-exit').onclick = () => { if (buildMode) toggleBuild(); };
$('#build-move').onclick = () => building.moveSelected();
$('#build-remove').onclick = () => building.removeSelected();
$('#build-cancel').onclick = () => { building.selectedPlaced = null; document.getElementById('build-actions').classList.add('hidden'); };

// ---------- shrine interaction ----------
let nearShrine = null;
let cancelChallenge = null;
function checkShrines() {
  if (frozen || buildMode) { nearShrine = null; ui.setInteract(false); updateCompass(); return; }
  nearShrine = null;
  let best = Infinity;
  for (const s of world.shrines) {
    const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z);
    if (d < s.radius && d < best) { best = d; nearShrine = s; }
  }
  ui.setInteract(!!nearShrine, nearShrine ? `${nearShrine.def.emoji}` : '✨');
  updateCompass();
}

// HUD compass: points to the nearest shrine while exploring.
// Points to the nearest shrine whose creature is not yet in the collection
// (or the nearest shrine once all are caught). Tap it for the Go-to menu.
function updateCompass() {
  if (frozen || buildMode) { ui.setCompass(0, '', false); closeTravelMenu(); return; }
  const caught = new Set(state.collection.map((c) => c.speciesId));
  const pool = world.shrines.filter((s) => !caught.has(s.def.id));
  let best = null, bestD = Infinity;
  for (const s of pool.length ? pool : world.shrines) {
    const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (!best) { ui.setCompass(0, '', false); return; }
  const deg = compassAngleDeg(player.pos.x, player.pos.z, best.x, best.z, player.camYaw);
  ui.setCompass(deg, `${best.def.emoji} ${Math.max(1, Math.round(bestD))}m · Go ▾`, true);
}
$('#btn-interact').onclick = () => {
  if (nearShrine && !frozen) {
    player.clearTravel();
    closeTravelMenu();
    cancelChallenge = startChallenge(nearShrine.def, challengeCtx);
  }
};

const challengeCtx = {
  engine, state, save,
  toast: (m, c) => ui.toast(m, c),
  setFrozen,
  ensureMic, stopMic,
  openMicDialog: () => ui.showMicDialog(),
  onRewards: () => ui.updateResources(),
  onChallengeStart: (cancel) => { cancelChallenge = cancel; },
  onChallengeEnd: () => { cancelChallenge = null; },
  playCreatureDemo,
  allSpeciesCount: () => catchableCreatures().length,
};

// ---------- objective hints ----------
const HINTS = [
  '✨ Find a glowing shrine and tap the button to meet a creature!',
  '👆 Tip: tap the ground to walk there, or tap the ➤ compass to choose a shrine or your Home Plot.',
  '👂 Note challenges: no reference note — trust your ears!',
  '🎙️ Singing challenges need the mic — enable it from the 🎙️ button.',
  '🥁 Rhythm challenges: listen, then tap it back.',
  '📖 Open your collection book to see creatures and play their sounds.',
  '🔨 Press the hammer to build and decorate your world (earn ⭐ first!).',
  '🎥 Camera acting up? Tap the camera button to reset it.',
];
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
  rotateHints();
  setInterval(rotateHints, 14000);
  if (!state.seenIntro) {
    state.seenIntro = true;
    save();
    ui.modal('🎵 Welcome to Pitchlings! 🎵',
      `<p>Explore the island, find the <b>glowing shrines</b> ✨, and meet musical creatures.</p>
       <p>• Move: <b>WASD / arrow keys</b>, the <b>joystick</b> (bottom-left) 📱, or <b>tap the ground</b> to walk there automatically 👆<br/>
       • Camera: <b>drag</b> the screen, or tap 🎥 to reset — it also settles behind you on its own<br/>
       • The ➤ compass points to the next shrine — tap it to pick where to go and walk there along the trail<br/>
       • Near a shrine, tap the big <b>✨ button</b> to start its musical challenge</p>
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
  input.reset?.();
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
  player.update(dt, input, renderer);
  world.update(elapsed, dt);
  checkShrines();
  if (player.travelBlocked) {
    player.travelBlocked = false;
    travelLabel = null;
    ui.toast("Can't get any closer that way — try the 🧭 Go menu", 'bad');
  }
  if (player.travelArrived) {
    player.travelArrived = false;
    if (travelLabel) ui.toast(`Arrived: ${travelLabel}`, 'good');
    travelLabel = null;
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
window.__pitchlings = { state, engine, world, player, version: '0.1.1' };
