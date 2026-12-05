// My Garden, standing in the walkable world: the pieces the player places on
// the garden screen appear as small 3D models on a fenced plot beside the path
// to My Garden. Presentation only: the rules and the save stay in
// src/game/settlement.js. The garden screen is still where pieces are bought,
// placed, moved and removed; this plot shows the result.
//
// Each piece is modelled from a few simple shapes, then every piece on the plot
// is merged into one mesh per material, so a full garden adds a handful of
// draw calls, not hundreds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from './creature3d.js';
import { GRID, visiblePlacements } from '../game/settlement.js';

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 14),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  half: new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  torusHalf: new THREE.TorusGeometry(1, 0.16, 8, 20, Math.PI),
  oct: new THREE.OctahedronGeometry(1, 0),
};
const C = {
  wood: 0x8b5e34, leaf: 0x3f9b62, leaf2: 0x57b878, glow: 0xffd166, cream: 0xfff1e0, red: 0xff6f91, white: 0xffffff,
  lilac: 0xb9a8f2, lilacLight: 0xd9cdf7, violet: 0x8e7bff, cyan: 0x7ef0ff, tan: 0xd9a05b, skin: 0xfff3d6,
};
const glowMat = (c) => mat(c, { emissive: c, emissiveIntensity: 0.35 });

