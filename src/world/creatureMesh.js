// Builds low-poly 3D creatures from data definitions and animates them with
// behaviors that express their musical concept (hop = staccato, glide = legato,
// expand = crescendo, hold = fermata, ...).
import * as THREE from 'three';

const matCache = new Map();
function mat(color, opts = {}) {
  const key = `${color}-${JSON.stringify(opts)}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  }
  return matCache.get(key);
}

function sphere(r, color, opts) { return new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(color, opts)); }
function capsule(r, len, color, opts) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat(color, opts));
}
function cone(r, h, color, opts) { return new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), mat(color, opts)); }
function box(w, h, d, color, opts) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts)); }

function addEyes(parent, style, y, z, spread = 0.16, r = 0.07) {
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const dark = new THREE.MeshBasicMaterial({ color: 0x1b1140 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(style === 'big' ? r * 1.25 : r, 10, 8), white);
    eye.position.set(s * spread, y, z);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 8, 6), dark);
    pupil.position.set(s * spread, y, z + r * 0.75);
    parent.add(eye, pupil);
  }
}

// Build a creature group from its data entry. Returns { group, update(t, dt) }.
export function buildCreatureMesh(def) {
  const g = new THREE.Group();
  const c = def.colors;
  const m = def.mesh;
  const body = new THREE.Group();
  g.add(body);

  const accentMat = mat(c.accent, { emissive: c.accent, emissiveIntensity: 0.25 });

  switch (m.body) {
    case 'capsule': {
      const b = capsule(0.42 * m.size, 0.5 * m.size, c.body);
      b.position.y = 0.62 * m.size;
      body.add(b);
      if (m.wings) {
        for (const s of [-1, 1]) {
          const w = cone(0.16 * m.size, 0.7 * m.size, c.wings);
          w.rotation.z = s * 1.9;
          w.position.set(s * 0.42 * m.size, 0.85 * m.size, -0.05);
          body.add(w);
        }
      }
      if (m.horns) {
        for (const s of [-1, 1]) {
          const h = cone(0.07 * m.size, 0.28 * m.size, c.accent);
          h.position.set(s * 0.18 * m.size, 1.12 * m.size, 0.1);
          body.add(h);
        }
      }
      if (m.crest) {
        const cr = cone(0.1 * m.size, 0.4 * m.size, c.accent);
        cr.position.set(0, 1.15 * m.size, 0);
        body.add(cr);
      }
      if (m.tail) {
        const t = capsule(0.09 * m.size, 0.5 * m.size, c.wings || c.body);
        t.rotation.x = Math.PI / 2.4;
        t.position.set(0, 0.45 * m.size, -0.5 * m.size);
        body.add(t);
      }
      addEyes(body, m.eyes, 0.78 * m.size, 0.38 * m.size, 0.15 * m.size, 0.08 * m.size);
      break;
    }
    case 'sphere': {
      const b = sphere(0.5 * m.size, c.body);
      b.position.y = 0.55 * m.size;
      body.add(b);
      const belly = sphere(0.34 * m.size, c.belly);
      belly.position.set(0, 0.45 * m.size, 0.28 * m.size);
      belly.scale.set(0.8, 0.85, 0.6);
      body.add(belly);
      if (m.mane) {
        for (let i = 0; i < 8; i++) {
          const spike = cone(0.09 * m.size, 0.3 * m.size, accentMat.color.getHex());
          const a = (i / 8) * Math.PI * 2;
          spike.position.set(Math.cos(a) * 0.48 * m.size, 0.62 * m.size + Math.sin(a) * 0.42 * m.size, -0.05);
          spike.rotation.z = -Math.cos(a) * 0.5;
          spike.rotation.x = Math.sin(a) * 0.5;
          body.add(spike);
        }
      }
      if (m.ears === 'puff') {
        for (const s of [-1, 1]) {
          const e = sphere(0.14 * m.size, c.accent);
          e.position.set(s * 0.3 * m.size, 0.95 * m.size, 0);
          body.add(e);
        }
      }
      if (m.ears === 'pointy') {
        for (const s of [-1, 1]) {
          const e = cone(0.1 * m.size, 0.3 * m.size, c.body);
          e.position.set(s * 0.28 * m.size, 1.0 * m.size, 0);
          body.add(e);
        }
      }
      if (m.tail === 'curl') {
        const t = capsule(0.07 * m.size, 0.4 * m.size, c.accent);
        t.rotation.x = -Math.PI / 2;
        t.position.set(0, 0.5 * m.size, -0.45 * m.size);
        body.add(t);
      }
      if (m.legs === 'spring') {
        for (const s of [-1, 1]) {
          const leg = box(0.1 * m.size, 0.25 * m.size, 0.1 * m.size, c.accent);
          leg.position.set(s * 0.22 * m.size, 0.14 * m.size, 0);
          body.add(leg);
        }
      }
      addEyes(body, m.eyes, 0.62 * m.size, 0.42 * m.size, 0.17 * m.size, 0.09 * m.size);
      break;
    }
    case 'elongated': {
      const b = capsule(0.32 * m.size, 0.9 * m.size, c.body);
      b.rotation.x = Math.PI / 2.1;
      b.position.y = 0.5 * m.size;
      body.add(b);
      const head = sphere(0.3 * m.size, c.body);
      head.position.set(0, 0.72 * m.size, 0.62 * m.size);
      body.add(head);
      if (m.neck) {
        const neck = capsule(0.12 * m.size, 0.4 * m.size, c.body);
        neck.rotation.x = 0.7;
        neck.position.set(0, 0.62 * m.size, 0.42 * m.size);
        body.add(neck);
      }
      for (const s of [-1, 1]) {
        const w = box(0.05 * m.size, 0.3 * m.size, 0.55 * m.size, c.wings);
        w.position.set(s * 0.3 * m.size, 0.62 * m.size, -0.1 * m.size);
        w.rotation.z = s * 0.35;
        body.add(w);
      }
      addEyes(body, m.eyes, 0.78 * m.size, 0.85 * m.size, 0.12 * m.size, 0.07 * m.size);
      break;
    }
    case 'dome': {
      const shell = sphere(0.55 * m.size, c.shell ? c.accent : c.body);
      shell.scale.y = 0.75;
      shell.position.y = 0.42 * m.size;
      body.add(shell);
      const belly = sphere(0.4 * m.size, c.belly);
      belly.scale.y = 0.6;
      belly.position.y = 0.22 * m.size;
      body.add(belly);
      const head = sphere(0.2 * m.size, c.body);
      head.position.set(0, 0.35 * m.size, 0.5 * m.size);
      body.add(head);
      for (const s of [-1, 1]) {
        const leg = box(0.12 * m.size, 0.18 * m.size, 0.16 * m.size, c.body);
        leg.position.set(s * 0.3 * m.size, 0.1 * m.size, 0.1 * m.size);
        body.add(leg);
      }
      addEyes(body, m.eyes, 0.4 * m.size, 0.66 * m.size, 0.09 * m.size, 0.05 * m.size);
      break;
    }
    default: {
      const b = sphere(0.5 * m.size, c.body);
      b.position.y = 0.55 * m.size;
      body.add(b);
      addEyes(body, 'big', 0.62 * m.size, 0.42 * m.size);
    }
  }

  // Glow halo so shrines read at a glance.
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 32),
    new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.02;
  g.add(halo);

  // Behavior animation state.
  const b = def.behavior;
  const baseY = 0;
  const update = (t, dt) => {
    const p = b.period ?? 2;
    switch (b.type) {
      case 'hop': { // staccato: short separated bursts
        const cycle = (t % (p * b.bursts + b.pause)) ;
        const inBurst = cycle < p * b.bursts;
        const local = cycle % p;
        const hop = inBurst ? Math.abs(Math.sin((local / p) * Math.PI)) * b.amp : 0;
        body.position.y = baseY + hop;
        body.scale.y = 1 + hop * 0.25;
        break;
      }
      case 'glide': { // legato: one smooth continuous motion
        body.position.y = baseY + Math.sin((t / p) * Math.PI * 2) * 0.12;
        body.position.x = Math.sin((t / p) * Math.PI) * b.amp;
        body.position.z = Math.cos((t / p) * Math.PI * 2) * b.amp * 0.4;
        body.rotation.y = -Math.atan2(Math.cos((t / p) * Math.PI) * b.amp, Math.cos((t / p) * Math.PI * 2) * b.amp * 0.4);
        break;
      }
      case 'steps': { // arpeggio: discrete note-steps up and down
        const steps = 5;
        const phase = (t / (p / steps)) % (steps * 2);
        const idx = phase < steps ? phase : steps * 2 - phase;
        body.position.y = baseY + (idx / (steps - 1)) * b.amp;
        body.rotation.y = t * 0.4;
        break;
      }
      case 'expand': { // crescendo: grows brighter/larger
        const k = (Math.sin((t / p) * Math.PI * 2) + 1) / 2;
        const s = b.minScale + (b.maxScale - b.minScale) * k;
        body.scale.set(s, s, s);
        if (body.children[0]?.material?.emissiveIntensity !== undefined) {
          body.traverse((o) => { if (o.material?.emissive) o.material.emissiveIntensity = 0.15 + k * 0.8; });
        }
        body.position.y = baseY + Math.sin((t / p) * Math.PI * 2) * 0.1;
        break;
      }
      case 'hold': { // fermata: moves, then freezes mid-pose
        const cycle = t % b.period;
        if (cycle < b.holdTime) {
          body.position.y = baseY + Math.sin((cycle / b.holdTime) * Math.PI) * 0.25;
        } else {
          body.position.y = baseY; // frozen
        }
        break;
      }
      case 'offbeat': { // syncopation: lands between beats
        const beat = (t % p) / p;
        const off = beat < 0.5 ? beat * 2 : (beat - 0.5) * 2;
        body.position.y = baseY + Math.abs(Math.sin(off * Math.PI * 2 + Math.PI / 2)) * b.amp * (beat < 0.5 ? 0 : 1);
        break;
      }
      case 'mirror': { // octave: big and small forms mirror each other
        const k = (Math.sin((t / p) * Math.PI * 2) + 1) / 2;
        body.scale.setScalar(0.8 + k * 0.5);
        body.position.y = baseY + Math.sin((t / p) * Math.PI * 2) * b.amp * 0.5;
        break;
      }
      case 'home': { // tonic: orbits gently and pulses at "home"
        const a = (t / p) * Math.PI * 2;
        body.position.x = Math.cos(a) * b.radius;
        body.position.z = Math.sin(a) * b.radius;
        body.position.y = baseY + Math.abs(Math.sin(a)) * 0.2;
        break;
      }
      default:
        body.position.y = baseY + Math.sin(t * 2) * 0.08;
    }
    halo.material.opacity = 0.25 + 0.15 * Math.sin(t * 3);
    g.rotation.y = Math.sin(t * 0.3) * 0.2;
  };

  return { group: g, update };
}
