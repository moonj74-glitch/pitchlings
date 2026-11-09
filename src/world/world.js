// The Pitchlings island: terrain, water, sky, vegetation, creature shrines and
// the home building plot. Also owns the obstacle list used for collision and
// the per-frame environment animation.
import * as THREE from 'three';
import { buildCreatureMesh } from './creatureMesh.js';
import { catchableCreatures } from '../game/data/creatures.js';
import {
  buildTrailGraph, onTrailCorridor, inPlot, shrinePosition, trailStones, FOUNTAIN, PLOT, PLOT_ENTRANCE, SHRINE_CORE_RADIUS,
  THEORY_PLACES, placePosition,
} from './navigation.js';

export const ISLAND_RADIUS = 46;      // playable radius (m)
const WATER_RADIUS = 400;

function lambert(color, opts = {}) { return new THREE.MeshLambertMaterial({ color, ...opts }); }

// Simple deterministic value noise for terrain.
function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// The visible surface and the gameplay sampler must use the same triangles.
// CircleGeometry has only a center and an outer rim: deforming it cannot make
// interior hills, even when objects are positioned using a noisy height map.
export function createTerrain() {
  const radius = ISLAND_RADIUS + 6;
  const segments = radius * 2; // one-meter cells, one draw call
  const geometry = new THREE.PlaneGeometry(radius * 2, radius * 2, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = [];
  const grass = new THREE.Color(0x7ed957);
  const grass2 = new THREE.Color(0x5cbf6a);
  const sand = new THREE.Color(0xffe3a3);
  const color = new THREE.Color();

  const sampledHeight = (x, z) => {
    const r = Math.hypot(x, z);
    if (r >= ISLAND_RADIUS) return -1.6 - (r - ISLAND_RADIUS) * 0.05;
    const h = smoothNoise(x * 0.08, z * 0.08) * 3.2 + smoothNoise(x * 0.25, z * 0.25) * 0.9;
    return h * Math.min(1, (ISLAND_RADIUS - r) / 6 + 0.35);
  };

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const r = Math.hypot(x, z);
    positions.setY(i, sampledHeight(x, z));
    color.copy(grass).lerp(grass2, smoothNoise(x * 0.3, z * 0.3));
    const t = Math.min(1, r / ISLAND_RADIUS);
    if (t > 0.86) color.lerp(sand, Math.min(1, (t - 0.86) / 0.14));
    colors.push(color.r, color.g, color.b);
  }

  // Keep the circular coastline, rather than exposing the square grid corners.
  const indices = [];
  const source = geometry.index.array;
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i], b = source[i + 1], c = source[i + 2];
    const x = (positions.getX(a) + positions.getX(b) + positions.getX(c)) / 3;
    const z = (positions.getZ(a) + positions.getZ(b) + positions.getZ(c)) / 3;
    if (Math.hypot(x, z) <= radius) indices.push(a, b, c);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.name = 'island-terrain';

  const groundHeight = (x, z) => {
    if (x < -radius || x > radius || z < -radius || z > radius) return sampledHeight(x, z);
    const gx = x + radius, gz = z + radius;
    const ix = Math.min(segments - 1, Math.floor(gx));
    const iz = Math.min(segments - 1, Math.floor(gz));
    const u = gx - ix, v = gz - iz;
    const a = iz * (segments + 1) + ix;
    const b = a + segments + 1;
    const d = a + 1;
    const c = b + 1;
    // PlaneGeometry divides each cell along the b-to-d diagonal.
    if (u + v <= 1) {
      return positions.getY(a) + u * (positions.getY(d) - positions.getY(a)) + v * (positions.getY(b) - positions.getY(a));
    }
    return positions.getY(c) + (1 - u) * (positions.getY(b) - positions.getY(c)) + (1 - v) * (positions.getY(d) - positions.getY(c));
  };

  return { terrain, groundHeight };
}

