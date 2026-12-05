// Modeled 3D creatures for the walkable world. Built from each creature's
// `look` (shape, features, prop) in creatures.js: rounded shaded bodies, big
// glossy eyes, cheeks, and the features that express its musical concept.
// Facing +z, standing on y = 0, about 1.3 m tall.
import * as THREE from 'three';

const geo = {
  sphere: new THREE.SphereGeometry(1, 22, 16),
  lowSphere: new THREE.SphereGeometry(1, 14, 10),
  cone: new THREE.ConeGeometry(1, 1, 18),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  half: new THREE.SphereGeometry(1, 22, 11, 0, Math.PI * 2, 0, Math.PI / 2),
};
// Free a creature that is thrown away (its shared shapes and materials stay).
const shared = new Set(Object.values(geo));
export const disposeCreature = (group) => group.traverse((o) => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose(); });
const mats = new Map();
export function mat(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, ...opts }));
  return mats.get(key);
}
const lighten = (c, a) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), a).getHex();
const darken = (c, a) => new THREE.Color(c).lerp(new THREE.Color(0x1f2a37), a).getHex();

function blob(m, x, y, z, sx, sy = sx, sz = sx, g = geo.sphere) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = Math.max(sx, sy, sz) >= 0.18; // eyes, cheeks and trim do not need shadows
  return mesh;
}

// ---------------- face ----------------
function face(parent, { x = 0, y, z, s = 1 }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const white = mat(0xffffff, { roughness: 0.25 });
  const black = mat(0x1f3b36, { roughness: 0.2 });
  const eyes = [];
  for (const side of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(side * 0.16 * s, 0.03 * s, 0);
    e.add(blob(white, 0, 0, 0, 0.115 * s, 0.13 * s, 0.07 * s));
    e.add(blob(black, 0.01 * s, -0.01 * s, 0.05 * s, 0.072 * s, 0.085 * s, 0.04 * s));
    e.add(blob(white, 0.035 * s, 0.04 * s, 0.085 * s, 0.024 * s, 0.024 * s, 0.012 * s, geo.lowSphere));
    g.add(e);
    eyes.push(e);
    g.add(blob(mat(0xff8fa3, { roughness: 0.8, transparent: true, opacity: 0.75 }), side * 0.27 * s, -0.12 * s, -0.01 * s, 0.07 * s, 0.045 * s, 0.03 * s, geo.lowSphere));
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.05 * s, 0.013 * s, 6, 14, Math.PI), black);
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.12 * s, 0.02 * s);
  g.add(mouth);
  parent.add(g);
  return { group: g, eyes, mouth };
}

