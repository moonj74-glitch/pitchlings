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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ISLAND_R = 52;
// The Bandstand (north-west of the plaza, facing it) and the garden plot
// (east of the path to My Garden). Positions in metres.
export const BANDSTAND = { x: -5.6, z: -5.6, facing: Math.PI / 4, deck: 0.57 };
export const GARDEN_PLOT = { x: 5.3, z: 5.4, size: 6.3 };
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

// ---------------- fewer draw calls ----------------
// Things that never move (ground patches, paths, landmarks, platforms) are
// merged into one mesh per material: the picture is identical, but a phone's
// graphics chip gets a few large jobs instead of hundreds of small ones.
export function mergeStatic(scene, meshes) {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  for (const m of meshes) {
    if (!m.isMesh || m.isInstancedMesh || !m.visible) continue;
    const key = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}`;
    if (!groups.has(key)) groups.set(key, { material: m.material, cast: m.castShadow, receive: m.receiveShadow, list: [] });
    groups.get(key).list.push(m);
  }
  let removed = 0;
  for (const g of groups.values()) {
    if (g.list.length < 2) continue;
    const geos = g.list.map((m) => {
      const geo = m.geometry.index ? m.geometry.clone() : m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
      return geo.index ? geo : geo;
    });
    const indexed = geos.every((x) => x.index);
    const merged = mergeGeometries(indexed ? geos : geos.map((x) => (x.index ? x.toNonIndexed() : x)));
    geos.forEach((x) => x.dispose());
    if (!merged) continue;
    const out = new THREE.Mesh(merged, g.material);
    out.castShadow = g.cast; out.receiveShadow = g.receive;
    out.matrixAutoUpdate = false;
    scene.add(out);
    for (const m of g.list) { m.parent?.remove(m); removed++; }
  }
  return removed;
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
  for (const r of REGIONS) {
    scene.add(mesh(new THREE.CircleGeometry(r.r, 40).rotateX(-Math.PI / 2), mat(r.ground, { roughness: 0.95 }), r.x, 0.01, r.z, { cast: false, receive: true }));
  }
}

// Each grouping has its own ground colour and its own kind of scenery, so a
// player can tell where they are without reading a sign.
export const REGIONS = [
  { zone: 'pitch-grove', x: -27, z: -14, r: 15, ground: 0x7fd08d },
  { zone: 'rhythm-valley', x: 27, z: -14, r: 15, ground: 0xf3d9a4 },
  { zone: 'harmony-highlands', x: 0, z: -24, r: 12, ground: 0xcdc4ee },
  { zone: 'scale-caverns', x: -21, z: 11, r: 9, ground: 0xa9cddb },
  { zone: 'composition-kingdom', x: 21, z: 11, r: 9, ground: 0xf4cfd9 },
  { zone: 'settlement', x: 0, z: 7, r: 8, ground: 0xdde9a8 },
];

function scatter(rng, region, count, avoid, { minPath = 3.1, tries = 60 } = {}) {
  const out = [];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < tries; k++) {
      const a = rng.next() * Math.PI * 2;
      const d = Math.sqrt(rng.next()) * region.r;
      const x = region.x + Math.cos(a) * d;
      const z = region.z + Math.sin(a) * d;
      if (Math.hypot(x, z) > ISLAND_R - 2.5) continue;
      if (distanceToPaths(x, z) < minPath) continue;
      if (avoid.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 1.6)) continue;
      out.push({ x, z, s: 0.8 + rng.next() * 0.5, rot: rng.next() * Math.PI * 2 });
      break;
    }
  }
  return out;
}

function instanced(scene, geometry, material, items, place, { cast = true, color = null } = {}) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geometry, material, items.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  items.forEach((it, i) => {
    const t = place(it, i);
    q.setFromAxisAngle(up, t.rot ?? 0);
    im.setMatrixAt(i, m4.compose(v.set(t.x, t.y, t.z), q, sc.set(t.sx, t.sy ?? t.sx, t.sz ?? t.sx)));
    if (color) im.setColorAt(i, new THREE.Color(color(it, i)));
  });
  im.castShadow = cast;
  im.receiveShadow = true;
  scene.add(im);
  return im;
}

function regionScenery(scene, avoid) {
  const rng = makeRng(23);
  const by = Object.fromEntries(REGIONS.map((r) => [r.zone, r]));
  const taken = [...avoid];
  const claim = (items, r = 1.4) => { for (const it of items) taken.push({ x: it.x, z: it.z, r }); return items; };
  const half = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const ball = new THREE.SphereGeometry(1, 14, 10);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  const cone = new THREE.ConeGeometry(1, 1, 6);

  // Gentle hills everywhere off the paths: the island is not a flat board.
  const hills = [];
  for (const r of REGIONS) hills.push(...scatter(rng, { ...r, r: r.r + 4 }, 3, taken, { minPath: 8 }).map((h) => ({ ...h, ground: r.ground })));
  claim(hills, 4);
  instanced(scene, half, mat(0xffffff, { roughness: 0.95 }), hills, (h) => ({ x: h.x, y: -0.05, z: h.z, sx: 2.7 * h.s, sy: 0.85 * h.s, sz: 2.4 * h.s }),
    { cast: false, color: (h) => new THREE.Color(h.ground).lerp(new THREE.Color(0x5cae6b), 0.25).getHex() });

  // Pitch Grove: red-capped mushrooms.
  const mush = claim(scatter(rng, by['pitch-grove'], 12, taken));
  instanced(scene, cyl, mat(0xfff4dc), mush, (m) => ({ x: m.x, y: 0.3 * m.s, z: m.z, sx: 0.18 * m.s, sy: 0.6 * m.s, sz: 0.18 * m.s }));
  instanced(scene, half, mat(0xffffff, { roughness: 0.5 }), mush, (m) => ({ x: m.x, y: 0.55 * m.s, z: m.z, sx: 0.5 * m.s, sy: 0.4 * m.s, sz: 0.5 * m.s }),
    { color: (m, i) => [0xef4444, 0xf472b6, 0xfb923c][i % 3] });

  // Rhythm Valley: drums of different sizes and warm boulders.
  const drums = claim(scatter(rng, by['rhythm-valley'], 9, taken));
  instanced(scene, cyl, mat(0xffffff), drums, (d) => ({ x: d.x, y: 0.4 * d.s, z: d.z, sx: 0.6 * d.s, sy: 0.8 * d.s, sz: 0.6 * d.s }),
    { color: (d, i) => [0xff8a5c, 0x36c9a9, 0xffc24b][i % 3] });
  instanced(scene, cyl, mat(0xfff4e0), drums, (d) => ({ x: d.x, y: 0.82 * d.s, z: d.z, sx: 0.64 * d.s, sy: 0.06, sz: 0.64 * d.s }), { cast: false });
  const boulders = claim(scatter(rng, by['rhythm-valley'], 7, taken));
  instanced(scene, ball, mat(0xe0a877, { roughness: 0.9 }), boulders, (b) => ({ x: b.x, y: 0.25 * b.s, z: b.z, sx: 0.7 * b.s, sy: 0.45 * b.s, sz: 0.6 * b.s, rot: b.rot }));

  // Harmony Highlands: white columns and lavender.
  const cols = claim(scatter(rng, by['harmony-highlands'], 7, taken));
  instanced(scene, cyl, mat(0xf5f3ff), cols, (c) => ({ x: c.x, y: 0.9 * c.s, z: c.z, sx: 0.28, sy: 1.8 * c.s, sz: 0.28 }));
  instanced(scene, cyl, mat(0xede9fe), cols, (c) => ({ x: c.x, y: 1.8 * c.s + 0.08, z: c.z, sx: 0.42, sy: 0.16, sz: 0.42 }), { cast: false });
  const lav = claim(scatter(rng, by['harmony-highlands'], 12, taken), 1);
  instanced(scene, ball, mat(0xa78bfa, { roughness: 0.85 }), lav, (l) => ({ x: l.x, y: 0.3 * l.s, z: l.z, sx: 0.5 * l.s, sy: 0.4 * l.s, sz: 0.5 * l.s }));

  // Scale Caverns: glowing crystals and grey rocks.
  const cry = claim(scatter(rng, by['scale-caverns'], 14, taken, { minPath: 2.9 }), 1);
  instanced(scene, cone, mat(0xffffff, { roughness: 0.15, emissive: 0x22d3ee, emissiveIntensity: 0.3 }), cry,
    (c) => ({ x: c.x, y: 0.7 * c.s, z: c.z, sx: 0.32 * c.s, sy: 1.4 * c.s, sz: 0.32 * c.s, rot: c.rot }), { color: (c, i) => [0x67e8f9, 0xc4b5fd, 0xa5f3fc][i % 3] });
  const rocks = claim(scatter(rng, by['scale-caverns'], 8, taken));
  instanced(scene, new THREE.DodecahedronGeometry(1, 0), mat(0x7b8aa6, { roughness: 0.95 }), rocks, (b) => ({ x: b.x, y: 0.3 * b.s, z: b.z, sx: 0.65 * b.s, sy: 0.5 * b.s, sz: 0.6 * b.s, rot: b.rot }));

  // Composition Kingdom: pennants and rose bushes.
  const flags = claim(scatter(rng, by['composition-kingdom'], 8, taken));
  instanced(scene, cyl, mat(0xfff4dc), flags, (f) => ({ x: f.x, y: 1.1, z: f.z, sx: 0.06, sy: 2.2, sz: 0.06 }));
  instanced(scene, cone, mat(0xffffff, { side: THREE.DoubleSide }), flags, (f) => ({ x: f.x + 0.32, y: 1.95, z: f.z, sx: 0.34, sy: 0.5, sz: 0.04, rot: 0 }),
    { color: (f, i) => [0xe8738f, 0xfacc15, 0x8b72e8][i % 3] });
  const roses = claim(scatter(rng, by['composition-kingdom'], 10, taken), 1);
  instanced(scene, ball, mat(0xf472b6, { roughness: 0.85 }), roses, (l) => ({ x: l.x, y: 0.3 * l.s, z: l.z, sx: 0.55 * l.s, sy: 0.42 * l.s, sz: 0.55 * l.s }));

  // Home Settlement: sunflowers.
  const sun = claim(scatter(rng, by.settlement, 9, taken, { minPath: 2.6 }), 0.9);
  instanced(scene, cyl, mat(0x3f9b62), sun, (f) => ({ x: f.x, y: 0.45 * f.s, z: f.z, sx: 0.05, sy: 0.9 * f.s, sz: 0.05 }), { cast: false });
  instanced(scene, ball, mat(0xfacc15), sun, (f) => ({ x: f.x, y: 0.95 * f.s, z: f.z, sx: 0.26, sy: 0.26, sz: 0.1, rot: f.rot }));
  return taken;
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
  const canopy = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), mat(0x4fbf73, { roughness: 0.8 }), trees.length * 2);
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
  const bush = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), mat(0x5cc98a, { roughness: 0.85 }), bushes.length);
  bushes.forEach((b, i) => bush.setMatrixAt(i, m4.compose(new THREE.Vector3(b.x, 0.35 * b.s, b.z), q, sc.set(b.s, b.s * 0.75, b.s))));
  bush.castShadow = true;
  scene.add(bush);
  const flower = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0xffffff, { roughness: 0.6 }), flowers.length);
  const fc = [0xf9a8d4, 0xfde047, 0xffffff, 0xc4b5fd, 0xfb923c];
  flowers.forEach((f, i) => { flower.setMatrixAt(i, m4.makeTranslation(f.x, 0.18, f.z)); flower.setColorAt(i, new THREE.Color(fc[Math.floor(f.c * fc.length)])); });
  scene.add(flower);
}

// ---------------- landmarks ----------------
// Tall landmarks stand north of their paths, as a backdrop: the camera looks
// north, so anything tall to the south of a path would hang in front of the walker.
function landmarks(scene) {
  const out = [];
  const add = (g, x, z, r) => { g.position.set(x, 0, z); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g); out.push({ x, z, r }); };
  // Pitch Grove: a great note tree.
  { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.6, 0.9, 4, 12), mat(0x92400e), 0, 2, 0));
    for (const [x, y, z, s] of [[0, 5, 0, 2.6], [-1.8, 4.3, 0.4, 1.8], [1.8, 4.4, -0.3, 1.9], [0.3, 6.3, 0.2, 1.7]]) g.add(mesh(new THREE.SphereGeometry(s, 20, 16), mat(0x34b26b, { roughness: 0.8 }), x, y, z));
    for (const [x, y] of [[-1, 4.5], [1.2, 5.6], [0.2, 3.9]]) { g.add(mesh(new THREE.SphereGeometry(0.28, 12, 10), mat(0x1f3b36), x, y, 2.3)); g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), mat(0x1f3b36), x + 0.25, y + 0.4, 2.3)); }
    add(g, -33, -18, 5); }
  // Rhythm Valley: a drum hut.
  { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 3, 24), mat(0xff8a5c), 0, 1.5, 0)); g.add(mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.3, 24), mat(0xfff4e0), 0, 3.1, 0));
    { const band = mesh(new THREE.TorusGeometry(2.62, 0.08, 6, 30), mat(0xfde68a), 0, 0.6, 0); band.rotation.x = Math.PI / 2; g.add(band); }
    for (const s of [-1, 1]) { const st = mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), mat(0x713f12), s * 1.2, 4.2, 0); st.rotation.z = s * 0.6; g.add(st); g.add(mesh(new THREE.SphereGeometry(0.25, 10, 8), mat(0xfde68a), s * 1.95, 5.2, 0)); }
    add(g, 33, -18, 5); }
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
    add(g, -31, 6, 5); }
  // Composition Kingdom: a castle.
  { const g = new THREE.Group(); const wall = mat(0xfde2ea); const roofM = mat(0xe8738f);
    g.add(mesh(new THREE.BoxGeometry(4.4, 3, 3), wall, 0, 1.5, 0));
    for (const s of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 4.4, 16), wall, s * 2.6, 2.2, 0)); g.add(mesh(new THREE.ConeGeometry(1.1, 1.6, 16), roofM, s * 2.6, 5.2, 0)); }
    g.add(mesh(new THREE.ConeGeometry(1.4, 1.8, 4), roofM, 0, 3.9, 0));
    g.add(mesh(new THREE.BoxGeometry(1.2, 1.8, 0.2), mat(0x9f1239), 0, 0.9, 1.55));
    add(g, 31, 6, 5); }
  // Home Settlement: a cottage by the garden.
  { const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(3.4, 2.4, 2.8), mat(0xfff7e6), 0, 1.2, 0));
    const roof = mesh(new THREE.ConeGeometry(2.8, 1.8, 4), mat(0xf97316), 0, 3.3, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
    g.add(mesh(new THREE.BoxGeometry(0.8, 1.4, 0.1), mat(0xb45309), 0, 0.7, 1.42));
    add(g, 6, 12, 4); }
  // A small fountain beside the plaza.
  { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.6, 24), mat(0xe2e8f0), 0, 0.3, 0)); g.add(mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.1, 24), mat(0x7dd3fc, { roughness: 0.15 }), 0, 0.58, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.4, 10), mat(0xe2e8f0), 0, 1.1, 0)); g.add(mesh(new THREE.SphereGeometry(0.35, 12, 10), mat(0x7dd3fc), 0, 1.9, 0));
    add(g, 5, -5, 3); }
  // The Bandstand on the other side of the plaza: creatures play your songs here.
  { const g = new THREE.Group(); const trim = mat(0xfff4dc, { roughness: 0.6 }); const roofM = mat(0xe8738f);
    g.add(mesh(new THREE.CylinderGeometry(2.5, 2.7, 0.5, 8), mat(0xf6e3b4, { roughness: 0.9 }), 0, 0.25, 0, { receive: true }));
    g.add(mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 8), mat(0xc0844a, { roughness: 0.8 }), 0, 0.53, 0, { receive: true }));
    // Posts only at the back and sides, so the camera (south) sees the band.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      if (Math.cos(a) > 0.35) continue;
      g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 8), trim, Math.sin(a) * 2.2, 2, Math.cos(a) * 2.2));
    }
    g.add(mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.22, 8), trim, 0, 3.5, 0));
    g.add(mesh(new THREE.ConeGeometry(2.9, 1.5, 8), roofM, 0, 4.35, 0));
    g.add(mesh(new THREE.SphereGeometry(0.22, 12, 10), mat(0xffc24b), 0, 5.2, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), trim, 0, 5.6, 0));
    { const flag = mesh(new THREE.BoxGeometry(0.5, 0.3, 0.03), mat(0x1fa38a), 0.26, 5.85, 0); g.add(flag); }
    // Two steps up from the plaza side.
    for (const [k, y] of [[0, 0.12], [1, 0.3]]) {
      const st = mesh(new THREE.BoxGeometry(1.4, 0.18 + k * 0.18, 0.5), mat(0xf6e3b4, { roughness: 0.9 }), 0, y / 2 + 0.02, 2.75 - k * 0.32, { receive: true });
      g.add(st);
    }
    g.rotation.y = BANDSTAND.facing;
    add(g, BANDSTAND.x, BANDSTAND.z, 3.6); }
  // The garden plot, fenced, where your garden pieces stand (see garden3d.js).
  out.push({ x: GARDEN_PLOT.x, z: GARDEN_PLOT.z, r: GARDEN_PLOT.size * 0.75 });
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
    const sign = labelSprite([`${a.icon} ${a.title}`, def ? def.name : ZONES.find((z) => z.id === a.zone)?.name ?? ''], { color, width: 3.4 });
    sign.position.set(0, 2.95, 0);
    g.add(sign);
    const zzz = zzzSprite();
    zzz.position.set(0.8, (creature.group.userData.top ?? 1.3) + 0.9, 0);
    g.add(zzz);
    const ring = mesh(new THREE.TorusGeometry(1.6, 0.08, 8, 40), mat(0xffc24b, { emissive: 0xffc24b, emissiveIntensity: 0.6 }), 0, 0.46, 0, { cast: false });
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    g.add(ring);
    scene.add(g);
    out.set(n.id, { node: n, activity: a, def, group: g, creature, sign, zzz, ring, pos: p, homeYaw: Math.atan2(n.x - p.x, n.z - p.z) });
  }
  return out;
}

// Signposts at junctions: one board per exit, pointing along it.
function signposts(scene) {
  const out = [];
  for (const n of NODES.filter((x) => x.kind === 'junction')) {
    for (const to of neighbours(n.id)) {
      if (nodeById(to).kind === 'station' && Math.hypot(nodeById(to).x - n.x, nodeById(to).z - n.z) < 8) continue; // its own sign is right there
      const u = unitDir(n.id, to);
      // Stand on the far side of the path (away from the camera) so a board
      // never hangs in front of the walker.
      const side = -u.x > 0 ? 1 : -u.x < 0 ? -1 : 1; // normal (−u.z, u.x): pick the one with z ≤ 0
      const nrm = { x: -u.z * side, z: u.x * side };
      const x = n.x + u.x * 3.6 + nrm.x * 2.2;
      const z = n.z + u.z * 3.6 + nrm.z * 2.2;
      const post = mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 8), mat(0x92400e), x, 0.8, z);
      post.visible = false;
      scene.add(post);
      const s = labelSprite([`${arrowFor(u)} ${exitLabel(n.id, to)}`], { color: zoneColor(nodeById(to).zone), width: 2.5, big: 44 });
      s.position.set(x, 1.85, z);
      s.material.opacity = 0;
      s.visible = false;
      scene.add(s);
      out.push({ sprite: s, post, x, z, junction: n.id, jx: n.x, jz: n.z, o: 0 });
    }
  }
  return out;
}
// Which of eight screen directions a path heads in (0 = up, clockwise).
export function octantFor(u) {
  const a = Math.atan2(u.x, -u.z); // screen angle: 0 = up
  return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
}
export const OCTANT_NAMES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
export function arrowFor(u) {
  return ['⬆', '↗', '➡', '↘', '⬇', '↙', '⬅', '↖'][octantFor(u)];
}

export function buildWorldScene(scene) {
  scene.background = new THREE.Color(0xbfe8f5);
  scene.fog = new THREE.Fog(0xbfe8f5, 60, 140);
  ground(scene);
  paths(scene);
  fences(scene);
  const lm = landmarks(scene);
  const fixed = [];
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) fixed.push(o); });
  const st = stations(scene);
  // Station platforms never move either (the creatures on them do).
  for (const s of st.values()) for (const m of s.group.children.slice(0, 3)) { scene.attach(m); fixed.push(m); }
  mergeStatic(scene, fixed);
  const avoid = [...lm, ...[...st.values()].map((s) => ({ x: s.pos.x, z: s.pos.z, r: 3.2 }))];
  const taken = regionScenery(scene, avoid);
  planting(scene, taken);
  return { stations: st, signposts: signposts(scene) };
}
