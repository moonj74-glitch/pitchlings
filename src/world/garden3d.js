// The garden in the 3D world: what you place on the My Garden screen also
// stands on a plot beside the garden path. Presentation only — the garden's
// rules and save live in src/game/settlement.js (the screen stays the place to
// buy, place and move things; this only shows them).
//
// The decoration models are the original 3D ones from the first island build
// (Pitchlings v1, src/game/building.js at 05d78cb), now with shared materials
// so a full garden merges into a handful of draw calls.
import * as THREE from 'three';
import { mat } from './creature3d.js';
import { mergeStatic } from './scene.js';
import { GRID, visiblePlacements } from '../game/settlement.js';
import { GARDEN_PLOT as PLOT } from './paths.js';

export const plotCentre = () => ({ x: PLOT.x0 + (GRID * PLOT.cell) / 2, z: PLOT.z0 + (GRID * PLOT.cell) / 2 });
export const cellCentre = ([c, r]) => ({ x: PLOT.x0 + (c + 0.5) * PLOT.cell, z: PLOT.z0 + (r + 0.5) * PLOT.cell });

export function buildItemMesh(itemId) {
  const g = new THREE.Group();
  const glow = (c) => mat(c, { emissive: c, emissiveIntensity: 0.35 });
  switch (itemId) {
    case 'note-tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 8), mat(0x8b5e34));
      trunk.position.y = 0.8;
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 0), mat(0x51d88a));
      top.position.y = 2.4;
      const note = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glow(0xffd166));
      note.position.set(0.7, 2.6, 0.3);
      g.add(trunk, top, note);
      break;
    }
    case 'mushroom-house': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 12), mat(0xfff3d6));
      stem.position.y = 0.7;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xff5d8f));
      cap.position.y = 1.35;
      const door = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), mat(0x6b4226));
      door.position.set(0, 0.45, 1.02);
      g.add(stem, cap, door);
      break;
    }
    case 'flower-patch': {
      const colors = [0xff6fa5, 0xffd166, 0xc98bff, 0x7ef0ff];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), mat(colors[i % 4]));
        f.position.set(Math.cos(a) * 0.7, 0.25, Math.sin(a) * 0.7);
        g.add(f);
      }
      break;
    }
    case 'stone-arch': {
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), mat(0xb9a8f2));
        p.position.set(s * 1.1, 1.3, 0);
        g.add(p);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, 0.6), mat(0xcfc4f5));
      top.position.y = 2.7;
      g.add(top);
      break;
    }
    case 'harp-statue': {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 8), mat(0xffd166));
      pillar.position.set(-0.5, 1.1, 0);
      pillar.rotation.z = 0.25;
      const curve = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 8, 16, Math.PI * 0.9), mat(0xffe9a8));
      curve.position.set(0.25, 1.35, 0);
      curve.rotation.z = -0.4;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.3, 10), mat(0xb9a8f2));
      base.position.y = 0.15;
      g.add(pillar, curve, base);
      break;
    }
    case 'crystal': {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), glow(0x7ef0ff));
      c.position.y = 1.0;
      c.scale.y = 1.6;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.25, 8), mat(0x9aa3b2));
      base.position.y = 0.12;
      g.add(c, base);
      break;
    }
    case 'rainbow-flag': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 6), mat(0x8b5e34));
      pole.position.y = 1.5;
      const colors = [0xff6b6b, 0xffd166, 0x6ee7a0, 0x6ec1ff, 0xc98bff];
      colors.forEach((c, i) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1 - i * 0.18, 0.28, 0.04), mat(c));
        stripe.position.set(0.55 - i * 0.09 + 0.45, 2.75 - i * 0.3, 0);
        g.add(stripe);
      });
      g.add(pole);
      break;
    }
    case 'drum-circle': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.7, 10), mat(i % 2 ? 0xd9a05b : 0xb9a8f2));
        drum.position.set(Math.cos(a) * 1.3, 0.35, Math.sin(a) * 1.3);
        g.add(drum);
        const top = new THREE.Mesh(new THREE.CircleGeometry(0.42, 10).rotateX(-Math.PI / 2), mat(0xfff3d6));
        top.position.set(Math.cos(a) * 1.3, 0.71, Math.sin(a) * 1.3);
        g.add(top);
      }
      break;
    }
    case 'chord-chime': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.12), mat(0x8b5e34));
      bar.position.y = 2.2;
      g.add(bar);
      for (const [k, c] of [[-0.8, 0xff8fb3], [0, 0xffd166], [0.8, 0x7ef0ff]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9 + Math.abs(k), 6), mat(0xd8ccff));
        post.position.set(k, 2.2 - (0.9 + Math.abs(k)) / 2, 0);
        const bell = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.4, 10), glow(c));
        bell.position.set(k, 2.2 - (0.9 + Math.abs(k)) - 0.1, 0);
        g.add(post, bell);
      }
      for (const x of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), mat(0x8b5e34));
        leg.position.set(x, 1.1, 0);
        g.add(leg);
      }
      break;
    }
    case 'seventh-tower': {
      const cols = [0xff8fb3, 0xffd166, 0x6ee7a0, 0x8e7bff];
      cols.forEach((c, i) => {
        const tier = new THREE.Mesh(new THREE.CylinderGeometry(0.9 - i * 0.15, 1 - i * 0.15, 0.8, 8), mat(c));
        tier.position.y = 0.4 + i * 0.85;
        g.add(tier);
      });
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), glow(0xffffff));
      top.position.y = 3.9;
      g.add(top);
      break;
    }
    case 'cadence-bridge': {
      const curve = new THREE.Mesh(new THREE.TorusGeometry(2, 0.22, 8, 24, Math.PI), mat(0xd9a05b));
      curve.position.y = 0;
      g.add(curve);
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 1.4), mat(0xb9855a));
        plank.position.set(Math.cos(a) * 2, Math.sin(a) * 2 + 0.15, 0);
        plank.rotation.z = a - Math.PI / 2;
        g.add(plank);
      }
      break;
    }
    case 'fifths-lantern': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 8), mat(0x5b4a8a));
      post.position.y = 1.2;
      const lamp = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45), glow(0xffb347));
      lamp.position.y = 2.7;
      g.add(post, lamp);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), glow(0xffd166));
        dot.position.set(Math.cos(a) * 0.75, 2.7, Math.sin(a) * 0.75);
        g.add(dot);
      }
      break;
    }
    default: {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff));
      b.position.y = 0.5;
      g.add(b);
    }
  }
  g.userData.itemId = itemId;
  return g;
}

