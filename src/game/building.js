// Building mode: pick an item from the palette, tap the ground to place it,
// tap a placed object to move or remove it. Everything persists via state.placed.
import * as THREE from 'three';
import { BUILDABLES, buildableById, isUnlocked } from './data/buildables.js';

function lam(color, opts = {}) { return new THREE.MeshLambertMaterial({ color, ...opts }); }

export function buildItemMesh(itemId) {
  const g = new THREE.Group();
  const glow = (c) => lam(c, { emissive: c, emissiveIntensity: 0.35 });
  switch (itemId) {
    case 'note-tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 8), lam(0x8b5e34));
      trunk.position.y = 0.8;
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 0), lam(0x51d88a));
      top.position.y = 2.4;
      const note = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glow(0xffd166));
      note.position.set(0.7, 2.6, 0.3);
      g.add(trunk, top, note);
      break;
    }
    case 'mushroom-house': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 12), lam(0xfff3d6));
      stem.position.y = 0.7;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xff5d8f));
      cap.position.y = 1.35;
      const door = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), lam(0x6b4226));
      door.position.set(0, 0.45, 1.02);
      g.add(stem, cap, door);
      break;
    }
    case 'flower-patch': {
      const colors = [0xff6fa5, 0xffd166, 0xc98bff, 0x7ef0ff];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), lam(colors[i % 4]));
        f.position.set(Math.cos(a) * 0.7, 0.25, Math.sin(a) * 0.7);
        g.add(f);
      }
      break;
    }
    case 'stone-arch': {
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), lam(0xb9a8f2));
        p.position.set(s * 1.1, 1.3, 0);
        g.add(p);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, 0.6), lam(0xcfc4f5));
      top.position.y = 2.7;
      g.add(top);
      break;
    }
    case 'harp-statue': {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 8), lam(0xffd166));
      pillar.position.set(-0.5, 1.1, 0);
      pillar.rotation.z = 0.25;
      const curve = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 8, 16, Math.PI * 0.9), lam(0xffe9a8));
      curve.position.set(0.25, 1.35, 0);
      curve.rotation.z = -0.4;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.3, 10), lam(0xb9a8f2));
      base.position.y = 0.15;
      g.add(pillar, curve, base);
      break;
    }
    case 'crystal': {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), glow(0x7ef0ff));
      c.position.y = 1.0;
      c.scale.y = 1.6;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.25, 8), lam(0x9aa3b2));
      base.position.y = 0.12;
      g.add(c, base);
      break;
    }
    case 'rainbow-flag': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.0, 6), lam(0x8b5e34));
      pole.position.y = 1.5;
      const colors = [0xff6b6b, 0xffd166, 0x6ee7a0, 0x6ec1ff, 0xc98bff];
      colors.forEach((c, i) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1 - i * 0.18, 0.28, 0.04), lam(c));
        stripe.position.set(0.55 - i * 0.09 + 0.45, 2.75 - i * 0.3, 0);
        g.add(stripe);
      });
      g.add(pole);
      break;
    }
    case 'drum-circle': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.7, 10), lam(i % 2 ? 0xd9a05b : 0xb9a8f2));
        drum.position.set(Math.cos(a) * 1.3, 0.35, Math.sin(a) * 1.3);
        g.add(drum);
        const top = new THREE.Mesh(new THREE.CircleGeometry(0.42, 10).rotateX(-Math.PI / 2), lam(0xfff3d6));
        top.position.set(Math.cos(a) * 1.3, 0.71, Math.sin(a) * 1.3);
        g.add(top);
      }
      break;
    }
    case 'chord-chime': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.12), lam(0x8b5e34));
      bar.position.y = 2.2;
      g.add(bar);
      for (const [k, c] of [[-0.8, 0xff8fb3], [0, 0xffd166], [0.8, 0x7ef0ff]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9 + Math.abs(k), 6), lam(0xd8ccff));
        post.position.set(k, 2.2 - (0.9 + Math.abs(k)) / 2, 0);
        const bell = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.4, 10), glow(c));
        bell.position.set(k, 2.2 - (0.9 + Math.abs(k)) - 0.1, 0);
        g.add(post, bell);
      }
      for (const x of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), lam(0x8b5e34));
        leg.position.set(x, 1.1, 0);
        g.add(leg);
      }
      break;
    }
    case 'seventh-tower': {
      const cols = [0xff8fb3, 0xffd166, 0x6ee7a0, 0x8e7bff];
      cols.forEach((c, i) => {
        const tier = new THREE.Mesh(new THREE.CylinderGeometry(0.9 - i * 0.15, 1 - i * 0.15, 0.8, 8), lam(c));
        tier.position.y = 0.4 + i * 0.85;
        g.add(tier);
      });
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), glow(0xffffff));
      top.position.y = 3.9;
      g.add(top);
      break;
    }
    case 'cadence-bridge': {
      const curve = new THREE.Mesh(new THREE.TorusGeometry(2, 0.22, 8, 24, Math.PI), lam(0xd9a05b));
      curve.position.y = 0;
      g.add(curve);
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 1.4), lam(0xb9855a));
        plank.position.set(Math.cos(a) * 2, Math.sin(a) * 2 + 0.15, 0);
        plank.rotation.z = a - Math.PI / 2;
        g.add(plank);
      }
      break;
    }
    case 'fifths-lantern': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 8), lam(0x5b4a8a));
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
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lam(0xffffff));
      b.position.y = 0.5;
      g.add(b);
    }
  }
  g.userData.itemId = itemId;
  return g;
}

