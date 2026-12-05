// The walkable 3D music world (presentation + input). The avatar really walks,
// but only along the path corridors (paths.js): arrow keys / WASD, or drag
// anywhere on the screen like a joystick. Tapping a station, a direction
// arrow or a spot near a path walks there along the paths. Standing at a
// station shows its prompt; activities open as panels over the world and
// closing them leaves the avatar and camera exactly where they were.
//
// The world is alive: creatures turn to you and sing as you come near, a
// befriended one walks with you, a new friend celebrates, and a guide leads a
// brand-new player to a first win. Sound is on its own channel (worldAudio.js)
// that is silent whenever a panel is open.
import * as THREE from 'three';
import {
  NODES, nodeById, neighbours, atNode, pointOf, nodeAt, step, route, nearestNode, exitLabel, unitDir,
  startNode, WALK_SPEED, STATION_REACH, edgeLength,
} from './paths.js';
import { buildWorldScene, arrowFor, octantFor, OCTANT_NAMES, BANDSTAND, GARDEN_PLOT } from './scene.js';
import { buildGardenPlot } from './garden3d.js';
import { songEvents, songLength, bandFor, songsForStage } from '../park/songs.js';
import { mat, buildCreature } from './creature3d.js';
import { createWorldAudio } from './worldAudio.js';
import { createPortraits } from './portraits.js';
import { routePoints, pointAt, guideTarget, createTrail, companionFor, lengthOf, GUIDE_LEAD, TUTORIAL, firstSentence } from './follow.js';
import { activityById, zoneById } from '../park/catalog.js';
import { creatureById } from '../game/data/creatures.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export { TUTORIAL };

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

function buildAvatar() {
  const g = new THREE.Group();
  const hoodie = mat(0x1fa38a);
  const skin = mat(0xffd9b8, { roughness: 0.6 });
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.17, 0.42, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 4, 10), mat(0x34507a));
    m.position.y = -0.2; leg.add(m);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), mat(0xff7a5c));
    shoe.scale.set(1, 0.6, 1.4); shoe.position.set(0, -0.38, 0.05); leg.add(shoe);
    g.add(leg); legs.push(leg);
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.42, 8, 18), hoodie);
  body.position.y = 0.82; g.add(body);
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.4, 1.02, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.26, 4, 8), hoodie);
    m.position.y = -0.18; arm.add(m);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), skin);
    hand.position.y = -0.38; arm.add(hand);
    g.add(arm); arms.push(arm);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), skin);
  head.position.y = 1.42; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.385, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0x6b4226));
  hair.position.y = 1.47; hair.rotation.x = -0.25; g.add(hair);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mat(0x1f3b36, { roughness: 0.2 }));
    eye.position.set(s * 0.13, 1.44, 0.32); g.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0xff8fa3));
    cheek.scale.set(1, 0.6, 0.4); cheek.position.set(s * 0.22, 1.35, 0.29); g.add(cheek);
  }
  // A note-shaped antenna: the player is a music explorer.
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 6), mat(0x1f3b36));
  stem.position.set(0.12, 1.9, 0); g.add(stem);
  const notehead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), mat(0xffc24b, { emissive: 0xffc24b, emissiveIntensity: 0.2 }));
  notehead.scale.set(1.2, 0.85, 0.85); notehead.position.set(0.06, 1.74, 0); g.add(notehead);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, legs, arms };
}

// A burst of little stars for a new friend.
function buildSparkles() {
  const N = 56;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 30;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    g[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(cv);
  const geo = new THREE.BufferGeometry();
  const posArr = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, color: 0xffd34d, size: 0.5, transparent: true, depthWrite: false, alphaTest: 0.05 }));
  points.visible = false;
  points.frustumCulled = false;
  const vel = new Float32Array(N * 3);
  let life = 0;
  return {
    points,
    burst(x, y, z) {
      for (let i = 0; i < N; i++) {
        posArr[i * 3] = x; posArr[i * 3 + 1] = y; posArr[i * 3 + 2] = z;
        const a = Math.random() * Math.PI * 2;
        const sp = 1.2 + Math.random() * 2.4;
        vel[i * 3] = Math.cos(a) * sp; vel[i * 3 + 1] = 2.5 + Math.random() * 3; vel[i * 3 + 2] = Math.sin(a) * sp;
      }
      life = 1.8;
      points.visible = true;
    },
    update(dt) {
      if (life <= 0) return;
      life -= dt;
      for (let i = 0; i < N; i++) {
        vel[i * 3 + 1] -= 6 * dt;
        posArr[i * 3] += vel[i * 3] * dt; posArr[i * 3 + 1] += vel[i * 3 + 1] * dt; posArr[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
      points.material.opacity = Math.max(0, Math.min(1, life / 0.6));
      if (life <= 0) points.visible = false;
    },
  };
}

const lerpAngle = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, k);
};