// A decoration sized to its cell: small things keep their size (up to 0.6),
// wide things shrink until they fit about one and a half cells.
function fitted(itemId) {
  const g = buildItemMesh(itemId);
  const box = new THREE.Box3().setFromObject(g);
  const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.01);
  g.scale.setScalar(Math.min(0.6, (PLOT.cell * 1.5) / wide));
  return g;
}

export function createWorldGarden(scene) {
  const root = new THREE.Group(); // stays at the origin: merged meshes are in world coordinates
  scene.add(root);
  const size = GRID * PLOT.cell;
  const c = plotCentre();
  const bed = new THREE.Mesh(new THREE.BoxGeometry(size, 0.12, size), mat(0xb98a5a, { roughness: 0.95 }));
  bed.position.set(c.x, 0.06, c.z);
  bed.receiveShadow = true;
  scene.add(bed);
  for (const [w, d, x, z] of [[size + 0.3, 0.15, c.x, c.z - size / 2], [size + 0.3, 0.15, c.x, c.z + size / 2], [0.15, size + 0.3, c.x - size / 2, c.z], [0.15, size + 0.3, c.x + size / 2, c.z]]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), mat(0xfff4dc, { roughness: 0.6 }));
    edge.position.set(x, 0.11, z);
    scene.add(edge);
  }
  let shownKey = ''; // nothing placed yet
  return {
    // Draw what is placed now (cheap when nothing changed).
    sync(placed) {
      const list = visiblePlacements(placed ?? []);
      const key = list.map((p) => `${p.itemId}@${p.cell}`).join('|');
      if (key === shownKey) return false;
      shownKey = key;
      for (const m of [...root.children]) { root.remove(m); m.traverse((o) => o.geometry?.dispose()); }
      const parts = [];
      for (const p of list) {
        const g = fitted(p.itemId);
        const at = cellCentre(p.cell);
        g.position.set(at.x, 0.12, at.z);
        root.add(g);
        g.traverse((o) => { if (o.isMesh) { o.castShadow = true; parts.push(o); } });
      }
      mergeStatic(root, parts);
      // Whatever could not be merged (a material used once) stays as it is;
      // the emptied groups are removed.
      for (const g of [...root.children]) if (g.isGroup && !g.children.length) root.remove(g);
      return true;
    },
    get count() { return shownKey ? shownKey.split('|').length : 0; },
    root,
  };
}