// ---------------- bodies ----------------
function body(look, c, root) {
  const m = mat(c.body);
  const belly = mat(c.belly, { roughness: 0.6 });
  switch (look.shape) {
    case 'tall': {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 10, 22), m);
      b.position.y = 0.7; b.castShadow = true; root.add(b);
      root.add(blob(belly, 0, 0.5, 0.25, 0.3, 0.32, 0.2));
      return { face: { y: 0.95, z: 0.38 }, top: 1.4, w: 0.45 };
    }
    case 'wide': {
      root.add(blob(m, 0, 0.42, 0, 0.7, 0.42, 0.55));
      root.add(blob(belly, 0, 0.33, 0.2, 0.45, 0.25, 0.38));
      return { face: { y: 0.55, z: 0.5, s: 0.8 }, top: 0.85, w: 0.7 };
    }
    case 'pear': {
      root.add(blob(m, 0, 0.45, 0, 0.55, 0.45, 0.5));
      root.add(blob(m, 0, 0.98, 0.02, 0.36, 0.36, 0.34));
      root.add(blob(belly, 0, 0.42, 0.25, 0.36, 0.3, 0.3));
      return { face: { y: 1.0, z: 0.32, s: 0.85 }, top: 1.34, w: 0.55 };
    }
    case 'dome': {
      root.add(blob(m, 0, 0.05, 0, 0.7, 0.62, 0.7, geo.half));
      root.add(blob(mat(darken(c.body, 0.15)), 0, 0.05, 0, 0.72, 0.06, 0.72, geo.cyl));
      return { face: { y: 0.42, z: 0.6, s: 0.9 }, top: 0.7, w: 0.7 };
    }
    case 'cloud': {
      for (const [x, y, z, r] of [[0, 0.55, 0, 0.5], [-0.42, 0.42, 0, 0.36], [0.42, 0.42, 0, 0.36], [-0.2, 0.85, -0.05, 0.34], [0.22, 0.82, -0.05, 0.32], [0, 0.35, 0.15, 0.36]]) root.add(blob(m, x, y, z, r));
      return { face: { y: 0.6, z: 0.47 }, top: 1.15, w: 0.8 };
    }
    case 'ant': {
      root.add(blob(m, 0, 0.42, -0.5, 0.38, 0.32, 0.42));
      root.add(blob(m, 0, 0.42, -0.02, 0.2));
      root.add(blob(m, 0, 0.62, 0.38, 0.36));
      for (const s of [-1, 1]) for (const z of [-0.3, 0, 0.3]) {
        const leg = blob(mat(darken(c.body, 0.4)), s * 0.3, 0.2, z * 0.8, 0.035, 0.22, 0.035, geo.cyl);
        leg.rotation.z = s * 0.7; root.add(leg);
      }
      return { face: { y: 0.66, z: 0.68, s: 0.75 }, top: 1.0, w: 0.5 };
    }
    case 'stack': {
      root.add(blob(m, 0, 0.42, 0, 0.42));
      root.add(blob(mat(lighten(c.body, 0.15)), 0, 1.02, 0, 0.32));
      root.add(blob(mat(lighten(c.body, 0.3)), 0, 1.48, 0, 0.25));
      return { face: { y: 1.5, z: 0.21, s: 0.6 }, top: 1.75, w: 0.42 };
    }
    case 'star': {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.28 : 0.62;
        const a = Math.PI / 2 + (i * Math.PI) / 5;
        if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 4, curveSegments: 6 });
      g.translate(0, 0, -0.1);
      const star = new THREE.Mesh(g, m);
      star.position.y = 0.72; star.castShadow = true; root.add(star);
      return { face: { y: 0.72, z: 0.24, s: 0.7 }, top: 1.4, w: 0.6 };
    }
    case 'braid': {
      const tube = (phase, color) => {
        const pts = [];
        for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3(Math.sin(t * Math.PI * 3 + phase) * 0.28, 0.1 + t * 1.15, Math.cos(t * Math.PI * 3 + phase) * 0.12)); }
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.13, 10), mat(color));
        mesh.castShadow = true; root.add(mesh);
        const end = pts[pts.length - 1];
        root.add(blob(mat(color), end.x, end.y + 0.12, end.z, 0.22));
        return end;
      };
      const a = tube(0, c.body); const b = tube(Math.PI, c.accent);
      face(root, { x: a.x, y: a.y + 0.14, z: a.z + 0.18, s: 0.55 });
      face(root, { x: b.x, y: b.y + 0.14, z: b.z + 0.18, s: 0.55 });
      return { face: null, top: 1.5, w: 0.5 };
    }
    case 'round':
    default: {
      root.add(blob(m, 0, 0.58, 0, 0.56, 0.54, 0.54));
      root.add(blob(belly, 0, 0.45, 0.28, 0.36, 0.3, 0.28));
      return { face: { y: 0.7, z: 0.46 }, top: 1.12, w: 0.56 };
    }
  }
}