export function createWorldView({ root, state, engine, isBefriended, onEnter, onDemo, onPosition, onTutorial, speak, starsFor = () => null, rng = Math.random }) {
  root.innerHTML = `
    <canvas class="w-canvas" aria-label="The music world. Use the arrow keys or drag to walk along the paths."></canvas>
    <div class="w-hud">
      <div class="w-where" role="status" aria-live="polite"></div>
      <div class="w-ways" role="group" aria-label="Paths from here"></div>
      <div class="w-prompt hidden" role="group" aria-label="Here"></div>
      <div class="w-stick hidden" aria-hidden="true"><i></i></div>
      <div class="w-lost hidden" role="alert"><p>The 3D view stopped on this device. Your progress is saved.</p><button type="button" class="wp-play">↻ Reload the world</button></div>
    </div>`;
  const canvas = root.querySelector('.w-canvas');
  const whereEl = root.querySelector('.w-where');
  const promptEl = root.querySelector('.w-prompt');
  const waysEl = root.querySelector('.w-ways');
  const stickEl = root.querySelector('.w-stick');
  const lostEl = root.querySelector('.w-lost');
  lostEl.querySelector('button').onclick = () => location.reload();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // Quality steps for slower phones: sharpness first, then shadows. The game
  // starts sharp and steps down (never back up) if frames keep taking too long.
  const QUALITY = [
    { pixelRatio: 2, shadows: true }, { pixelRatio: 1.5, shadows: true },
    { pixelRatio: 1.25, shadows: true }, { pixelRatio: 1, shadows: false },
  ];
  const pinned = /[?&]quality=high\b/.test(location.search); // for screenshots and tests
  let quality = 0;
  let slowFrames = 0, sampleFrames = 0, sampleMs = 0;
  const applyQuality = () => {
    const q = QUALITY[quality];
    renderer.setPixelRatio(Math.min(q.pixelRatio, window.devicePixelRatio || 1));
    if (renderer.shadowMap.enabled !== q.shadows) {
      renderer.shadowMap.enabled = q.shadows;
      scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    }
    lastSize = '';
  };
  // Called once per drawn frame while walking in the open (not under a panel).
  const watchSpeed = (ms) => {
    if (pinned || quality >= QUALITY.length - 1) return;
    sampleFrames++; sampleMs += ms;
    if (sampleFrames < 45) return;
    const avg = sampleMs / sampleFrames;
    sampleFrames = 0; sampleMs = 0;
    slowFrames = avg > 30 ? slowFrames + 1 : 0; // under about 33 frames a second
    if (slowFrames >= 2) { quality++; slowFrames = 0; applyQuality(); }
  };
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Phones can take the graphics context away (memory pressure, a long time in
  // the background). Wait for it to come back; if it does not, offer a reload —
  // progress is saved all the time, so nothing is lost.
  let lostTimer = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    audio?.update(false, performance.now());
    clearTimeout(lostTimer);
    lostTimer = setTimeout(() => {
      if (!contextLost) return;
      lostEl.classList.remove('hidden');
    }, 4000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    clearTimeout(lostTimer);
    lostEl.classList.add('hidden');
    applyQuality();
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7fbf86, 1.9));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sun.castShadow = true;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const world = buildWorldScene(scene);
  const garden = buildGardenPlot(scene, GARDEN_PLOT);
  garden.sync(state.placed);
  const avatar = buildAvatar();
  scene.add(avatar.group);
  const sparkles = buildSparkles();
  scene.add(sparkles.points);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 260);
  const audio = createWorldAudio(engine);
  const portraits = createPortraits(renderer);

  // ---------------- state ----------------
  let pos = atNode(startNode(state.world?.node, state.location));
  let heading = Math.PI;
  let autoRoute = null; // [nodeId, …] walking assist
  let moving = false;
  let wasMoving = false;
  let walkPhase = 0;
  let stepCount = 0;
  const keys = new Set();
  let stick = null; // { id, x0, y0, x, y, t0, moved }
  let camPos = null;
  let camLook = null;
  const ahead = { x: 0, z: 0 };
  let visible = false;
  let raf = 0;
  let last = performance.now();
  let nearStation = null;
  let lastWaysKey = '';
  let lastPromptKey = null; // null forces the card to be drawn again
  let holdForRelease = false; // arrived at a station: wait until the input is let go
  let lastCoveredDraw = 0;
  let last0 = performance.now();
  let contextLost = false;
  const awakeOverride = new Set(); // creatures awake for this session (the guide)
  const trail = createTrail(8);
  let comp = null; // the befriended creature walking with the player
  let tut = null;  // the first-time guide
  // The Bandstand at the plaza: { songId, phase: 'idle'|'playing'|'bravo', handle, band, endAt }
  const stage = { songId: null, phase: 'idle', handle: null, band: [], dismissed: false, song: null };

  // Phone landscape puts the card beside the view (the same rule as the stylesheet).
  const sideCard = typeof matchMedia === 'function' ? matchMedia('(orientation: landscape) and (max-height: 520px)') : { matches: false };
  // People who ask their device for less motion get no spinning and no camera lean.
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointNow = () => pointOf(pos);
  const isAwake = (def) => !def || isBefriended(def.id) || awakeOverride.has(def.id);
  for (const s of world.stations.values()) s.wasFriend = s.def ? isBefriended(s.def.id) : true;

  function inputDir() {
    let x = 0, z = 0;
    if (keys.has('ArrowLeft') || keys.has('a')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('d')) x += 1;
    if (keys.has('ArrowUp') || keys.has('w')) z -= 1;
    if (keys.has('ArrowDown') || keys.has('s')) z += 1;
    if (stick?.moved) {
      const dx = stick.x - stick.x0, dy = stick.y - stick.y0;
      const m = Math.hypot(dx, dy);
      if (m > 14) { x += dx / m; z += dy / m; }
    }
    return { x, z };
  }

  // ---------------- assisted walking ----------------
  function walkToNode(id) {
    const here = nodeAt(pos);
    if (here) {
      const r = route(here, id);
      if (!r) return false;
      autoRoute = r.nodes;
      return true;
    }
    // Part-way along a path: head for whichever end makes the trip shorter.
    const len = edgeLength(pos.a, pos.b);
    const ra = route(pos.a, id);
    const rb = route(pos.b, id);
    const ca = ra ? pos.t * len + ra.length : Infinity;
    const cb = rb ? (1 - pos.t) * len + rb.length : Infinity;
    if (!Number.isFinite(Math.min(ca, cb))) return false;
    autoRoute = ca <= cb ? ra.nodes : rb.nodes;
    return true;
  }
  // Follow an exit until the next junction or station.
  function stopsAlong(from, to) {
    const chain = [from, to];
    let prev = from, cur = to;
    for (let i = 0; i < 12; i++) {
      const n = nodeById(cur);
      if (n.kind === 'junction' || n.kind === 'station') break;
      const next = neighbours(cur).find((x) => x !== prev);
      if (!next) break;
      chain.push(next); prev = cur; cur = next;
    }
    return chain;
  }
  function advanceAuto(dt) {
    if (!autoRoute) return false;
    let left = WALK_SPEED * dt;
    while (left > 0 && autoRoute) {
      const here = nodeAt(pos);
      if (here && here === autoRoute[0]) {
        autoRoute.shift();
        if (!autoRoute.length) { autoRoute = null; break; }
        pos = { a: here, b: autoRoute[0], t: 0 };
      }
      if (!autoRoute) break;
      const target = autoRoute[0];
      const A = nodeById(pos.a), B = nodeById(pos.b);
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (pos.b === target) {
        const room = (1 - pos.t) * len;
        if (left >= room) { left -= room; pos = { a: pos.b, b: pos.a, t: 0 }; } else { pos = { ...pos, t: pos.t + left / len }; left = 0; }
      } else if (pos.a === target) {
        const room = pos.t * len;
        if (left >= room) { left -= room; pos = { a: pos.a, b: pos.b, t: 0 }; } else { pos = { ...pos, t: pos.t - left / len }; left = 0; }
      } else { autoRoute = null; }
    }
    return true;
  }

  // ---------------- creature art for panels ----------------
  function portraitImg(def, mood = 'awake', cls = 'c3d') {
    const url = portraits.get(def, mood);
    return url ? `<img class="${cls}${mood === 'awake' ? '' : ' asleep'}" src="${url}" alt="${esc(def.name)}${mood === 'awake' ? '' : ' (asleep)'}" draggable="false">` : '';
  }

  // ---------------- the first-time guide ----------------
  function startTutorial() {
    const def = creatureById(TUTORIAL.creature);
    const station = world.stations.get(TUTORIAL.node);
    const here = nodeAt(pos) ?? 'plaza';
    const pts = routePoints(here, TUTORIAL.node);
    if (!def || !station || pts.length < 2) return;
    const guide = buildCreature(def);
    guide.group.scale.setScalar(0.85);
    scene.add(guide.group);
    tut = { phase: 'greet', def, station, pts, total: lengthOf(pts), s: Math.min(GUIDE_LEAD, lengthOf(pts)), good: 0, guide, onPlatform: false, yaw: 0, hello: false, offRoute: false };
    awakeOverride.add(def.id);
    station.creature.group.visible = false;
    lastPromptKey = null;
  }
  function endTutorial() {
    if (!tut) return;
    scene.remove(tut.guide.group);
    tut.station.creature.group.visible = true;
    tut = null;
    lastPromptKey = null;
  }
  function updateTutorial(dt, t, p) {
    if (!tut) return;
    if (tut.phase === 'won') {
      // The thank-you card goes away by itself once you walk off.
      if (Math.hypot(tut.station.node.x - p.x, tut.station.node.z - p.z) > 8) endTutorial();
      return;
    }
    const gt = guideTarget(tut.pts, p, tut.good);
    tut.good = gt.good;
    tut.offRoute = !gt.onRoute && tut.phase !== 'greet';
    if (tut.phase === 'greet' && (moving || autoRoute)) { tut.phase = 'lead'; lastPromptKey = null; }
    if (!tut.onPlatform) {
      const before = tut.s;
      tut.s = Math.min(gt.target, tut.s + 9 * dt);
      const walking = tut.s > before + 1e-4;
      const g = pointAt(tut.pts, tut.s);
      const wantYaw = walking ? Math.atan2(g.dx, g.dz) : Math.atan2(p.x - g.x, p.z - g.z);
      tut.yaw = lerpAngle(tut.yaw, wantYaw, dt * 8);
      tut.guide.group.position.set(g.x, 0.1 + Math.abs(Math.sin(t * (walking ? 11 : 5))) * (walking ? 0.22 : 0.1), g.z);
      tut.guide.group.rotation.y = tut.yaw;
      tut.guide.update(t, true);
      // The guide reaches its own station first and hops onto its platform.
      if (tut.s >= tut.total - 0.05) {
        tut.onPlatform = true;
        tut.guide.group.visible = false;
        tut.station.creature.group.visible = true;
        tut.station.waveUntil = performance.now() + 2500;
      }
    }
    if (tut.phase === 'lead' && nearStation === tut.station) { tut.phase = 'arrived'; lastPromptKey = null; }
  }

  // ---------------- the companion ----------------
  function syncCompanion() {
    const id = companionFor(state.collection, state.world?.companion);
    if ((comp?.id ?? null) === id) return;
    if (comp) scene.remove(comp.creature.group);
    comp = null;
    const def = id ? creatureById(id) : null;
    if (!def) return;
    const creature = buildCreature(def);
    creature.group.scale.setScalar(0.55);
    scene.add(creature.group);
    const p = pointNow();
    comp = { id, def, creature, x: p.x + 0.9, z: p.z + 0.7, yaw: 0, home: [...world.stations.values()].find((s) => s.def?.id === id) ?? null };
    trail.reset(p);
  }
  function updateCompanion(dt, t, p) {
    if (!comp) return;
    if (moving) trail.push(p);
    const back = trail.length > 1.2 ? trail.behind(1.6) : null;
    const want = back ?? { x: p.x + 0.9, z: p.z + 0.7 };
    const k = Math.min(1, dt * 7);
    const dx = want.x - comp.x, dz = want.z - comp.z;
    comp.x += dx * k; comp.z += dz * k;
    const hopping = Math.hypot(dx, dz) > 0.08;
    comp.yaw = lerpAngle(comp.yaw, hopping ? Math.atan2(dx, dz) : Math.atan2(p.x - comp.x, p.z - comp.z), dt * 8);
    comp.creature.group.position.set(comp.x, 0.1 + (hopping ? Math.abs(Math.sin(t * 10)) * 0.16 : 0), comp.z);
    comp.creature.group.rotation.y = comp.yaw;
    comp.creature.update(t, true);
    // At its own station the companion is "home" on its platform.
    comp.creature.group.visible = !(comp.home && Math.hypot(comp.home.pos.x - p.x, comp.home.pos.z - p.z) < 6.5);
  }

  // ---------------- the Bandstand ----------------
  // Standing at the plaza (no guide, not walking) shows the Bandstand card:
  // pick one of your saved songs and your creatures play it on the stage.
  const songs = () => songsForStage(state.compositions);
  const atPlaza = () => !moving && !autoRoute && nodeAt(pos) === 'plaza' && !tut;
  function bandstandShown() {
    if (!atPlaza() || nearStation) return false;
    if (stage.phase !== 'idle') return true;
    if (stage.dismissed) return false;
    return songs().length > 0 || state.collection.length > 0;
  }
  function stageSpot(i, n) {
    const lx = (i - (n - 1) / 2) * Math.min(0.95, 3.2 / Math.max(1, n));
    const lz = 0.35 - Math.abs(i - (n - 1) / 2) * 0.25; // a gentle arc
    const f = BANDSTAND.facing;
    return { x: BANDSTAND.x + lx * Math.cos(f) + lz * Math.sin(f), z: BANDSTAND.z - lx * Math.sin(f) + lz * Math.cos(f) };
  }
  function clearBand() {
    for (const b of stage.band) scene.remove(b.creature.group);
    stage.band = [];
  }
  function setBand(song) {
    clearBand();
    const list = bandFor(song, state.collection).map((b) => ({ ...b, def: creatureById(b.id) })).filter((b) => b.def);
    // The tune creature in the middle.
    const order = list.length > 2 ? [list[2], list[0], list[1], ...list.slice(3)] : list;
    stage.band = order.map((b, i) => {
      const creature = buildCreature(b.def);
      creature.group.scale.setScalar(0.62);
      const at = stageSpot(i, order.length);
      creature.group.position.set(at.x, BANDSTAND.deck, at.z);
      creature.group.rotation.y = BANDSTAND.facing;
      scene.add(creature.group);
      return { ...b, creature, ...at, hopUntil: 0, hopSize: 0 };
    });
  }
  function stopConcert(reason = 'stopped') {
    stage.handle?.stop();
    stage.handle = null;
    stage.visuals = [];
    if (stage.phase === 'playing') {
      stage.phase = reason === 'finished' ? 'bravo' : 'idle';
      stage.lastEnd = reason;
    }
    if (stage.phase === 'idle') clearBand();
    lastPromptKey = null;
  }
  async function perform(songId) {
    const song = songs().find((x) => x.id === songId) ?? songs()[0];
    if (!song) return false;
    let ok = true;
    if (engine.ctx?.state !== 'running') { try { ok = await engine.start?.() ?? true; } catch { ok = false; } }
    if (!ok || !atPlaza()) return false;
    stopConcert();
    // Like every tune in the world, the song is moved to a random key each
    // time, so the world never hands out a fixed reference note.
    const transpose = Math.floor(rng() * 11) - 5;
    const events = songEvents(song, { transpose });
    audio.update(!root.hasAttribute('inert') && visible && !document.hidden, performance.now()); // open the channel now if sound just started
    const handle = audio.concert(events, { length: songLength(song) + 0.4 });
    if (!handle) return false;
    stage.songId = song.id;
    stage.song = song;
    stage.handle = handle;
    stage.visuals = [];
    stage.phase = 'playing';
    stage.lastEnd = null;
    stage.transpose = transpose;
    setBand(song);
    lastPromptKey = null;
    return true;
  }
  function updateStage(dt, t, now, paused) {
    if (nodeAt(pos) !== 'plaza') stage.dismissed = false;
    if (stage.phase === 'idle' && !stage.band.length) return;
    if (stage.phase === 'playing') {
      if (paused || !visible || document.hidden || !atPlaza()) { stopConcert(paused || document.hidden ? 'covered' : 'left'); }
      else if (stage.handle?.done) {
        stopConcert('finished');
        audio.applause();
        sparkles.burst(BANDSTAND.x, 2.2, BANDSTAND.z);
        stage.bravoAt = now;
      } else {
        for (const e of stage.handle.tick()) stage.visuals.push(e);
      }
    }
    if (stage.phase === 'bravo' && !atPlaza()) { stage.phase = 'idle'; clearBand(); lastPromptKey = null; }
    if (stage.phase === 'idle' && stage.band.length) clearBand();
    const due = [];
    stage.visuals = (stage.visuals ?? []).filter((e) => (e.at <= now ? (due.push(e), false) : true));
    for (const e of due) {
      for (const b of stage.band) {
        const plays = (e.kind === 'note' && b.part.startsWith('tune')) || (e.kind === 'chord' && (b.part === 'chords' || b.part === 'tune and chords')) || (e.kind === 'beat' && b.part === 'dance');
        if (plays) { b.hopUntil = now + (e.kind === 'chord' ? 380 : 220); b.hopSize = e.kind === 'chord' ? 0.34 : e.kind === 'beat' ? 0.16 : 0.22; }
      }
    }
    for (const b of stage.band) {
      const left = b.hopUntil - now;
      const span = b.hopSize > 0.3 ? 380 : 220;
      const hop = left > 0 && !calm ? Math.sin((1 - left / span) * Math.PI) * b.hopSize : 0;
      const g = b.creature.group;
      g.position.y = BANDSTAND.deck + hop;
      g.rotation.y = stage.phase === 'bravo' && !calm && now - stage.bravoAt < 2400 ? g.rotation.y + dt * 8 : lerpAngle(g.rotation.y, BANDSTAND.facing, dt * 6);
      b.creature.update(t, true);
    }
  }
  function renderBandstand() {
    const list = songs();
    if (!list.some((x) => x.id === stage.songId)) stage.songId = list[0]?.id ?? null;
    const song = list.find((x) => x.id === stage.songId) ?? null;
    const names = (ids) => ids.map((b) => `${esc(b.def.name)}${b.part === 'dance' ? '' : ` (${b.part})`}`).join(', ');
    let say = '';
    promptEl.className = 'w-prompt band';
    if (stage.phase === 'playing') {
      promptEl.innerHTML = `
        <div class="wp-row"><div class="wp-text"><div class="wp-title"><b>🎶 “${esc(stage.song.name)}”</b><small>Playing: ${names(stage.band)}</small></div></div></div>
        <div class="wp-actions"><button type="button" class="wp-play wp-stop">⏹ Stop</button></div>`;
      promptEl.querySelector('.wp-stop').onclick = () => stopConcert('stopped');
    } else if (stage.phase === 'bravo') {
      promptEl.innerHTML = `
        <div class="wp-row"><div class="wp-text"><div class="wp-title"><b>👏 Bravo!</b></div><p>Your band played “${esc(stage.song.name)}”.</p></div></div>
        <div class="wp-actions"><button type="button" class="wp-play wp-again">▶ Play it again</button>
        <button type="button" class="wp-hear wp-ok">OK</button></div>`;
      promptEl.querySelector('.wp-again').onclick = () => perform(stage.songId);
      promptEl.querySelector('.wp-ok').onclick = () => { stage.phase = 'idle'; stage.dismissed = true; clearBand(); lastPromptKey = null; };
      say = `Bravo! Your band played ${stage.song.name}.`;
    } else if (song) {
      promptEl.innerHTML = `
        <div class="wp-row"><div class="wp-text"><div class="wp-title"><b>🎪 The Bandstand</b><small>Your creatures play your songs here.</small></div>
          ${list.length > 1 ? `<label class="wp-song">Song <select aria-label="Which song">${list.map((x) => `<option value="${esc(x.id)}"${x.id === song.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : `<p>🎼 “${esc(song.name)}”</p>`}</div></div>
        <div class="wp-actions"><button type="button" class="wp-play wp-perform">▶ Play my song</button>
        <button type="button" class="wp-hear wp-ok">OK</button></div>`;
      const sel = promptEl.querySelector('.wp-song select');
      if (sel) sel.onchange = () => { stage.songId = sel.value; };
      promptEl.querySelector('.wp-perform').onclick = () => perform(stage.songId);
      promptEl.querySelector('.wp-ok').onclick = () => { stage.dismissed = true; lastPromptKey = null; };
      say = 'The Bandstand. Your creatures play your songs here.';
    } else {
      promptEl.className = 'w-prompt band compact';
      promptEl.innerHTML = `
        <div class="wp-row"><div class="wp-text"><p class="wp-say"><b>🎪 The Bandstand.</b> Write a song in 🎼 Creature Composer and your creatures will play it here.</p></div></div>
        <div class="wp-actions"><button type="button" class="wp-play wp-composer">🚶 Go to the Composer</button>
        <button type="button" class="wp-hear wp-ok">OK</button></div>`;
      promptEl.querySelector('.wp-composer').onclick = () => { stage.dismissed = true; lastPromptKey = null; walkToNode('st-composer'); };
      promptEl.querySelector('.wp-ok').onclick = () => { stage.dismissed = true; lastPromptKey = null; };
      say = 'The Bandstand. Write a song in Creature Composer and your creatures will play it here.';
    }
    return say;
  }

  // ---------------- HUD ----------------
  function stationAt() {
    const p = pointNow();
    for (const s of world.stations.values()) {
      if (Math.hypot(s.node.x - p.x, s.node.z - p.z) <= STATION_REACH) return s;
    }
    return null;
  }
  function describeWhere() {
    const p = pointNow();
    const n = nearestNode(p.x, p.z).node;
    const zone = zoneById(n.zone);
    const s = stationAt();
    return s ? `${zone?.icon ?? ''} ${zone?.name ?? ''} · ${s.activity.title}` : `${zone?.icon ?? ''} ${n.label ?? zone?.name ?? ''}`;
  }

  // The bottom card shows the station you are at, or what the guide says.
  function renderPrompt() {
    const s = nearStation;
    const guiding = tut && (tut.phase === 'greet' || tut.phase === 'lead' || tut.phase === 'won');
    const band = !s && !tut && bandstandShown();
    const key = tut?.phase === 'won' && (!s || s === tut.station) ? `t:won:${isBefriended(tut.def.id)}`
      : s ? `s:${s.node.id}:${tut?.phase ?? ''}:${s.def ? isAwake(s.def) : ''}:${s.def ? isBefriended(s.def.id) : ''}:${starsFor(s.activity)?.earned ?? ''}` : guiding ? `t:${tut.phase}:${tut.offRoute}`
        : band ? `b:${stage.phase}:${songs().map((x) => `${x.id}/${x.name}`).join(',')}` : '';
    if (key === lastPromptKey) return;
    lastPromptKey = key;
    if (!key) { promptEl.classList.add('hidden'); promptEl.innerHTML = ''; root.style.setProperty('--prompt-h', '0px'); root.style.setProperty('--prompt-w', '0px'); return; }
    let say = '';
    if (band) {
      say = renderBandstand();
    } else if (s && !(tut?.phase === 'won' && s === tut.station)) {
      const friend = s.def ? isBefriended(s.def.id) : null;
      const stars = starsFor(s.activity);
      const guideLine = tut?.phase === 'arrived' && s === tut.station;
      promptEl.className = 'w-prompt';
      promptEl.innerHTML = `
        <div class="wp-row">${s.def ? `<span class="wp-art">${portraitImg(s.def, isAwake(s.def) ? 'awake' : 'asleep')}</span>` : ''}
          <div class="wp-text"><div class="wp-title"><b>${s.activity.icon} ${esc(s.activity.title)}</b>${s.def ? `<small>${friend ? `💚 ${esc(s.def.name)} is your friend` : guideLine ? '⭐ Penta: “Tap Play and echo my bells!”' : `💤 ${esc(s.def.name)} wants to be friends`}</small>` : ''}</div>
          <p>${esc(firstSentence(s.activity.teaches))}</p>${stars ? `<p class="wp-stars" aria-label="${stars.earned} of ${stars.total} stars">${'⭐'.repeat(stars.earned)}${'☆'.repeat(stars.total - stars.earned)}${stars.earned < stars.total ? '' : ' · all stars!'}</p>` : ''}</div></div>
        <div class="wp-actions"><button type="button" class="wp-play">▶ ${s.activity.engine === 'garden' ? 'Open the garden' : 'Play'}</button>
        <button type="button" class="wp-hear" aria-label="Hear what ${esc(s.activity.title)} sounds like">🔊 Hear it</button></div>`;
      promptEl.querySelector('.wp-play').onclick = () => enter(s);
      promptEl.querySelector('.wp-hear').onclick = () => { s.demoUntil = performance.now() + 3200; onDemo(s.activity.id); };
      say = guideLine ? 'Tap Play and echo my bells!' : `${s.activity.title}. ${firstSentence(s.activity.teaches)}`;
    } else if (tut?.phase === 'won') {
      // After the first win: point at the next good thing (the challenge, then the garden).
      const friend = isBefriended(tut.def.id);
      const stars = state.resources?.shards ?? 0;
      promptEl.className = 'w-prompt guide';
      promptEl.innerHTML = `
        <div class="wp-row"><span class="wp-art">${portraitImg(tut.def)}</span>
          <div class="wp-text"><div class="wp-title"><b>🎉 ${friend ? 'Penta is your friend!' : 'You did it!'}</b></div>
          <p>${friend ? `Penta will walk with you now. You have <b>${stars} ⭐</b> — plant something in your garden.`
    : `Penta gave you <b>${TUTORIAL.gift} ⭐</b>. Win the 🏆 Challenge and Penta will walk with you.`}</p></div></div>
        <div class="wp-actions"><button type="button" class="wp-play">${friend ? '🏡 Walk to My Garden' : '🏆 Challenge'}</button>
        <button type="button" class="wp-hear wp-ok">OK</button></div>`;
      const station = tut.station;
      promptEl.querySelector('.wp-play').onclick = () => {
        if (friend) { endTutorial(); nearStation = null; walkToNode('garden'); return; }
        // Penta stays to see how the challenge goes, then points to the garden.
        audio.update(false, performance.now());
        onEnter(station.activity.id, { mode: TUTORIAL.mode, start: 'challenge' });
      };
      promptEl.querySelector('.wp-ok').onclick = () => { endTutorial(); nearStation = null; };
      say = friend ? 'Penta is your friend! Penta will walk with you now. Plant something in your garden.'
        : `You did it! Penta gave you ${TUTORIAL.gift} stars. Win the challenge and Penta will walk with you.`;
    } else {
      const off = tut.offRoute;
      promptEl.className = `w-prompt guide${tut.phase === 'lead' ? ' compact' : ''}`;
      const line = tut.phase === 'greet'
        ? '<b>👋 Hi! I’m Penta.</b> Drag anywhere to walk — follow me to my bells!'
        : off ? '<b>This way!</b> Penta is waiting back on the path.' : '<b>Follow Penta</b> to the bells.';
      promptEl.innerHTML = `
        <div class="wp-row"><span class="wp-art">${portraitImg(tut.def)}</span><div class="wp-text"><p class="wp-say">${line}</p></div></div>
        <div class="wp-actions"><button type="button" class="wp-play">🚶 Walk with Penta</button>
        <button type="button" class="wp-hear wp-skip">Skip</button></div>`;
      promptEl.querySelector('.wp-play').onclick = () => { walkToNode(TUTORIAL.node); };
      promptEl.querySelector('.wp-skip').onclick = () => { onTutorial?.('skip'); endTutorial(); };
      say = tut.phase === 'greet' ? 'Hi! I am Penta. Drag anywhere to walk. Follow me to my bells!' : off ? 'This way! Penta is waiting back on the path.' : '';
    }
    promptEl.classList.remove('hidden');
    root.style.setProperty('--prompt-h', `${promptEl.offsetHeight}px`);
    root.style.setProperty('--prompt-w', `${promptEl.offsetWidth}px`);
    if (say) speak?.(say);
  }

  function enter(s) {
    audio.update(false, performance.now()); // the world goes quiet before the activity makes a sound
    const guided = tut && s === tut.station && (tut.phase === 'arrived' || tut.phase === 'lead');
    onEnter(s.activity.id, guided ? { mode: TUTORIAL.mode, start: 'practice' } : {});
  }

  // Path choices sit at the edge of the screen in the direction they lead.
  function renderWays() {
    const here = nodeAt(pos);
    const key = moving || !here ? '' : here;
    if (key === lastWaysKey) return;
    lastWaysKey = key;
    waysEl.innerHTML = '';
    if (!key) return;
    const want = tut && (tut.phase === 'greet' || tut.phase === 'lead') ? route(here, TUTORIAL.node)?.nodes[1] : null;
    for (const to of neighbours(here)) {
      const u = unitDir(here, to);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `w-way dir-${OCTANT_NAMES[octantFor(u)]}${to === want ? ' guide-way' : ''}`;
      b.dataset.to = to;
      b.innerHTML = `<span aria-hidden="true">${arrowFor(u)}</span> ${esc(exitLabel(here, to))}`;
      b.onclick = () => { autoRoute = stopsAlong(here, to); };
      waysEl.appendChild(b);
    }
  }

  // ---------------- loop ----------------
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); // slow devices still walk at full speed
    last = now;
    if (!visible || document.hidden) { audio.update(false, now); return; }
    if (contextLost) return;
    const paused = root.hasAttribute('inert');
    audio.update(!paused, now);
    if (paused && stage.phase === 'playing') stopConcert('covered'); // at once, before the covered-frame throttle
    if (!paused) watchSpeed(now - last0);
    last0 = now;
    if (paused) {
      // Covered by a panel: leave the activity (often a timing game) the whole
      // frame, and only refresh the dimmed picture behind it about once a second.
      if (now - lastCoveredDraw < 1000) return;
      lastCoveredDraw = now;
    }
    const before = pointNow();
    if (!paused) {
      const dir = inputDir();
      const pushing = Math.hypot(dir.x, dir.z) > 0.2;
      if (!pushing) holdForRelease = false;
      if (pushing && !holdForRelease) {
        autoRoute = null;
        const r = step(pos, dir, WALK_SPEED * dt);
        pos = r.pos;
        if (r.reason === 'station') holdForRelease = true;
      } else if (!pushing) {
        advanceAuto(dt);
      }
    }
    const p = pointNow();
    const dx = p.x - before.x, dz = p.z - before.z;
    const stepLen = Math.hypot(dx, dz);
    moving = stepLen > 1e-4;
    const t = now / 1000;
    if (moving) {
      heading = lerpAngle(heading, Math.atan2(dx, dz), dt * 12);
      walkPhase += dt * 11;
      const n = Math.floor(walkPhase / Math.PI);
      if (n !== stepCount) { stepCount = n; audio.footstep(n % 2 === 0); }
    }
    if (wasMoving && !moving) onStopped();
    wasMoving = moving;

    // avatar pose
    const swing = moving ? Math.sin(walkPhase) : 0;
    avatar.group.position.set(p.x, 0.1 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.06 : Math.sin(t * 2) * 0.012), p.z);
    avatar.group.rotation.y = heading;
    avatar.legs[0].rotation.x = swing * 0.6;
    avatar.legs[1].rotation.x = -swing * 0.6;
    avatar.arms[0].rotation.x = -swing * 0.5;
    avatar.arms[1].rotation.x = swing * 0.5;

    // stations: creatures notice you, sing as you come near, celebrate a new friendship
    const st = moving ? null : stationAt();
    if (st !== nearStation) { nearStation = st; }
    for (const s of world.stations.values()) {
      const d = Math.hypot(s.pos.x - p.x, s.pos.z - p.z);
      s.group.visible = d < 46;
      if (!s.group.visible) continue;
      const awake = isAwake(s.def);
      if (!paused) {
        if (d < 9 && !s.near) {
          s.near = true;
          if (s.def && audio.motif(s.def, 0.6 - d * 0.035, now)) s.singUntil = now + 2600;
          if (awake) s.waveUntil = now + 1400;
        } else if (d > 11.5) s.near = false;
      }
      const lively = awake || (s.demoUntil ?? 0) > now;
      s.creature.update(t, lively);
      if (s.def) {
        const celebrating = (s.celebrateUntil ?? 0) > now;
        const g = s.creature.group;
        g.rotation.y = celebrating && !calm ? g.rotation.y + dt * 9 : lerpAngle(g.rotation.y, d < 8 ? Math.atan2(p.x - s.pos.x, p.z - s.pos.z) : s.homeYaw, dt * 5);
        g.position.y = 0.44 + (celebrating ? Math.abs(Math.sin(t * 9)) * 0.5
          : (s.waveUntil ?? 0) > now ? Math.abs(Math.sin(t * 11)) * 0.18
            : (s.singUntil ?? 0) > now ? Math.abs(Math.sin(t * 6)) * 0.06 : 0);
      }
      s.d = d;
      s.zzz.visible = !!s.def && !awake && d < 20;
      s.zzz.position.y = (s.creature.group.userData.top ?? 1.3) + 1 + Math.sin(t * 1.5) * 0.1;
      s.ring.visible = s === nearStation;
    }
    // Signs: one thing at a time. Only the nearest station shows its name (the
    // card names the one you are standing at), and only the nearest crossing
    // shows its boards — which give way to the direction buttons once you stop.
    let nearestSt = null;
    for (const s of world.stations.values()) if (s.group.visible && s.d < 15 && (!nearestSt || s.d < nearestSt.d)) nearestSt = s;
    const fade = Math.min(1, dt * 6);
    for (const s of world.stations.values()) {
      if (!s.group.visible) continue;
      const want = s === nearestSt && s !== nearStation ? Math.min(1, (15 - s.d) / 3) : 0;
      s.signO = (s.signO ?? 0) + (want - (s.signO ?? 0)) * fade;
      s.sign.visible = s.signO > 0.02;
      s.sign.material.opacity = s.signO;
    }
    let nearJ = null, nearJd = 13;
    for (const sp of world.signposts) {
      const dj = Math.hypot(sp.jx - p.x, sp.jz - p.z);
      if (dj < nearJd) { nearJd = dj; nearJ = sp.junction; }
    }
    const chipsShowing = !moving && !!nodeAt(pos);
    for (const sp of world.signposts) {
      const want = sp.junction === nearJ && !chipsShowing ? Math.min(1, (13 - nearJd) / 3) : 0;
      sp.o += (want - sp.o) * fade;
      sp.sprite.visible = sp.post.visible = sp.o > 0.02;
      sp.sprite.material.opacity = sp.o;
    }
    updateTutorial(paused ? 0 : dt, t, p);
    updateCompanion(dt, t, p);
    updateStage(dt, t, now, paused);
    if (comp && stage.band.some((b) => b.id === comp.id)) comp.creature.group.visible = false;
    garden.group.visible = Math.hypot(GARDEN_PLOT.x - p.x, GARDEN_PLOT.z - p.z) < 46;
    sparkles.update(dt);
    if (tut && !tut.hello && audio.active) { tut.hello = true; audio.hello(); }

    // calm follow camera: fixed direction, closer and lower than a map view;
    // it leans a little toward where you are walking, and at a station it
    // moves in to frame you and the creature together.
    const portrait = innerWidth < innerHeight;
    const onStage = stage.phase !== 'idle' && stage.band.length > 0;
    const focus = nearStation ? nearStation.pos : onStage ? BANDSTAND : null;
    const zoom = nearStation ? 0.84 : onStage ? 0.9 : 1;
    const back = (portrait ? 12.5 : 10.5) * zoom;
    const up = (portrait ? 9.6 : 6.8) * zoom;
    const fx = focus ? p.x + (focus.x - p.x) * 0.45 : p.x;
    const fz = focus ? p.z + (focus.z - p.z) * 0.45 : p.z;
    const lead = moving && !calm ? 2.4 : 0;
    const ka = Math.min(1, dt * (moving ? 1.8 : 4.5)); // lean in gently, come to rest promptly
    ahead.x += ((stepLen ? dx / stepLen : 0) * lead - ahead.x) * ka;
    ahead.z += ((stepLen ? dz / stepLen : 0) * lead - ahead.z) * ka;
    // When the card sits beside the view (phone landscape), slide the view
    // over so the walker stands in the open part, not under the card.
    let side = 0;
    if (sideCard.matches && !promptEl.classList.contains('hidden')) {
      const halfW = Math.hypot(back, up - 0.9) * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
      side = (1 - promptEl.offsetLeft / root.clientWidth) * halfW;
    }
    const wantPos = new THREE.Vector3(fx + ahead.x + side, up, fz + back + ahead.z);
    const wantLook = new THREE.Vector3(fx + ahead.x + side, 0.9, fz + ahead.z + (portrait ? 2.4 : -0.4));
    if (!camPos) { camPos = wantPos.clone(); camLook = wantLook.clone(); }
    const k = Math.min(1, dt * 3.2);
    camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    sun.position.set(p.x + 14, 26, p.z + 10);
    sun.target.position.set(p.x, 0, p.z);

    // HUD
    renderPrompt();
    renderWays();
    const where = describeWhere();
    if (whereEl.textContent !== where) whereEl.textContent = where;
    resize();
    renderer.render(scene, camera);
  }

  function onStopped() {
    const p = pointNow();
    const id = nodeAt(pos) ?? nearestNode(p.x, p.z).node.id;
    onPosition?.(id, nodeById(id).zone);
  }

  let lastSize = '';
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    const key = `${w}x${h}`;
    if (key === lastSize || !w || !h) return;
    lastSize = key;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 52 : 42;
    camera.updateProjectionMatrix();
    lastPromptKey = null;
  }

  // ---------------- input ----------------
  const KEYMAP = { ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', w: 'w', a: 'a', s: 's', d: 'd', W: 'w', A: 'a', S: 's', D: 'd' };
  function blockedTarget(e) {
    return root.hasAttribute('inert') || !visible || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || document.querySelector('.overlay:not(.hidden)');
  }
  window.addEventListener('keydown', (e) => {
    if (blockedTarget(e)) return;
    const k = KEYMAP[e.key];
    if (k) { e.preventDefault(); keys.add(k); return; }
    if (e.key === 'Enter' && nearStation && e.target === document.body) { e.preventDefault(); enter(nearStation); }
  });
  window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (k) keys.delete(k); });
  // Interrupted input (app switch, call, lock screen, focus loss): never keep walking.
  const releaseAll = () => { keys.clear(); stick = null; holdForRelease = false; stickEl.classList.add('hidden'); };
  window.addEventListener('blur', releaseAll);
  // In the background the frame loop stops, so the world channel is shut here
  // (on the audio clock) — the breeze must not keep playing behind a locked screen.
  const goQuiet = () => audio.update(false, performance.now());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); stopConcert('covered'); goQuiet(); } });
  window.addEventListener('pagehide', goQuiet);
  // A panel covering the world makes it inert: shut the channel at that moment,
  // not on the next drawn frame (a slow device may take a while to draw one).
  if (typeof MutationObserver === 'function') {
    new MutationObserver(() => { if (root.hasAttribute('inert')) goQuiet(); }).observe(root, { attributes: true, attributeFilter: ['inert'] });
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  canvas.addEventListener('pointerdown', (e) => {
    if (root.hasAttribute('inert')) return;
    try { canvas.setPointerCapture?.(e.pointerId); } catch { /* not a captured pointer */ }
    stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    stick.x = e.clientX; stick.y = e.clientY;
    if (!stick.moved && Math.hypot(stick.x - stick.x0, stick.y - stick.y0) > 10) {
      stick.moved = true;
      stickEl.classList.remove('hidden');
      const r = root.getBoundingClientRect();
      stickEl.style.left = `${stick.x0 - r.left}px`;
      stickEl.style.top = `${stick.y0 - r.top}px`;
    }
    if (stick.moved) {
      const dx = stick.x - stick.x0, dy = stick.y - stick.y0;
      const m = Math.min(46, Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1);
      stickEl.firstElementChild.style.transform = `translate(${dx * m}px, ${dy * m}px)`;
    }
  });
  const endStick = (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    const wasTap = !stick.moved && performance.now() - stick.t0 < 450;
    stick = null;
    stickEl.classList.add('hidden');
    if (wasTap) tapAt(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', endStick);
  canvas.addEventListener('pointercancel', endStick);

  // A tap walks there: a station (its platform, creature or sign) or the path
  // point nearest the tap. Empty countryside far from paths does nothing.
  function tapAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const groups = [...world.stations.values()].filter((s) => s.group.visible);
    const hits = raycaster.intersectObjects(groups.map((s) => s.group), true).filter((h) => h.object.visible);
    if (hits.length) {
      const s = groups.find((st) => { let o = hits[0].object; while (o) { if (o === st.group) return true; o = o.parent; } return false; });
      if (s) { walkToNode(s.node.id); return; }
    }
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return;
    const near = nearestNode(hit.x, hit.z);
    if (near.distance <= 7) walkToNode(near.node.id);
  }

  // ---------------- public ----------------
  // Called after an activity closes: new friends celebrate, the companion updates.
  function refresh() {
    const now = performance.now();
    let celebrated = false;
    for (const s of world.stations.values()) {
      if (!s.def) continue;
      const friend = isBefriended(s.def.id);
      if (friend && !s.wasFriend) {
        s.celebrateUntil = now + 2600;
        sparkles.burst(s.pos.x, 1.6, s.pos.z);
        celebrated = true;
      }
      s.wasFriend = friend;
    }
    if (celebrated) audio.fanfare();
    syncCompanion();
    garden.sync(state.placed);
    stage.dismissed = false;
    lastPromptKey = null;
    lastWaysKey = '-';
  }

  if (!state.world?.greeted && state.collection.length === 0) startTutorial();
  syncCompanion();

  return {
    show() { root.classList.remove('hidden'); visible = true; last = performance.now(); lastSize = ''; if (!raf) raf = requestAnimationFrame(frame); },
    hide() { root.classList.add('hidden'); visible = false; keys.clear(); stopConcert('covered'); audio.update(false, performance.now()); },
    refresh,
    quiet: goQuiet,
    walkTo(activityOrNode) {
      const n = nodeById(activityOrNode) ?? NODES.find((x) => x.activity === activityOrNode);
      return n ? walkToNode(n.id) : false;
    },
    // The guide reacts to the first success in its game (see main.js).
    tutorialEvent(name, modeId) {
      if (!tut || tut.phase === 'won') return false;
      if (name === 'win' && modeId === TUTORIAL.mode) { tut.phase = 'won'; lastPromptKey = null; return true; }
      return false;
    },
    portrait: (def, mood) => portraits.get(def, mood),
    portraitImg,
    get tutorial() { return tut ? { phase: tut.phase, onPlatform: tut.onPlatform, offRoute: tut.offRoute } : null; },
    get companion() { return comp ? { id: comp.id, visible: comp.creature.group.visible, x: comp.x, z: comp.z } : null; },
    get pos() { return { ...pos }; },
    get point() { return pointNow(); },
    get node() { return nodeAt(pos); },
    get moving() { return moving || !!autoRoute; },
    get station() { return nearStation?.activity.id ?? null; },
    get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
    get zone() { const p = pointNow(); return nearestNode(p.x, p.z).node.zone; },
    // For automated checks: how much is on screen and what the world channel is doing.
    get labels() {
      return { stations: [...world.stations.values()].filter((s) => s.group.visible && s.sign.visible).length, signposts: world.signposts.filter((s) => s.sprite.visible).length };
    },
    get sound() { return { active: audio.active, bus: audio.busGain }; },
    // The Bandstand and the garden plot, for automated checks.
    get bandstand() { return { shown: !promptEl.classList.contains('hidden') && promptEl.classList.contains('band'), phase: stage.phase, song: stage.song?.id ?? null, band: stage.band.map((b) => ({ id: b.id, part: b.part, y: b.creature.group.position.y })), transpose: stage.transpose ?? null, lastEnd: stage.lastEnd ?? null }; },
    get garden() { return { pieces: garden.count, meshes: garden.meshes, visible: garden.group.visible }; },
    get quality() { return { level: quality, ...QUALITY[quality], pinned, lost: contextLost }; },
    renderer,
  };
}
