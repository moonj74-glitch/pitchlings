// Builds the walkable music world in three.js: island, paths with fences,
// planting off the paths, region landmarks, junction signposts and an
// activity station (platform + creature + sign) on every station node.
// Presentation only: layout comes from paths.js, rules from src/game + src/park.
import * as THREE from 'three';
import { NODES, EDGES, nodeById, neighbours, exitLabel, unitDir, PATH_WIDTH } from './paths.js';
import { ZONES, activityById } from '../park/catalog.js';
import { creatureById } from '../game/data/creatures.js';
import { buildCreature, mat } from './creature3d.js';
import { makeRng } from '../core/rng.js';

const ISLAND_R = 52;
const zoneColor = (id) => ZONES.find((z) => z.id === id)?.color ?? '#1fa38a';
const segDist = (px, pz, a, b) => {
  const abx = b.x - a.x, abz = b.z - a.z;
  const l2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / l2));
  return Math.hypot(px - (a.x + abx * t), pz - (a.z + abz * t));
};
export const distanceToPaths = (x, z) => Math.min(...EDGES.map(([a, b]) => segDist(x, z, nodeById(a), nodeById(b))));

// ---------------- text labels (canvas sprites) ----------------
export function labelSprite(lines, { color = '#1fa38a', width = 4.2, big = 46 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = lines.length > 1 ? 196 : 128;
  const g = cv.getContext('2d');
  const r = 36;
  g.fillStyle = 'rgba(31,59,54,0.18)';
  roundRect(g, 10, 14, cv.width - 20, cv.height - 22, r); g.fill();
  g.fillStyle = '#ffffff';
  roundRect(g, 8, 6, cv.width - 16, cv.height - 22, r); g.fill();
  g.lineWidth = 10; g.strokeStyle = color; g.stroke();
  g.fillStyle = '#1f3b36';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${big}px ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif`;
  g.fillText(lines[0], cv.width / 2, lines.length > 1 ? 62 : cv.height / 2 - 6, cv.width - 50);
  if (lines[1]) {
    g.fillStyle = '#4d6b64';
    g.font = `700 ${Math.round(big * 0.66)}px ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif`;
    g.fillText(lines[1], cv.width / 2, 126, cv.width - 50);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sp.scale.set(width, width * (cv.height / cv.width), 1);
  sp.renderOrder = 5;
  return sp;
}
// Floating "z z" over a sleeping creature (no card behind it).
function zzzSprite() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const g = cv.getContext('2d');
  g.font = '900 64px ui-rounded, system-ui, sans-serif';
  g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.fillStyle = '#3b9fd1';
  g.strokeText('z', 18, 104); g.fillText('z', 18, 104);
  g.font = '900 44px ui-rounded, system-ui, sans-serif';
  g.strokeText('z', 72, 56); g.fillText('z', 72, 56);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set(0.9, 0.9, 1);
  return sp;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function mesh(geometry, material, x = 0, y = 0, z = 0, { cast = true, receive = false } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

// ---------------- the island ----------------
function ground(scene) {
  const water = mesh(new THREE.CircleGeometry(140, 48).rotateX(-Math.PI / 2), mat(0x7cc8e8, { roughness: 0.3 }), 0, -0.6, 0, { cast: false, receive: true });
  scene.add(water);
  const cliff = mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 2, 1.2, 64), mat(0xd9b77e), 0, -0.6, 0, { cast: false, receive: true });
  scene.add(cliff);
  const grass = mesh(new THREE.CircleGeometry(ISLAND_R, 64).rotateX(-Math.PI / 2), mat(0x8fd694, { roughness: 0.95 }), 0, 0.001, 0, { cast: false, receive: true });
  scene.add(grass);
  // Region patches: each grouping has its own tinted meadow under its paths.
  const patch = (zone, x, z, r) => {
    const col = new THREE.Color(zoneColor(zone)).lerp(new THREE.Color(0x9fdcab), 0.72);
    scene.add(mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), mat(col.getHex(), { roughness: 0.95 }), x, 0.01, z, { cast: false, receive: true }));
  };
  patch('pitch-grove', -27, -14, 15);
  patch('rhythm-valley', 27, -14, 15);
  patch('harmony-highlands', 0, -24, 12);
  patch('scale-caverns', -21, 11, 9);
  patch('composition-kingdom', 21, 11, 9);
  patch('settlement', 0, 7, 8);
}

function paths(scene) {
  const pathM = mat(0xf6e3b4, { roughness: 0.9 });
  const edgeM = mat(0xd8bf86, { roughness: 0.9 });
  for (const [a, b] of EDGES) {
    const A = nodeById(a), B = nodeById(b);
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const ang = Math.atan2(B.x - A.x, B.z - A.z);
    const mid = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
    const border = mesh(new THREE.BoxGeometry(PATH_WIDTH + 0.5, 0.08, len), edgeM, mid.x, 0.04, mid.z, { cast: false, receive: true });
    border.rotation.y = ang; scene.add(border);
    const top = mesh(new THREE.BoxGeometry(PATH_WIDTH, 0.1, len), pathM, mid.x, 0.06, mid.z, { cast: false, receive: true });
    top.rotation.y = ang; scene.add(top);
  }
  for (const n of NODES) {
    const r = n.kind === 'junction' ? 2.6 : PATH_WIDTH / 2;
    scene.add(mesh(new THREE.CylinderGeometry(r + 0.25, r + 0.25, 0.08, 28), edgeM, n.x, 0.04, n.z, { cast: false, receive: true }));
    scene.add(mesh(new THREE.CylinderGeometry(r, r, 0.1, 28), pathM, n.x, 0.06, n.z, { cast: false, receive: true }));
  }
  // Stepping stones along each path make the walking direction readable.
  const stoneGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.06, 10);
  const stones = [];
  for (const [a, b] of EDGES) {
    const A = nodeById(a), B = nodeById(b);
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    for (let d = 1.6; d < len - 1.4; d += 1.6) stones.push({ x: A.x + ((B.x - A.x) * d) / len, z: A.z + ((B.z - A.z) * d) / len });
  }
  const inst = new THREE.InstancedMesh(stoneGeo, mat(0xe6cf98, { roughness: 0.9 }), stones.length);
  const m4 = new THREE.Matrix4();
  stones.forEach((s, i) => inst.setMatrixAt(i, m4.makeTranslation(s.x, 0.12, s.z)));
  inst.receiveShadow = true;
  scene.add(inst);
}

// Low fences along both sides of every path (open at nodes) show where you can walk.
function fences(scene) {
  const posts = [];
  const rails = [];
  for (const [a, b] of EDGES) {
    const A = nodeById(a), B = nodeById(b);
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const u = { x: (B.x - A.x) / len, z: (B.z - A.z) / len };
    const n = { x: -u.z, z: u.x };
    const start = nodeById(a).kind === 'junction' ? 3.2 : 1.8;
    const end = len - (nodeById(b).kind === 'junction' ? 3.2 : 1.8);
    if (end - start < 1) continue;
    for (const side of [-1, 1]) {
      const off = side * (PATH_WIDTH / 2 + 0.55);
      let prev = null;
      for (let d = start; d <= end + 0.01; d += Math.max(1, (end - start) / Math.ceil((end - start) / 2.2))) {
        const p = { x: A.x + u.x * d + n.x * off, z: A.z + u.z * d + n.z * off };
        if (Math.hypot(p.x, p.z) > ISLAND_R - 1 || distanceToPaths(p.x, p.z) < PATH_WIDTH / 2 + 0.3) { prev = null; continue; }
        posts.push(p);
        if (prev) rails.push({ a: prev, b: p });
        prev = p;
      }
    }
  }
  const postM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.75, 8), mat(0xffffff, { roughness: 0.6 }), posts.length);
  const m4 = new THREE.Matrix4();
  posts.forEach((p, i) => postM.setMatrixAt(i, m4.makeTranslation(p.x, 0.38, p.z)));
  postM.castShadow = true;
  scene.add(postM);
  const railM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.09, 1), mat(0xfff4dc, { roughness: 0.6 }), rails.length * 2);
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  let k = 0;
  for (const r of rails) {
    const len = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(r.b.x - r.a.x, r.b.z - r.a.z));
    for (const y of [0.35, 0.62]) {
      v.set((r.a.x + r.b.x) / 2, y, (r.a.z + r.b.z) / 2);
      s.set(1, 1, len);
      railM.setMatrixAt(k++, m4.compose(v, q, s));
    }
  }
  railM.castShadow = true;
  scene.add(railM);
}

// Trees, bushes and flowers fill the space between corridors, never on them.
function planting(scene, avoid) {
  const rng = makeRng(7);
  const trees = [], bushes = [], flowers = [];
  for (let i = 0; i < 1400; i++) {
    const x = (rng.next() * 2 - 1) * ISLAND_R;
    const z = (rng.next() * 2 - 1) * ISLAND_R;
    const rr = Math.hypot(x, z);
    if (rr > ISLAND_R - 2) continue;
    const dp = distanceToPaths(x, z);
    if (avoid.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) continue;
    const roll = rng.next();
    if (dp > 5.5 && roll < 0.08 && trees.length < 90) trees.push({ x, z, s: 0.8 + rng.next() * 0.6 });
    else if (dp > 3.4 && roll < 0.2 && bushes.length < 110) bushes.push({ x, z, s: 0.5 + rng.next() * 0.4 });
    else if (dp > 2.4 && roll < 0.42 && flowers.length < 260) flowers.push({ x, z, c: rng.next() });
  }
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.28, 1.6, 8), mat(0xa16207), trees.length);
  const canopy = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), mat(0x4fbf73, { roughness: 0.8 }), trees.length * 2);
  const greens = [0x4fbf73, 0x3fae66, 0x63c97f];
  trees.forEach((t, i) => {
    trunk.setMatrixAt(i, m4.compose(new THREE.Vector3(t.x, 0.8 * t.s, t.z), q, sc.set(t.s, t.s, t.s)));
    canopy.setMatrixAt(i * 2, m4.compose(new THREE.Vector3(t.x, 2.1 * t.s, t.z), q, sc.set(1.25 * t.s, 1.1 * t.s, 1.25 * t.s)));
    canopy.setMatrixAt(i * 2 + 1, m4.compose(new THREE.Vector3(t.x + 0.35 * t.s, 2.7 * t.s, t.z - 0.2 * t.s), q, sc.set(0.8 * t.s, 0.75 * t.s, 0.8 * t.s)));
    canopy.setColorAt(i * 2, new THREE.Color(greens[i % 3]));
    canopy.setColorAt(i * 2 + 1, new THREE.Color(greens[(i + 1) % 3]));
  });
  trunk.castShadow = canopy.castShadow = true;
  scene.add(trunk, canopy);
  const bush = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), mat(0x5cc98a, { roughness: 0.85 }), bushes.length);
  bushes.forEach((b, i) => bush.setMatrixAt(i, m4.compose(new THREE.Vector3(b.x, 0.35 * b.s, b.z), q, sc.set(b.s, b.s * 0.75, b.s))));
  bush.castShadow = true;
  scene.add(bush);
  const flower = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0xffffff, { roughness: 0.6 }), flowers.length);
  const fc = [0xf9a8d4, 0xfde047, 0xffffff, 0xc4b5fd, 0xfb923c];
  flowers.forEach((f, i) => { flower.setMatrixAt(i, m4.makeTranslation(f.x, 0.18, f.z)); flower.setColorAt(i, new THREE.Color(fc[Math.floor(f.c * fc.length)])); });
  scene.add(flower);
}

// ---------------- landmarks ----------------
function landmarks(scene) {
  const out = [];
  const add = (g, x, z, r) => { g.position.set(x, 0, z); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g); out.push({ x, z, r }); };
  // Pitch Grove: a great note tree.
  { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.6, 0.9, 4, 12), mat(0x92400e), 0, 2, 0));
    for (const [x, y, z, s] of [[0, 5, 0, 2.6], [-1.8, 4.3, 0.4, 1.8], [1.8, 4.4, -0.3, 1.9], [0.3, 6.3, 0.2, 1.7]]) g.add(mesh(new THREE.SphereGeometry(s, 20, 16), mat(0x34b26b, { roughness: 0.8 }), x, y, z));
    for (const [x, y] of [[-1, 4.5], [1.2, 5.6], [0.2, 3.9]]) { g.add(mesh(new THREE.SphereGeometry(0.28, 12, 10), mat(0x1f3b36), x, y, 2.3)); g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), mat(0x1f3b36), x + 0.25, y + 0.4, 2.3)); }
    add(g, -29, -1, 5); }
  // Rhythm Valley: a drum hut.
  { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 3, 24), mat(0xff8a5c), 0, 1.5, 0)); g.add(mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.3, 24), mat(0xfff4e0), 0, 3.1, 0));
    { const band = mesh(new THREE.TorusGeometry(2.62, 0.08, 6, 30), mat(0xfde68a), 0, 0.6, 0); band.rotation.x = Math.PI / 2; g.add(band); }
    for (const s of [-1, 1]) { const st = mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), mat(0x713f12), s * 1.2, 4.2, 0); st.rotation.z = s * 0.6; g.add(st); g.add(mesh(new THREE.SphereGeometry(0.25, 10, 8), mat(0xfde68a), s * 1.95, 5.2, 0)); }
    add(g, 29, -1, 5); }
  // Harmony Highlands: a columned hall on a hill.
  { const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xa594ef, { roughness: 0.9 }), 0, -1.5, 0));
    g.add(mesh(new THREE.BoxGeometry(6, 0.4, 3.4), mat(0xf5f3ff), 0, 4.0, 0));
    for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.6, 12), mat(0xede9fe), -2.2 + i * 1.47, 5.5, 1.2));
    g.add(mesh(new THREE.BoxGeometry(6.4, 0.4, 3.6), mat(0xf5f3ff), 0, 6.9, 0));
    const roof = mesh(new THREE.CylinderGeometry(0.01, 3.6, 1.4, 4), mat(0x8b72e8), 0, 7.8, 0); roof.rotation.y = Math.PI / 4; roof.scale.z = 0.55; g.add(roof);
    add(g, 0, -33, 7); }
  // Scale Caverns: a crystal cave.
  { const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(4, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x5b6b8c, { roughness: 0.9 }), 0, 0, 0));
    g.add(mesh(new THREE.SphereGeometry(2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x1e293b), 0, 0, 2.6));
    for (const [x, z, h] of [[-0.8, 3.4, 1.3], [0, 3.6, 1.9], [0.8, 3.4, 1.5], [-3.2, 1.5, 1.8], [3.0, 1.8, 1.4]]) g.add(mesh(new THREE.ConeGeometry(0.35, h, 6), mat(0x67e8f9, { roughness: 0.15, emissive: 0x22d3ee, emissiveIntensity: 0.25 }), x, h / 2, z));
    add(g, -30, 19, 5); }
  // Composition Kingdom: a castle.
  { const g = new THREE.Group(); const wall = mat(0xfde2ea); const roofM = mat(0xe8738f);
    g.add(mesh(new THREE.BoxGeometry(4.4, 3, 3), wall, 0, 1.5, 0));
    for (const s of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 4.4, 16), wall, s * 2.6, 2.2, 0)); g.add(mesh(new THREE.ConeGeometry(1.1, 1.6, 16), roofM, s * 2.6, 5.2, 0)); }
    g.add(mesh(new THREE.ConeGeometry(1.4, 1.8, 4), roofM, 0, 3.9, 0));
    g.add(mesh(new THREE.BoxGeometry(1.2, 1.8, 0.2), mat(0x9f1239), 0, 0.9, 1.55));
    add(g, 30, 19, 5); }
  // Home Settlement: a cottage by the garden.
  { const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(3.4, 2.4, 2.8), mat(0xfff7e6), 0, 1.2, 0));
    const roof = mesh(new THREE.ConeGeometry(2.8, 1.8, 4), mat(0xf97316), 0, 3.3, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
    g.add(mesh(new THREE.BoxGeometry(0.8, 1.4, 0.1), mat(0xb45309), 0, 0.7, 1.42));
    add(g, 6, 12, 4); }
  // A small fountain beside the plaza.
  { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.6, 24), mat(0xe2e8f0), 0, 0.3, 0)); g.add(mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.1, 24), mat(0x7dd3fc, { roughness: 0.15 }), 0, 0.58, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.4, 10), mat(0xe2e8f0), 0, 1.1, 0)); g.add(mesh(new THREE.SphereGeometry(0.35, 12, 10), mat(0x7dd3fc), 0, 1.9, 0));
    add(g, 5, -5, 3); }
  return out;
}

// ---------------- stations ----------------
function stationSide(n) {
  const nb = neighbours(n.id).map((id) => nodeById(id));
  const d = unitDir(nb[0].id, n.id);
  for (const side of [1, -1]) {
    const p = { x: n.x - d.z * side * 3.2, z: n.z + d.x * side * 3.2 };
    if (distanceToPaths(p.x, p.z) > 2.4 && Math.hypot(p.x, p.z) < ISLAND_R - 2) return p;
  }
  return { x: n.x + 3.2, z: n.z };
}

function stations(scene) {
  const out = new Map();
  for (const n of NODES.filter((x) => x.kind === 'station')) {
    const a = activityById(n.activity);
    const color = zoneColor(n.zone);
    const p = stationSide(n);
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.add(mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.4, 32), mat(color), 0, 0.2, 0, { receive: true }));
    g.add(mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.44, 32), mat(0xffffff, { roughness: 0.6 }), 0, 0.22, 0, { receive: true }));
    // A little bridge of stones from the path to the platform.
    const bridge = mesh(new THREE.BoxGeometry(1.2, 0.08, 1.8), mat(0xf6e3b4, { roughness: 0.9 }), (n.x - p.x) * 0.55, 0.06, (n.z - p.z) * 0.55, { cast: false, receive: true });
    bridge.rotation.y = Math.atan2(n.x - p.x, n.z - p.z);
    g.add(bridge);
    const host = a.modes.find((m) => m.creature);
    const def = host ? creatureById(host.creature) : null;
    let creature = null;
    if (def) {
      creature = buildCreature(def);
      creature.group.position.y = 0.44;
      creature.group.rotation.y = Math.atan2(n.x - p.x, n.z - p.z);
      g.add(creature.group);
    } else {
      // Activities without a single creature get a big musical object.
      const obj = new THREE.Group();
      obj.position.y = 0.44;
      obj.add(mesh(new THREE.SphereGeometry(0.38, 18, 14), mat(0x1f3b36, { roughness: 0.3 }), -0.1, 0.45, 0));
      obj.children[0].scale.set(1.2, 0.85, 0.85);
      obj.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), mat(0x1f3b36), 0.32, 1.1, 0));
      obj.add(mesh(new THREE.BoxGeometry(0.45, 0.14, 0.08), mat(0x1f3b36), 0.52, 1.72, 0));
      obj.add(mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 28), mat(color), 0, 0.9, 0));
      g.add(obj);
      creature = { group: obj, update: (t) => { obj.rotation.y = t * 0.6; } };
    }
    const sign = labelSprite([`${a.icon} ${a.title}`, def ? def.name : ZONES.find((z) => z.id === a.zone)?.name ?? ''], { color, width: 4.4 });
    sign.position.set(0, 3.15, 0);
    g.add(sign);
    const zzz = zzzSprite();
    zzz.position.set(0.8, (creature.group.userData.top ?? 1.3) + 0.9, 0);
    g.add(zzz);
    const ring = mesh(new THREE.TorusGeometry(1.6, 0.08, 8, 40), mat(0xffc24b, { emissive: 0xffc24b, emissiveIntensity: 0.6 }), 0, 0.46, 0, { cast: false });
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    g.add(ring);
    scene.add(g);
    out.set(n.id, { node: n, activity: a, def, group: g, creature, sign, zzz, ring, pos: p });
  }
  return out;
}

// Signposts at junctions: one board per exit, pointing along it.
function signposts(scene) {
  for (const n of NODES.filter((x) => x.kind === 'junction')) {
    for (const to of neighbours(n.id)) {
      if (nodeById(to).kind === 'station' && Math.hypot(nodeById(to).x - n.x, nodeById(to).z - n.z) < 8) continue; // its own sign is right there
      const u = unitDir(n.id, to);
      const nrm = { x: -u.z, z: u.x };
      const x = n.x + u.x * 3.4 + nrm.x * 2.1;
      const z = n.z + u.z * 3.4 + nrm.z * 2.1;
      scene.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 8), mat(0x92400e), x, 0.95, z));
      const s = labelSprite([`${arrowFor(u)} ${exitLabel(n.id, to)}`], { color: zoneColor(nodeById(to).zone), width: 3.1, big: 44 });
      s.position.set(x, 2.15, z);
      scene.add(s);
    }
  }
}
export function arrowFor(u) {
  const a = Math.atan2(u.x, -u.z); // screen angle: 0 = up
  const arrows = ['⬆', '↗', '➡', '↘', '⬇', '↙', '⬅', '↖'];
  return arrows[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

export function buildWorldScene(scene) {
  scene.background = new THREE.Color(0xbfe8f5);
  scene.fog = new THREE.Fog(0xbfe8f5, 60, 140);
  ground(scene);
  paths(scene);
  fences(scene);
  const lm = landmarks(scene);
  const st = stations(scene);
  const avoid = [...lm, ...[...st.values()].map((s) => ({ x: s.pos.x, z: s.pos.z, r: 3.2 }))];
  planting(scene, avoid);
  signposts(scene);
  return { stations: st };
}
