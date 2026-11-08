// Pitchlings entry point: renderer, world, player, input, audio, state, UI.
import * as THREE from 'three';
import { AudioEngine } from './audio/engine.js';
import { loadState, saveState } from './core/storage.js';
import { catchableCreatures, creatureById } from './game/data/creatures.js';
import { CHORDS, midiToName } from './core/notes.js';
import { buildWorld } from './world/world.js';
import { Player } from './world/player.js';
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
  input.buildMode = buildMode;
  $('#btn-build').classList.toggle('active', buildMode);
  $('#build-bar').classList.toggle('hidden', !buildMode);
  building.setActive(buildMode);
  ui.banner(buildMode ? '🔨 Build mode: pick an item, tap the ground to place. Tap a placed item to move/remove.' : 'Exploring…', buildMode ? 0 : 4000);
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
$('#build-exit').onclick = () => { if (buildMode) toggleBuild(); };
$('#build-move').onclick = () => building.moveSelected();
$('#build-remove').onclick = () => building.removeSelected();
$('#build-cancel').onclick = () => { building.selectedPlaced = null; document.getElementById('build-actions').classList.add('hidden'); };

// ---------- shrine interaction ----------
let nearShrine = null;
let cancelChallenge = null;
function checkShrines() {
  if (frozen || buildMode) { nearShrine = null; ui.setInteract(false); return; }
  nearShrine = null;
  let best = Infinity;
  for (const s of world.shrines) {
    const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z);
    if (d < s.radius && d < best) { best = d; nearShrine = s; }
  }
  ui.setInteract(!!nearShrine, nearShrine ? `${nearShrine.def.emoji}` : '✨');
}
$('#btn-interact').onclick = () => {
  if (nearShrine && !frozen) cancelChallenge = startChallenge(nearShrine.def, challengeCtx);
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
       <p>• Move: <b>WASD / arrow keys</b> or the <b>joystick</b> (bottom-left) 📱<br/>
       • Camera: <b>drag</b> the screen, or tap 🎥 to reset<br/>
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