// ---------------- concept features ----------------
function features(look, c, root, info) {
  const acc = mat(c.accent);
  const bodyM = mat(c.body);
  const wingM = mat(lighten(c.wings, 0.15));
  const parts = {};
  const top = info.top;
  for (const f of look.features ?? []) {
    switch (f) {
      case 'wings': {
        for (const s of [-1, 1]) {
          const w = new THREE.Group();
          w.position.set(s * (info.w + 0.02), top * 0.62, -0.1);
          const m = blob(wingM, s * 0.25, 0.05, 0, 0.32, 0.2, 0.06);
          m.rotation.z = s * 0.4;
          w.add(m);
          root.add(w);
          (parts.wings ??= []).push(w);
        }
        break;
      }
      case 'horns': for (const s of [-1, 1]) { const h = blob(acc, s * 0.2, top - 0.02, 0, 0.08, 0.26, 0.08, geo.cone); h.rotation.z = -s * 0.35; root.add(h); } break;
      case 'tail': { const t = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.08, 10, 20, Math.PI * 1.2), bodyM); t.position.set(0.35, 0.35, -0.42); t.rotation.y = Math.PI / 2; root.add(t); parts.tail = t; break; }
      case 'puffEars': for (const s of [-1, 1]) { root.add(blob(bodyM, s * 0.32, top - 0.08, 0, 0.17)); root.add(blob(mat(c.belly), s * 0.32, top - 0.08, 0.1, 0.09, 0.09, 0.06)); } break;
      case 'springs': for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 12), mat(darken(c.body, 0.3))); r.rotation.x = Math.PI / 2; r.position.set(s * 0.2, 0.05 + i * 0.05, 0.05); root.add(r); } break;
      case 'neck': {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.35, 0.5, 0.1), new THREE.Vector3(-0.45, 0.95, 0.2), new THREE.Vector3(-0.25, 1.25, 0.3), new THREE.Vector3(-0.05, 1.28, 0.38)]);
        const n = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.1, 10), bodyM); n.castShadow = true; root.add(n);
        root.add(blob(bodyM, 0.02, 1.3, 0.42, 0.2));
        const beak = blob(acc, 0.04, 1.27, 0.65, 0.07, 0.16, 0.07, geo.cone); beak.rotation.x = Math.PI / 2; root.add(beak);
        info.face = { x: 0.02, y: 1.33, z: 0.56, s: 0.5 };
        break;
      }
      case 'beak': if (!(look.features ?? []).includes('neck')) { const b = blob(acc, 0, info.face.y - 0.12, info.face.z + 0.08, 0.07, 0.16, 0.07, geo.cone); b.rotation.x = Math.PI / 2; root.add(b); } break;
      case 'shell':
      case 'sunShell': {
        const shellM = mat(f === 'sunShell' ? c.body : c.accent, { roughness: 0.4 });
        root.add(blob(shellM, 0, 0.12, -0.05, 0.6, 0.55, 0.62, geo.half));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 32), mat(f === 'sunShell' ? c.accent : lighten(c.accent, 0.5)));
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.42; root.add(ring);
        if (f === 'sunShell') root.add(blob(mat(c.accent, { emissive: c.accent, emissiveIntensity: 0.25 }), 0, 0.62, 0, 0.18));
        root.add(blob(mat(c.body), 0, 0.32, 0.6, 0.24)); // head
        info.face = { y: 0.36, z: 0.8, s: 0.62 };
        break;
      }
      case 'mane': {
        const g = new THREE.Group();
        g.position.set(0, info.face.y - 0.05, -0.05);
        for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const sp = blob(acc, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0, 0.13, 0.26, 0.13, geo.cone); sp.rotation.z = a - Math.PI / 2; g.add(sp); }
        g.add(blob(mat(lighten(c.accent, 0.2)), 0, 0, -0.08, 0.6, 0.6, 0.18));
        root.add(g); parts.mane = g;
        break;
      }
      case 'roundEars': for (const s of [-1, 1]) { root.add(blob(bodyM, s * 0.58, 0.72, 0, 0.17)); root.add(blob(mat(c.belly), s * 0.6, 0.72, 0.08, 0.09, 0.09, 0.05)); } break;
      case 'curlTail': { const t = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 20, Math.PI * 1.6), bodyM); t.position.set(0.45, 0.4, -0.35); root.add(t); parts.tail = t; break; }
      case 'twin': { const g = new THREE.Group(); g.position.set(-0.75, 0, 0.1); g.scale.setScalar(0.5); g.add(blob(bodyM, 0, 0.58, 0, 0.56, 0.54, 0.54)); face(g, { y: 0.7, z: 0.46 }); root.add(g); parts.twin = g; break; }
      case 'crown': { const cr = new THREE.Group(); cr.position.y = top + 0.02; const gold = mat(0xfacc15, { metalness: 0.3, roughness: 0.3 }); cr.add(blob(gold, 0, 0, 0, 0.22, 0.08, 0.22, geo.cyl)); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; cr.add(blob(gold, Math.cos(a) * 0.18, 0.12, Math.sin(a) * 0.18, 0.05, 0.16, 0.05, geo.cone)); } cr.add(blob(mat(0xef4444), 0, 0.02, 0.22, 0.04)); root.add(cr); break; }
      case 'cape': root.add(blob(acc, 0, 0.6, -0.25, 0.48, 0.6, 0.18, geo.half)); break;
      case 'puffs': for (const [x, y] of [[-0.3, 0.75], [0.25, 0.9]]) root.add(blob(mat(lighten(c.body, 0.5)), x, y, 0.32, 0.08)); break;
      case 'foxEars': for (const s of [-1, 1]) { const e = blob(bodyM, s * 0.2, top + 0.1, 0, 0.12, 0.3, 0.08, geo.cone); e.rotation.z = -s * 0.2; root.add(e); } break;
      case 'bushyTail': { const t = blob(bodyM, 0.55, 0.55, -0.35, 0.22, 0.5, 0.22); t.rotation.z = -0.6; root.add(t); root.add(blob(mat(c.belly), 0.78, 0.92, -0.35, 0.14)); parts.tail = t; break; }
      case 'antennae': for (const s of [-1, 1]) { const a = blob(mat(darken(c.body, 0.4)), s * 0.12, (info.face?.y ?? top) + 0.3, (info.face?.z ?? 0) - 0.15, 0.02, 0.25, 0.02, geo.cyl); a.rotation.z = -s * 0.4; root.add(a); root.add(blob(acc, s * 0.22, (info.face?.y ?? top) + 0.45, (info.face?.z ?? 0) - 0.15, 0.06)); } break;
      case 'pendulum': { const p = new THREE.Group(); p.position.set(0, 0.35, -0.5); p.add(blob(mat(darken(c.accent, 0.3)), 0, -0.2, 0, 0.025, 0.4, 0.025, geo.cyl)); p.add(blob(acc, 0, -0.42, 0, 0.09)); root.add(p); parts.pendulum = p; break; }
      case 'longEars': for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 6, 12), bodyM); e.position.set(s * 0.15, top + 0.25, 0); e.rotation.z = -s * 0.15; e.castShadow = true; root.add(e); } break;
      case 'speedLines': break;
      case 'mask': for (const s of [-1, 1]) root.add(blob(mat(darken(c.body, 0.35)), s * 0.14, info.face.y + 0.02, info.face.z - 0.03, 0.12, 0.1, 0.05)); break;
      case 'leaf': { const l = blob(acc, 0.12, top + 0.08, 0, 0.16, 0.04, 0.08); l.rotation.z = 0.5; root.add(l); break; }
      case 'halfMoon': root.add(blob(mat(darken(c.body, 0.3)), 0.12, 0.58, -0.02, 0.5, 0.52, 0.52, new THREE.SphereGeometry(1, 20, 14, -Math.PI / 2, Math.PI))); break;
      case 'owlTufts': for (const s of [-1, 1]) { const t = blob(bodyM, s * 0.3, top - 0.02, 0, 0.09, 0.24, 0.09, geo.cone); t.rotation.z = -s * 0.4; root.add(t); } break;
      case 'stripes': [0xf87171, 0xfbbf24, 0x34d399].forEach((col, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.42 - i * 0.03, 0.035, 8, 28, Math.PI), mat(col)); r.position.set(0, 0.48 - i * 0.1, 0.12); r.rotation.set(-0.25, 0, Math.PI); root.add(r); }); break;
      case 'rainbowStripes': [0xf472b6, 0xfacc15, 0x60a5fa, 0xa78bfa].forEach((col, i) => root.add(blob(mat(col), -0.3 + i * 0.2, 0.62, 0.42 - Math.abs(i - 1.5) * 0.05, 0.08, 0.2, 0.06))); break;
      case 'butterflyWings': {
        for (const s of [-1, 1]) {
          const w = new THREE.Group();
          w.position.set(s * 0.25, 0.75, -0.25);
          w.add(blob(mat(s < 0 ? c.wings : c.accent, { side: THREE.DoubleSide }), s * 0.42, 0.18, 0, 0.45, 0.55, 0.04));
          w.add(blob(mat(s < 0 ? lighten(c.wings, 0.3) : lighten(c.accent, 0.3)), s * 0.4, -0.3, 0, 0.3, 0.3, 0.04));
          root.add(w);
          (parts.wings ??= []).push(w);
        }
        break;
      }
      case 'tentacles': for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.3, 4, 8), mat(darken(c.body, 0.1))); t.position.set(Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55); t.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); root.add(t); } break;
      default: break;
    }
  }
  return parts;
}