export function buildWorld(scene) {
  const obstacles = []; // { x, z, r }
  const shrines = [];
  const dynamic = [];   // update(t, dt)

  // ---------- Sky dome (gradient) ----------
  const skyGeo = new THREE.SphereGeometry(600, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x4a7fe8) },
      mid: { value: new THREE.Color(0x9fd0ff) },
      bottom: { value: new THREE.Color(0xffd9a8) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
      void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.7)) : mix(mid, bottom, pow(-h, 0.8));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  scene.fog = new THREE.Fog(0xcfe6ff, 90, 320);

  // ---------- Lights ----------
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x6b8f5e, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2cc, 1.6);
  sun.position.set(60, 90, 30);
  scene.add(sun);

  // ---------- Terrain ----------
  const { terrain, groundHeight } = createTerrain();
  scene.add(terrain);

  // ---------- Water ----------
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(WATER_RADIUS, 48).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x3fa7e0, transparent: true, opacity: 0.9 })
  );
  water.position.y = -1.55;
  scene.add(water);
  dynamic.push((t) => { water.position.y = -1.55 + Math.sin(t * 0.8) * 0.08; });

  // ---------- Vegetation (instanced for performance) ----------
  const rng = (() => { let s = 42; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const place = (n, fn) => { for (let i = 0; i < n; i++) fn(rng); };
  // Trails and the Home Plot are laid out first so trees and rocks can be kept
  // off the walking routes and out of the building area.
  const nav = buildTrailGraph({ shrineCount: catchableCreatures().length });
  const placeSpots = THEORY_PLACES.map((d) => ({ ...placePosition(d), r: d.coreR + 1.5 }));
  const blocksTravel = (x, z, r) => onTrailCorridor(nav, x, z, r) || inPlot(x, z, -(r + 0.8))
    || placeSpots.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + r);
  const clearSpot = (draw) => {
    let spot = draw();
    for (let tries = 0; tries < 40 && blocksTravel(spot.x, spot.z, spot.r); tries++) spot = draw();
    return spot;
  };

  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.1, 6);
  const leafGeo = new THREE.ConeGeometry(0.9, 2.2, 7);
  const trunkMat = lambert(0x8b5e34);
  const leafMats = [0xff8fb3, 0x9d8bff, 0x6ee7a0, 0xffd166, 0x7ef0ff].map((c) => lambert(c));
  const N_TREES = 26;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, N_TREES);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMats[0], N_TREES);
  const m4 = new THREE.Matrix4();
  let ti = 0;
  place(N_TREES, () => {
    const { x, z, s } = clearSpot(() => {
      const a = rng() * Math.PI * 2;
      const r = 10 + rng() * (ISLAND_RADIUS - 14);
      const s = 0.8 + rng() * 0.9;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, s, r: 0.5 * s };
    });
    const y = groundHeight(x, z);
    m4.makeScale(s, s, s).setPosition(x, y + 0.55 * s, z);
    trunks.setMatrixAt(ti, m4);
    m4.makeScale(s, s, s).setPosition(x, y + (1.1 + 1.0) * s, z);
    leaves.setMatrixAt(ti, m4);
    leaves.setColorAt(ti, new THREE.Color(leafMats[Math.floor(rng() * leafMats.length)].color));
    obstacles.push({ x, z, r: 0.5 * s });
    ti++;
  });
  scene.add(trunks, leaves);

  // Flowers
  const flowerGeo = new THREE.ConeGeometry(0.14, 0.35, 6);
  const flowerMats = [0xff6fa5, 0xffd166, 0xc98bff, 0xffffff, 0xff9f43].map((c) => lambert(c));
  const N_FLOWERS = 90;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMats[0], N_FLOWERS);
  let fi = 0;
  place(N_FLOWERS, () => {
    const a = rng() * Math.PI * 2;
    const r = 4 + rng() * (ISLAND_RADIUS - 8);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    m4.makeScale(1, 1, 1).setPosition(x, groundHeight(x, z) + 0.17, z);
    flowers.setMatrixAt(fi, m4);
    flowers.setColorAt(fi, new THREE.Color(flowerMats[Math.floor(rng() * flowerMats.length)].color));
    fi++;
  });
  scene.add(flowers);

  // Rocks
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
  const rocks = new THREE.InstancedMesh(rockGeo, lambert(0x9aa3b2), 14);
  let ri = 0;
  place(14, () => {
    const { x, z, s } = clearSpot(() => {
      const a = rng() * Math.PI * 2;
      const r = 8 + rng() * (ISLAND_RADIUS - 12);
      const s = 0.5 + rng() * 1.1;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, s, r: s * 0.7 };
    });
    m4.makeScale(s, s * 0.7, s).setPosition(x, groundHeight(x, z) + 0.15, z);
    rocks.setMatrixAt(ri, m4);
    obstacles.push({ x, z, r: s * 0.7 });
    ri++;
  });
  scene.add(rocks);

  // Mushrooms near the grove
  const shroomStem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 0.3, 6), lambert(0xfff3d6), 16);
  const shroomCap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 10, 8), lambert(0xff5d8f), 16);
  let mi = 0;
  place(16, () => {
    const a = rng() * Math.PI * 2;
    const r = 6 + rng() * 20;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = groundHeight(x, z);
    m4.makeScale(1, 1, 1).setPosition(x, y + 0.15, z);
    shroomStem.setMatrixAt(mi, m4);
    m4.setPosition(x, y + 0.34, z);
    shroomCap.setMatrixAt(mi, m4);
    mi++;
  });
  scene.add(shroomStem, shroomCap);

  // ---------- Distant floating isles ----------
  for (let i = 0; i < 5; i++) {
    const isle = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.ConeGeometry(6 + i, 5, 7), lambert(0x8d7bd8));
    rock.rotation.x = Math.PI;
    rock.position.y = -2;
    const top = new THREE.Mesh(new THREE.CircleGeometry(6 + i, 24).rotateX(-Math.PI / 2), lambert(0x8fe388));
    isle.add(rock, top);
    const a = (i / 5) * Math.PI * 2 + 0.4;
    isle.position.set(Math.cos(a) * (120 + i * 18), 14 + i * 4 + Math.sin(i * 2) * 3, Math.sin(a) * (120 + i * 18));
    scene.add(isle);
    const baseY = isle.position.y;
    dynamic.push((t) => { isle.position.y = baseY + Math.sin(t * 0.4 + i) * 1.2; isle.rotation.y = t * 0.05 + i; });
  }

  // ---------- Clouds ----------
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 8; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 3 + (i % 3); j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.5 + (j % 2) * 1.6, 10, 8), cloudMat);
      puff.position.set(j * 2.6 - 3, (j % 2) * 0.8, (j % 3) * 1.2 - 1);
      puff.scale.y = 0.6;
      cloud.add(puff);
    }
    const a = rng() * Math.PI * 2;
    const r = 60 + rng() * 160;
    cloud.position.set(Math.cos(a) * r, 34 + rng() * 22, Math.sin(a) * r);
    scene.add(cloud);
    const sp = 0.6 + rng() * 0.8;
    dynamic.push((t) => { cloud.position.x += Math.sin(t * 0.05) * 0.004 * sp * 60 * 0.016 * 60; cloud.position.x = ((cloud.position.x + 400) % 400) - 200; });
  }

  // ---------- Sparkles ----------
  const sparkGeo = new THREE.BufferGeometry();
  const N_SPARK = 160;
  const sparkPos = new Float32Array(N_SPARK * 3);
  for (let i = 0; i < N_SPARK; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * ISLAND_RADIUS;
    sparkPos[i * 3] = Math.cos(a) * r;
    sparkPos[i * 3 + 1] = groundHeight(Math.cos(a) * r, Math.sin(a) * r) + 0.5 + rng() * 3;
    sparkPos[i * 3 + 2] = Math.sin(a) * r;
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    color: 0xfff6c9, size: 0.16, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(sparks);
  dynamic.push((t) => { sparks.rotation.y = t * 0.05; sparks.material.opacity = 0.55 + 0.35 * Math.sin(t * 2.2); });

  // ---------- Shrines (one per catchable creature) ----------
  const shrineDefs = catchableCreatures();
  shrineDefs.forEach((def, i) => {
    const { x, z } = shrinePosition(i);
    const y = groundHeight(x, z);

    const shrine = new THREE.Group();
    shrine.position.set(x, y, z);

    // Stone circle
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.4, 28).rotateX(-Math.PI / 2),
      lambert(0xd8ccff)
    );
    ring.position.y = 0.05;
    shrine.add(ring);
    // Pillars
    for (let k = 0; k < 4; k++) {
      const pa = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(pa) * 3.0, pz = Math.sin(pa) * 3.0;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.4, 8), lambert(0xb9a8f2));
      pillar.position.set(px, 1.2, pz);
      shrine.add(pillar);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
        new THREE.MeshLambertMaterial({ color: def.colors.accent, emissive: def.colors.accent, emissiveIntensity: 0.9 }));
      orb.position.set(px, 2.6, pz);
      shrine.add(orb);
      obstacles.push({ x: x + px, z: z + pz, r: 0.4 });
    }
    obstacles.push({ x, z, r: SHRINE_CORE_RADIUS }); // don't walk through the shrine center

    // Creature floating above
    const { group: cg, update: cu } = buildCreatureMesh(def);
    cg.position.y = 2.1;
    shrine.add(cg);
    dynamic.push((t, dt) => cu(t, dt));

    // Name banner (sprite text)
    const label = makeTextSprite(`${def.emoji} ${def.name}`, def.colors.accent);
    label.position.y = 3.6;
    shrine.add(label);

    // Light pillar: makes the destination visible from across the island.
    const lightPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.4, 17, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: def.colors.accent, transparent: true, opacity: 0.15,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      })
    );
    lightPillar.position.y = 8.5;
    shrine.add(lightPillar);
    // Beacon arrow bobbing above the shrine.
    const beacon = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.1, 10),
      new THREE.MeshLambertMaterial({ color: def.colors.accent, emissive: def.colors.accent, emissiveIntensity: 0.9 })
    );
    beacon.rotation.x = Math.PI; // point down toward the shrine
    beacon.position.y = 6.4;
    shrine.add(beacon);
    const beaconBase = 6.4;
    dynamic.push((t) => {
      beacon.position.y = beaconBase + Math.sin(t * 2.4 + i) * 0.35;
      beacon.rotation.y = t * 1.2;
      lightPillar.material.opacity = 0.11 + 0.06 * Math.sin(t * 1.8 + i);
    });

    scene.add(shrine);
    shrines.push({ def, group: shrine, creatureGroup: cg, x, y, z, radius: 5.5 });
  });

  // ---------- Music-theory places: Chord Workshop, Harmony Hall, Circle of Fifths ----------
  const PLACE_STYLE = {
    workshop: { label: '🎹 Chord Workshop', roof: 0xff8fb3, accent: 0xffd166 },
    hall: { label: '🏛️ Harmony Hall', roof: 0x8e7bff, accent: 0x7ef0ff },
    circle: { label: '🔭 Circle of Fifths', roof: 0x6ee7a0, accent: 0xc98bff },
  };
  const places = [];
  for (const def of THEORY_PLACES) {
    const { x, z } = placePosition(def);
    const style = PLACE_STYLE[def.id];
    const g = new THREE.Group();
    g.position.set(x, groundHeight(x, z), z);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(def.coreR + 0.3, def.coreR + 0.5, 0.3, 20), lambert(0xf3ecff));
    floor.position.y = 0.15;
    g.add(floor);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.4, 8), lambert(0xe9e1ff));
      col.position.set(Math.cos(a) * def.coreR, 1.5, Math.sin(a) * def.coreR);
      g.add(col);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(def.coreR + 0.9, 1.8, 6), lambert(style.roof));
    roof.position.y = 3.6;
    g.add(roof);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45),
      new THREE.MeshLambertMaterial({ color: style.accent, emissive: style.accent, emissiveIntensity: 0.9 }));
    gem.position.y = 1.4;
    g.add(gem);
    const sign = makeTextSprite(style.label, style.accent);
    sign.position.y = 5.4;
    g.add(sign);
    dynamic.push((t) => { gem.rotation.y = t * 1.4; gem.position.y = 1.4 + Math.sin(t * 2 + x) * 0.15; });
    scene.add(g);
    obstacles.push({ x, z, r: def.coreR });
    places.push({ id: def.id, x, z, group: g, accent: style.accent });
  }

  // ---------- Central fountain ("Tonic home") ----------
  const fx = FOUNTAIN.x, fz = FOUNTAIN.z, fy = groundHeight(fx, fz);
  const fountain = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.7, 20), lambert(0xcfc4f5));
  basin.position.y = 0.35;
  const waterTop = new THREE.Mesh(new THREE.CircleGeometry(2.9, 20).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x7ec8ff, transparent: true, opacity: 0.85 }));
  waterTop.position.y = 0.72;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 2.2, 10), lambert(0xb9a8f2));
  pillar.position.y = 1.6;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.55),
    new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: 0xffd166, emissiveIntensity: 1.2 }));
  star.position.y = 3.0;
  fountain.add(basin, waterTop, pillar, star);
  fountain.position.set(fx, fy, fz);
  scene.add(fountain);
  obstacles.push({ x: fx, z: fz, r: FOUNTAIN.r });
  dynamic.push((t) => {
    star.rotation.y = t * 1.5;
    star.position.y = 3.0 + Math.sin(t * 2) * 0.15;
    waterTop.position.y = 0.72 + Math.sin(t * 1.7) * 0.03;
  });

  // ---------- Home plot (building area) ----------
  const plot = { ...PLOT };
  const plotY = groundHeight(plot.x, plot.z);
  const fenceMat = lambert(0xffe9a8);
  const fence = new THREE.Group();
  const mkPost = (x, z) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.18), fenceMat);
    p.position.set(x, groundHeight(x, z) + 0.5, z);
    fence.add(p);
  };
  for (let x = plot.x - plot.w / 2; x <= plot.x + plot.w / 2 + 0.01; x += 2) { mkPost(x, plot.z - plot.d / 2); mkPost(x, plot.z + plot.d / 2); }
  for (let z = plot.z - plot.d / 2; z <= plot.z + plot.d / 2 + 0.01; z += 2) { mkPost(plot.x - plot.w / 2, z); mkPost(plot.x + plot.w / 2, z); }
  const sign = makeTextSprite('🏠 Home Plot', 0xffd166);
  sign.position.set(plot.x, groundHeight(plot.x, plot.z - plot.d / 2) + 1.6, plot.z - plot.d / 2);
  fence.add(sign);
  scene.add(fence);

  // ---------- Glowing trails from the fountain to each shrine and the Home Plot ----------
  // Each stone sits on a soft coloured glow so the trail reads from a distance.
  const stoneGeo = new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2);
  const stoneMat = lambert(0xf3ecff);
  const trailGeo = new THREE.CircleGeometry(0.95, 12).rotateX(-Math.PI / 2);
  const hidden = [{ x: fx, z: fz, r: FOUNTAIN.r }, ...shrines.map((s) => ({ x: s.x, z: s.z, r: SHRINE_CORE_RADIUS })),
    ...places.map((p) => ({ x: p.x, z: p.z, r: 2.6 }))];
  const trailTargets = [
    ...shrines.map((s) => ({ x: s.x, z: s.z, color: s.def.colors.accent })),
    { x: PLOT_ENTRANCE.x, z: PLOT_ENTRANCE.z, color: 0xffd166 },
    ...places.map((p) => ({ x: p.x, z: p.z, color: p.accent })),
  ];
  trailTargets.forEach((target, ti) => {
    const trailMat = new THREE.MeshLambertMaterial({
      color: 0xfff6c9, emissive: target.color, emissiveIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: -1,
    });
    trailStones(target.x, target.z).forEach(({ x, z }, k) => {
      if (hidden.some((o) => Math.hypot(x - o.x, z - o.z) < o.r)) return; // under a basin or shrine
      const glow = new THREE.Mesh(trailGeo, trailMat);
      glow.position.set(x, groundHeight(x, z) + 0.035, z);
      scene.add(glow);
      const st = new THREE.Mesh(stoneGeo, stoneMat);
      st.position.set(x, groundHeight(x, z) + 0.06, z);
      st.scale.setScalar(0.7 + hash(k + 1, target.x) * 0.5);
      scene.add(st);
    });
  });

  function update(t, dt) {
    for (const fn of dynamic) fn(t, dt);
  }

  return { scene, terrain, obstacles, shrines, places, plot, nav, groundHeight, update, islandRadius: ISLAND_RADIUS };
}

function makeTextSprite(text, color = 0xffffff) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 52px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(6, 1.5, 1);
  return sprite;
}