// One part: [geometry, material, x, y, z, sx, sy, sz, rotX?, rotY?, rotZ?]
const P = (g, m, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => ({ g, m, x, y, z, sx, sy, sz, rx, ry, rz });

// Pieces fit one cell (about 0.9 m) and stand on y = 0, facing +z.
export const ITEM_MODELS = {
  'note-tree': () => [
    P(G.cyl, mat(C.wood), 0, 0.35, 0, 0.08, 0.7, 0.08),
    P(G.sphere, mat(C.leaf, { roughness: 0.8 }), 0, 0.85, 0, 0.36),
    P(G.sphere, mat(C.leaf2, { roughness: 0.8 }), -0.12, 1.02, 0.05, 0.22),
    P(G.sphere, glowMat(C.glow), 0.18, 0.92, 0.25, 0.06), P(G.sphere, glowMat(C.glow), -0.2, 0.74, 0.22, 0.05),
  ],
  'mushroom-house': () => [
    P(G.cyl, mat(C.cream), 0, 0.25, 0, 0.26, 0.5, 0.26),
    P(G.box, mat(C.wood), 0, 0.14, 0.25, 0.14, 0.26, 0.04),
    P(G.half, mat(C.red), 0, 0.46, 0, 0.42, 0.36, 0.42),
    P(G.sphere, mat(C.white), 0.18, 0.7, 0.18, 0.06), P(G.sphere, mat(C.white), -0.2, 0.66, 0.08, 0.07), P(G.sphere, mat(C.white), 0.02, 0.8, -0.12, 0.05),
  ],
  'flower-patch': () => [
    P(G.cyl, mat(0x5fb878, { roughness: 0.9 }), 0, 0.04, 0, 0.38, 0.08, 0.38),
    ...[[-0.2, -0.1, 0xff7b9c], [0, 0.18, 0xffd166], [0.2, -0.05, 0xc98bff], [-0.05, -0.22, 0xffffff], [0.18, 0.2, 0x7ef0ff], [-0.22, 0.14, 0xff9f43]]
      .flatMap(([x, z, c]) => [P(G.cyl, mat(0x2f8a57), x, 0.16, z, 0.015, 0.2, 0.015), P(G.sphere, mat(c), x, 0.28, z, 0.07)]),
  ],
  'stone-arch': () => [
    P(G.box, mat(C.lilac), -0.3, 0.32, 0, 0.16, 0.64, 0.2), P(G.box, mat(C.lilac), 0.3, 0.32, 0, 0.16, 0.64, 0.2),
    P(G.torusHalf, mat(C.lilacLight), 0, 0.64, 0, 0.3, 0.3, 0.6),
    P(G.sphere, glowMat(C.glow), 0, 1.02, 0, 0.06),
  ],
  'harp-statue': () => [
    P(G.box, mat(C.lilacLight), 0, 0.08, 0, 0.5, 0.16, 0.3),
    P(G.cyl, mat(C.glow), -0.16, 0.56, 0, 0.04, 0.8, 0.04),
    P(G.cyl, mat(C.glow), 0.04, 0.96, 0, 0.035, 0.42, 0.035, 0, 0, -1.2),
    P(G.cyl, mat(C.glow), 0.18, 0.5, 0, 0.035, 0.6, 0.035, 0, 0, 0.35),
    ...[-0.08, 0, 0.08].map((x, i) => P(G.cyl, mat(0xfff6d8), x, 0.52, 0, 0.008, 0.56 - i * 0.08, 0.008)),
  ],
  crystal: () => [
    P(G.oct, mat(C.violet, { roughness: 0.2, emissive: C.violet, emissiveIntensity: 0.25 }), 0, 0.5, 0, 0.2, 0.48, 0.2),
    P(G.oct, mat(C.cyan, { roughness: 0.2, emissive: 0x22d3ee, emissiveIntensity: 0.3 }), 0.2, 0.28, 0.05, 0.1, 0.26, 0.1),
  ],
  'rainbow-flag': () => [
    P(G.cyl, mat(C.wood), 0, 0.55, 0, 0.025, 1.1, 0.025),
    ...[0xff7b9c, 0xff9f43, 0xffd166, 0x6ee7a0, 0x7ec8ff, 0xc98bff].map((c, i) => P(G.box, mat(c), 0.22, 1.02 - i * 0.06, 0, 0.42, 0.06, 0.02)),
  ],
  'drum-circle': () => [[-0.22, 0], [0.22, 0], [0, -0.2], [0, 0.2]].flatMap(([x, z], i) => [
    P(G.cyl, mat(i % 2 ? C.tan : C.lilac), x, 0.13, z, 0.13, 0.26, 0.13),
    P(G.cyl, mat(C.skin), x, 0.27, z, 0.13, 0.02, 0.13),
  ]),
  'chord-chime': () => [
    P(G.box, mat(C.wood), 0, 0.92, 0, 0.7, 0.05, 0.05),
    P(G.box, mat(C.wood), -0.33, 0.46, 0, 0.05, 0.92, 0.05), P(G.box, mat(C.wood), 0.33, 0.46, 0, 0.05, 0.92, 0.05),
    ...[[-0.16, 0.3, 0xff8fb3], [0, 0.4, 0xffd166], [0.16, 0.24, 0x7ef0ff]].flatMap(([x, l, c]) => [
      P(G.cyl, mat(0xd8ccff), x, 0.9 - l / 2, 0, 0.006, l, 0.006),
      P(G.cone, mat(c), x, 0.84 - l, 0, 0.07, 0.14, 0.07),
    ]),
  ],
  'seventh-tower': () => [
    ...[0xff8fb3, 0xffd166, 0x6ee7a0, 0x8e7bff].map((c, i) => P(G.box, mat(c), 0, 0.14 + i * 0.27, 0, 0.5 - i * 0.07, 0.26, 0.5 - i * 0.07)),
    P(G.oct, glowMat(0xffffff), 0, 1.3, 0, 0.09),
  ],
  'cadence-bridge': () => [
    P(G.torusHalf, mat(0xb9855a), 0, 0.02, 0, 0.42, 0.42, 1.4, 0, Math.PI / 2, 0),
    P(G.box, mat(0xd9a05b), 0, 0.3, 0, 0.12, 0.04, 0.84),
  ],
  'fifths-lantern': () => [
    P(G.cyl, mat(0x3b2f5c), 0, 0.4, 0, 0.03, 0.8, 0.03),
    P(G.cyl, glowMat(0xff9f43), 0, 0.9, 0, 0.14, 0.26, 0.14),
    P(G.cone, mat(0x3b2f5c), 0, 1.1, 0, 0.17, 0.14, 0.17),
  ],
};

// Board cell → world position on the plot. Columns run west → east, rows
// north → south (the garden screen's top row is the far side of the plot).
export function cellToWorld(plot, [c, r]) {
  const cell = plot.size / GRID;
  return { x: plot.x - plot.size / 2 + (c + 0.5) * cell, z: plot.z - plot.size / 2 + (r + 0.5) * cell };
}

// A stable description of what stands on the plot (rebuild only on change).
export const gardenKey = (placed) => visiblePlacements(placed ?? []).map((p) => `${p.itemId}@${p.cell[0]},${p.cell[1]}`).join('|');

export function buildGardenPlot(scene, plot) {
  const root = new THREE.Group();
  scene.add(root);
  const half = plot.size / 2 + 0.25;
  // The plot: soil, a low picket fence with a gap on the path side, a gate post pair.
  const fixed = new THREE.Group();
  root.add(fixed);
  const soil = new THREE.Mesh(new THREE.BoxGeometry(plot.size + 0.5, 0.06, plot.size + 0.5), mat(0x9bd78f, { roughness: 0.95 }));
  soil.position.set(plot.x, 0.03, plot.z);
  soil.receiveShadow = true;
  fixed.add(soil);
  const pickets = [];
  for (const side of ['n', 's', 'e', 'w']) {
    for (let k = -half; k <= half + 1e-6; k += 0.5) {
      // Leave a gate on the west side, facing the path.
      if (side === 'w' && Math.abs(k) < 0.8) continue;
      const x = side === 'e' ? half : side === 'w' ? -half : k;
      const z = side === 's' ? half : side === 'n' ? -half : k;
      pickets.push({ x: plot.x + x, z: plot.z + z });
    }
  }
  const picket = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), mat(0xfff4dc, { roughness: 0.6 }), pickets.length);
  const m4 = new THREE.Matrix4();
  pickets.forEach((p, i) => picket.setMatrixAt(i, m4.makeTranslation(p.x, 0.22, p.z)));
  picket.castShadow = true;
  fixed.add(picket);

  let pieces = null; // the merged meshes for the current placements
  let key = null;

  function sync(placed) {
    const k = gardenKey(placed);
    if (k === key) return false;
    key = k;
    if (pieces) {
      root.remove(pieces);
      pieces.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
    pieces = new THREE.Group();
    const byMat = new Map();
    for (const p of visiblePlacements(placed ?? [])) {
      const model = ITEM_MODELS[p.itemId];
      if (!model) continue;
      const at = cellToWorld(plot, p.cell);
      const spin = ((p.cell[0] * 7 + p.cell[1] * 3) % 4) * 0.25 - 0.375; // a little variety, mostly facing the path
      const base = new THREE.Matrix4().compose(new THREE.Vector3(at.x, 0.06, at.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin), new THREE.Vector3(1, 1, 1));
      for (const part of model()) {
        const local = new THREE.Matrix4().compose(
          new THREE.Vector3(part.x, part.y, part.z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(part.rx, part.ry, part.rz)),
          new THREE.Vector3(part.sx, part.sy, part.sz),
        );
        const geo = part.g.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(base, local));
        for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
        const list = byMat.get(part.m) ?? [];
        list.push(geo.index ? geo.toNonIndexed() : geo);
        byMat.set(part.m, list);
      }
    }
    for (const [material, geos] of byMat) {
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, material);
      m.castShadow = true;
      m.matrixAutoUpdate = false;
      pieces.add(m);
    }
    root.add(pieces);
    return true;
  }

  return {
    group: root,
    sync,
    get count() { return key ? key.split('|').filter(Boolean).length : 0; },
    get meshes() { return pieces ? pieces.children.length : 0; },
  };
}