// Builds the creature and returns { group, update(t, awake) }.
export function buildCreature(def) {
  const look = def.look ?? { shape: 'round', features: [] };
  const hex = (n) => n ?? 0xffffff;
  const c = { body: hex(def.colors.body), belly: hex(def.colors.belly), wings: def.colors.wings ? hex(def.colors.wings) : hex(def.colors.body), accent: hex(def.colors.accent) };
  const outer = new THREE.Group();
  const root = new THREE.Group();
  outer.add(root);
  const info = body(look, c, root);
  const parts = features(look, c, root, info);
  const f = info.face ? face(root, info.face) : null;
  outer.userData.top = info.top;
  const behavior = def.behavior?.type ?? 'idle';
  let blink = 0;
  function update(t, awake) {
    // Asleep: eyes closed, slow breathing. Awake: concept motion.
    if (f) for (const e of f.eyes) e.scale.y = awake ? (blink > 0 ? 0.15 : 1) : 0.12;
    if (awake) { blink = blink > 0 ? blink - 1 : (Math.random() < 0.004 ? 6 : 0); }
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1);
    if (!awake) { root.scale.y = 1 + Math.sin(t * 1.6) * 0.02; return; }
    switch (behavior) {
      case 'steps': root.position.y = [0, 0.12, 0.24, 0.12][Math.floor(t * 1.6) % 4]; break;
      case 'hop': case 'dash': case 'drum': root.position.y = Math.max(0, Math.sin(t * (behavior === 'dash' ? 14 : 9))) * 0.22; break;
      case 'glide': case 'weave': case 'sway': case 'slow': root.position.x = Math.sin(t * (behavior === 'slow' ? 0.8 : 1.5)) * 0.15; root.rotation.z = Math.sin(t * 1.5) * 0.05; break;
      case 'hold': root.scale.y = 1 + Math.sin(t * 0.8) * 0.015; break;
      case 'expand': root.scale.setScalar(0.92 + (Math.sin(t * 1.6) + 1) * 0.08); break;
      case 'offbeat': root.position.y = Math.max(0, Math.sin(t * 5 + Math.PI / 2)) ** 4 * 0.3; break;
      case 'mirror': root.position.y = Math.sin(t * 2) * 0.06; if (parts.twin) parts.twin.position.y = -Math.sin(t * 2) * 0.06; break;
      case 'home': root.rotation.y = Math.sin(t * 0.8) * 0.3; break;
      case 'puff': root.scale.set(1 + Math.sin(t * 4) * 0.06, 1 + Math.sin(t * 4) * 0.06, 1); break;
      case 'pickup': root.position.y = (t * 1.2) % 1 > 0.75 ? 0.2 : ((t * 4.8) % 1 < 0.3 ? 0.06 : 0); break;
      case 'wobble': root.rotation.z = Math.sin(t * 7) * 0.08; break;
      case 'flutter': break;
      default: root.position.y = Math.sin(t * 2.2) * 0.04;
    }
    if (parts.wings) parts.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * Math.sin(t * (behavior === 'flutter' ? 14 : 4)) * 0.35; });
    if (parts.pendulum) parts.pendulum.rotation.z = Math.sin(t * Math.PI) * 0.5;
    if (parts.tail) parts.tail.rotation.x = Math.sin(t * 2.5) * 0.2;
    if (parts.mane) parts.mane.scale.setScalar(1 + Math.sin(t * 1.6) * 0.06);
  }
  return { group: outer, update };
}