export class BuildingSystem {
  constructor({ scene, world, state, save, toast, onChange }) {
    this.scene = scene;
    this.world = world;
    this.state = state;
    this.save = save;
    this.toast = toast;
    this.onChange = onChange;
    this.active = false;
    this.selectedItem = null;
    this.ghost = null;
    this.movingPlacedId = null;
    this.selectedPlaced = null;
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.placedGroups = new Map(); // id -> group
    this.pointer = new THREE.Vector2();

    // Restore saved placements.
    for (const p of state.placed) this.#instantiate(p);
  }

  #instantiate(p) {
    const g = buildItemMesh(p.itemId);
    g.position.set(p.x, this.world.groundHeight(p.x, p.z), p.z);
    g.rotation.y = p.rotY ?? 0;
    g.userData.placedId = p.id;
    this.scene.add(g);
    this.placedGroups.set(p.id, g);
    return g;
  }

  #sync() {
    this.state.placed = [...this.placedGroups.entries()].map(([id, g]) => ({
      id, itemId: g.userData.itemId, x: +g.position.x.toFixed(2), z: +g.position.z.toFixed(2), rotY: +g.rotation.y.toFixed(3),
    }));
    this.save();
    this.onChange?.();
  }

  // Why a spot is not buildable (null = OK). New items and moves stay inside
  // the Home Plot fence when the world has one: a small, manageable area that
  // keeps the trails clear. Items saved elsewhere earlier stay where they are.
  #placeProblem(x, z) {
    const r = Math.hypot(x, z);
    if (r > this.world.islandRadius - 2) return 'Too close to the water';
    const plot = this.world.plot;
    if (plot && !(Math.abs(x - plot.x) <= plot.w / 2 - 0.6 && Math.abs(z - plot.z) <= plot.d / 2 - 0.6)) {
      return 'Build inside the 🏠 Home Plot fence';
    }
    for (const o of this.world.obstacles) {
      if (Math.hypot(x - o.x, z - o.z) < o.r + 0.9) return 'Too close to a tree, rock or shrine';
    }
    for (const s of this.world.shrines) {
      if (Math.hypot(x - s.x, z - s.z) < 4.5) return 'Too close to a shrine';
    }
    return null;
  }

  #canPlace(x, z) { return this.#placeProblem(x, z) === null; }

  setActive(active, ui) {
    this.active = active;
    if (active) this.#showPalette(ui);
    else {
      this.#clearGhost();
      this.selectedItem = null;
    }
  }

  #showPalette(ui) {
    const pal = document.getElementById('build-palette');
    pal.innerHTML = '';
    for (const item of BUILDABLES) {
      if (!isUnlocked(item, this.state)) {
        const b = document.createElement('div');
        b.className = 'build-item locked';
        b.innerHTML = `<span class="emoji">${item.emoji}</span>${item.name}<br/><span class="cost">🔒 earn it</span>`;
        b.onclick = () => this.toast(`🔒 ${item.name}: ${item.how}`);
        pal.appendChild(b);
        continue;
      }
      const owned = (this.state.inventory[item.id] ?? 0) > 0;
      const afford = this.state.resources.shards >= item.cost;
      const b = document.createElement('div');
      b.className = 'build-item' + (this.selectedItem === item.id ? ' selected' : '') + (owned || afford ? '' : ' locked');
      b.innerHTML = `<span class="emoji">${item.emoji}</span>${item.name}<br/><span class="cost">${owned ? 'owned ✓' : `⭐ ${item.cost}`}</span>`;
      b.onclick = () => {
        if (this.state.inventory[item.id] > 0) {
          this.selectedItem = item.id;
          this.toast(`${item.emoji} selected — tap the ground to place`);
        } else if (afford) {
          this.state.resources.shards -= item.cost;
          this.state.inventory[item.id] = (this.state.inventory[item.id] ?? 0) + 1;
          this.selectedItem = item.id;
          this.save();
          this.onChange?.();
          this.toast(`${item.emoji} ${item.name} bought! Tap the ground to place`);
        } else {
          this.toast(`Need ⭐ ${item.cost} — complete challenges to earn shards!`);
        }
        this.#showPalette();
        this.#clearGhost();
        if (this.selectedItem) this.#makeGhost(this.selectedItem);
      };
      pal.appendChild(b);
    }
  }

  #makeGhost(itemId) {
    this.#clearGhost();
    this.ghost = buildItemMesh(itemId);
    this.ghost.traverse((o) => {
      if (o.material) {
        o.material.transparent = true;
        o.material.opacity = 0.55;
      }
    });
    this.scene.add(this.ghost);
  }

  #clearGhost() {
    // A move uses a disposable preview, never the saved object itself. Cancelling
    // restores the original, and clearing a completed move cannot remove it.
    if (this.movingPlacedId) {
      const original = this.placedGroups.get(this.movingPlacedId);
      if (original) original.visible = true;
      this.movingPlacedId = null;
    }
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      this.ghost = null;
    }
    this.selectedPlaced = null;
    document.getElementById('build-actions')?.classList.add('hidden');
  }

  #groundPoint() {
    if (this.world.terrain) {
      // Raycast the surface that was actually drawn, not an invisible y=0 plane.
      this.world.terrain.updateMatrixWorld(true);
      return this.raycaster.intersectObject(this.world.terrain, false)[0]?.point ?? null;
    }
    // Useful for flat worlds and the isolated building tests.
    return this.raycaster.ray.intersectPlane(this.groundPlane, new THREE.Vector3());
  }

  // Called on every pointer move while in build mode.
  onPointerMove(clientX, clientY, canvas) {
    if (!this.active) return;
    const rect = canvas.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.playerCamera);
    const hit = this.#groundPoint();
    if (hit) {
      if (this.ghost) {
        this.ghost.position.set(hit.x, this.world.groundHeight(hit.x, hit.z), hit.z);
        const ok = this.#canPlace(hit.x, hit.z);
        this.ghost.traverse((o) => { if (o.material) o.material.opacity = ok ? 0.55 : 0.2; });
      }
    }
  }

  setCamera(cam) { this.playerCamera = cam; }

  // Called on tap/click while in build mode. Returns true if the tap was consumed.
  onPointerDown(clientX, clientY, canvas) {
    if (!this.active) return false;
    const rect = canvas.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.playerCamera);

    // If we are carrying a previously placed object (move mode), drop it here.
    if (this.ghost && this.movingPlacedId) {
      const hit = this.#groundPoint();
      const problem = hit ? this.#placeProblem(hit.x, hit.z) : "Can't drop it there";
      if (!problem) {
        this.ghost.position.set(hit.x, this.world.groundHeight(hit.x, hit.z), hit.z);
      } else {
        this.toast(problem);
        return true;
      }
      this.confirmMove();
      this.#showPalette();
      return true;
    }

    // Did we tap an existing placed object?
    const groups = [...this.placedGroups.values()];
    const hits = this.raycaster.intersectObjects(groups, true);
    if (hits.length > 0) {
      let g = hits[0].object;
      while (g && !g.userData.placedId) g = g.parent;
      if (g) {
        this.selectedPlaced = g.userData.placedId;
        document.getElementById('build-actions')?.classList.remove('hidden');
        this.toast('Selected — move it or remove it');
        return true;
      }
    }

    // Otherwise place the ghost.
    if (!this.ghost || !this.selectedItem) return true;
    const hit = this.#groundPoint();
    if (!hit) return true;
    const problem = this.#placeProblem(hit.x, hit.z);
    if (problem) {
      this.toast(problem);
      return true;
    }
    const id = `b${Date.now().toString(36)}-${Math.floor(Math.random() * 1e5).toString(36)}`;
    const p = { id, itemId: this.selectedItem, x: +hit.x.toFixed(2), z: +hit.z.toFixed(2), rotY: Math.random() * Math.PI * 2 };
    this.#instantiate(p);
    this.#sync();
    this.toast(`${buildableById(p.itemId)?.emoji ?? '🧱'} Placed!`);
    return true;
  }

  moveSelected() {
    if (!this.selectedPlaced) return;
    const id = this.selectedPlaced;
    const g = this.placedGroups.get(id);
    if (!g) return;
    this.#makeGhost(g.userData.itemId);
    this.ghost.position.copy(g.position);
    this.ghost.rotation.copy(g.rotation);
    this.movingPlacedId = id;
    g.visible = false;
    this.selectedItem = null;
    this.toast('Tap the ground to drop it in the new spot');
  }

  confirmMove() {
    // If ghost is a previously placed object being moved, update its record.
    if (this.ghost && this.movingPlacedId) {
      const g = this.placedGroups.get(this.movingPlacedId);
      if (!g) { this.#clearGhost(); return false; }
      g.position.copy(this.ghost.position);
      g.rotation.copy(this.ghost.rotation);
      g.visible = true;
      this.#sync();
      this.toast('Moved!');
      this.#clearGhost();
      return true;
    }
    return false;
  }

  removeSelected() {
    if (!this.selectedPlaced) return;
    const g = this.placedGroups.get(this.selectedPlaced);
    if (!g) return;
    this.scene.remove(g);
    this.placedGroups.delete(this.selectedPlaced);
    g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    // Buying unlocks a reusable blueprint. Individual placements were free, so
    // refunding each removed copy would mint unlimited shards.
    this.#sync();
    this.toast('Removed — its blueprint is still yours to reuse');
    this.#clearGhost();
  }
}
