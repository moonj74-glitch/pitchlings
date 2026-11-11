// The walkable 3D music world (presentation + input). The avatar really walks,
// but only along the path corridors (paths.js): arrow keys / WASD, or drag
// anywhere on the screen like a joystick. Tapping a station, a signpost
// direction or a spot near a path walks there along the paths. Standing at a
// station shows its prompt; activities open as panels over the world and
// closing them leaves the avatar and camera exactly where they were.
import * as THREE from 'three';
import {
  NODES, nodeById, neighbours, atNode, pointOf, nodeAt, step, route, nearestNode, exitLabel, unitDir,
  startNode, WALK_SPEED, STATION_REACH, edgeLength,
} from './paths.js';
import { buildWorldScene, arrowFor } from './scene.js';
import { mat } from './creature3d.js';
import { activityById, zoneById } from '../park/catalog.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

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
  return { group: g, legs };
}

export function createWorldView({ root, state, isBefriended, onEnter, onDemo, onPosition }) {
  root.innerHTML = `
    <canvas class="w-canvas" aria-label="The music world. Use the arrow keys or drag to walk along the paths."></canvas>
    <div class="w-hud">
      <div class="w-where" role="status" aria-live="polite"></div>
      <div class="w-prompt hidden" role="group" aria-label="Activity here"></div>
      <div class="w-ways" role="group" aria-label="Paths from here"></div>
      <div class="w-help">Drag to walk · arrow keys or WASD · Enter to play</div>
      <div class="w-stick hidden" aria-hidden="true"><i></i></div>
    </div>`;
  const canvas = root.querySelector('.w-canvas');
  const whereEl = root.querySelector('.w-where');
  const promptEl = root.querySelector('.w-prompt');
  const waysEl = root.querySelector('.w-ways');
  const stickEl = root.querySelector('.w-stick');
  const helpEl = root.querySelector('.w-help');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x7fbf86, 1.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sun.castShadow = true;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const world = buildWorldScene(scene);
  const avatar = buildAvatar();
  scene.add(avatar.group);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 260);

  // ---------------- state ----------------
  let pos = atNode(startNode(state.world?.node, state.location));
  let heading = Math.PI;
  let autoRoute = null; // [nodeId, …] walking assist
  let moving = false;
  let wasMoving = false;
  let walkPhase = 0;
  const keys = new Set();
  let stick = null; // { id, x0, y0, x, y, t0, moved }
  let camPos = null;
  let camLook = null;
  let visible = false;
  let raf = 0;
  let last = performance.now();
  let nearStation = null;
  let lastWaysKey = '';
  let holdForRelease = false; // arrived at a station: wait until the input is let go

  const pointNow = () => pointOf(pos);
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
      const forward = pos.b === target;
      const A = nodeById(pos.a), B = nodeById(pos.b);
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (forward) {
        const room = (1 - pos.t) * len;
        if (left >= room) { left -= room; pos = { a: pos.b, b: pos.a, t: 0 }; } else { pos = { ...pos, t: pos.t + left / len }; left = 0; }
      } else if (pos.a === target) {
        const room = pos.t * len;
        if (left >= room) { left -= room; pos = { a: pos.a, b: pos.b, t: 0 }; } else { pos = { ...pos, t: pos.t - left / len }; left = 0; }
      } else { autoRoute = null; }
    }
    return true;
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
  function renderPrompt(s) {
    if (!s) { promptEl.classList.add('hidden'); promptEl.innerHTML = ''; return; }
    const friend = s.def ? isBefriended(s.def.id) : null;
    promptEl.innerHTML = `
      <div class="wp-title"><b>${s.activity.icon} ${esc(s.activity.title)}</b>${s.def ? `<small>${friend ? `💚 ${esc(s.def.name)}` : `💤 ${esc(s.def.name)} is waiting to be befriended`}</small>` : ''}</div>
      <p>${esc(s.activity.teaches)}</p>
      <div class="wp-actions"><button type="button" class="wp-play">▶ ${s.activity.engine === 'garden' ? 'Open the garden' : 'Play'}</button>
      <button type="button" class="wp-hear">🔊 Hear it</button></div>`;
    promptEl.classList.remove('hidden');
    promptEl.querySelector('.wp-play').onclick = () => onEnter(s.activity.id);
    promptEl.querySelector('.wp-hear').onclick = () => { s.demoUntil = performance.now() + 3200; onDemo(s.activity.id); };
  }
  function renderWays() {
    const here = nodeAt(pos);
    const key = moving || !here ? '' : here;
    if (key === lastWaysKey) return;
    lastWaysKey = key;
    waysEl.innerHTML = '';
    if (!key) return;
    for (const to of neighbours(here)) {
      const u = unitDir(here, to);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'w-way';
      b.dataset.to = to;
      b.innerHTML = `<span aria-hidden="true">${arrowFor(u)}</span> ${esc(exitLabel(here, to))}`;
      b.onclick = () => { const chain = stopsAlong(here, to); autoRoute = chain; };
      waysEl.appendChild(b);
    }
  }

  // ---------------- loop ----------------
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); // slow devices still walk at full speed
    last = now;
    if (!visible || document.hidden) return;
    const paused = root.hasAttribute('inert');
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
    moving = Math.hypot(dx, dz) > 1e-4;
    if (moving) {
      const target = Math.atan2(dx, dz);
      let dh = target - heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      heading += dh * Math.min(1, dt * 12);
      walkPhase += dt * 11;
      helpEl.classList.add('faded');
    }
    if (wasMoving && !moving) onStopped();
    wasMoving = moving;
    // avatar pose
    avatar.group.position.set(p.x, 0.1 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.06 : 0), p.z);
    avatar.group.rotation.y = heading;
    avatar.legs[0].rotation.x = moving ? Math.sin(walkPhase) * 0.6 : 0;
    avatar.legs[1].rotation.x = moving ? -Math.sin(walkPhase) * 0.6 : 0;
    // calm follow camera: fixed angle, eased
    const portrait = innerWidth < innerHeight;
    const back = portrait ? 17 : 13;
    const up = portrait ? 17 : 11;
    const wantPos = new THREE.Vector3(p.x, up, p.z + back);
    // Portrait: aim a little behind the avatar so it sits above the station card.
    const wantLook = new THREE.Vector3(p.x, 0.8, p.z + (portrait ? 3.5 : -1));
    if (!camPos) { camPos = wantPos.clone(); camLook = wantLook.clone(); }
    const k = Math.min(1, dt * 3.2);
    camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    sun.position.set(p.x + 14, 26, p.z + 10);
    sun.target.position.set(p.x, 0, p.z);
    // creatures nearby animate; sleeping ones breathe
    const t = now / 1000;
    for (const s of world.stations.values()) {
      if (Math.hypot(s.pos.x - p.x, s.pos.z - p.z) > 40) continue;
      const awake = s.def ? isBefriended(s.def.id) : true;
      s.creature.update(t, awake || (s.demoUntil ?? 0) > now);
      s.zzz.visible = !!s.def && !awake;
      s.zzz.position.y = (s.creature.group.userData.top ?? 1.3) + 1 + Math.sin(t * 1.5) * 0.1;
      s.ring.visible = s === nearStation;
    }
    // HUD
    const st = moving ? null : stationAt();
    if (st !== nearStation) { nearStation = st; renderPrompt(st); }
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
    camera.fov = w < h ? 50 : 42;
    camera.updateProjectionMatrix();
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
    if (e.key === 'Enter' && nearStation && e.target === document.body) { e.preventDefault(); onEnter(nearStation.activity.id); }
  });
  window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (k) keys.delete(k); });
  // Interrupted input (app switch, call, lock screen, focus loss): never keep walking.
  const releaseAll = () => { keys.clear(); stick = null; holdForRelease = false; stickEl.classList.add('hidden'); };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  canvas.addEventListener('pointerdown', (e) => {
    if (root.hasAttribute('inert')) return;
    canvas.setPointerCapture?.(e.pointerId);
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
    const groups = [...world.stations.values()];
    const hits = raycaster.intersectObjects(groups.map((s) => s.group), true);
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
  function refresh() { nearStation = null; renderPrompt(null); lastWaysKey = '-'; }
  const api = {
    show() { root.classList.remove('hidden'); visible = true; last = performance.now(); lastSize = ''; if (!raf) raf = requestAnimationFrame(frame); },
    hide() { root.classList.add('hidden'); visible = false; keys.clear(); },
    refresh,
    walkTo(activityOrNode) {
      const n = nodeById(activityOrNode) ?? NODES.find((x) => x.activity === activityOrNode);
      return n ? walkToNode(n.id) : false;
    },
    get pos() { return { ...pos }; },
    get point() { return pointNow(); },
    get node() { return nodeAt(pos); },
    get moving() { return moving || !!autoRoute; },
    get station() { return nearStation?.activity.id ?? null; },
    get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
    get zone() { const p = pointNow(); return nearestNode(p.x, p.z).node.zone; },
    renderer,
  };
  return api;
}
