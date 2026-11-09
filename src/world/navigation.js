// Trail navigation: the island's fixed layout (fountain hub, shrines, Home
// Plot), the stepping-stone trails between them, and route planning that
// prefers those trails. Pure module (no THREE / DOM) — unit-testable in Node.
//
// Travel is deliberately simple and predictable: trails radiate from the
// fountain to each shrine and to the Home Plot; a ring around the fountain
// joins them. A walk to anywhere goes straight when nothing is in the way and
// otherwise follows the trails. Trees and rocks are kept off trail corridors.

export const FOUNTAIN = { x: 0, z: 0, r: 3.8 };
export const SHRINE_RING_RADIUS = 26;
export const SHRINE_ANGLES = [-0.5, Math.PI / 2 - 0.5, Math.PI - 0.5, -Math.PI / 2 - 0.5];
export const SHRINE_CORE_RADIUS = 3.2;   // obstacle at the shrine centre
export const PLOT = { x: -18, z: 20, w: 16, d: 14 };
export const PLAYER_RADIUS = 0.55;
export const TRAIL_STEPS = 14;
export const TRAIL_CLEARANCE = 1.7;      // kept free of trees/rocks either side of a trail
const RING_RADIUS = FOUNTAIN.r + 1.9;
const SHRINE_APPROACH = SHRINE_CORE_RADIUS + 1.25; // inside the 5.5 m interaction radius

// The music-theory places, each at the end of its own trail from the
// fountain, in the gaps between the shrine trails.
export const THEORY_PLACES = [
  { id: 'workshop', angle: 0.29, radius: 19.5, coreR: 2.3 },   // Chord Workshop
  { id: 'circle', angle: -1.29, radius: 19.5, coreR: 2.3 },    // Circle of Fifths
  { id: 'hall', angle: 1.68, radius: 19.5, coreR: 2.3 },       // Harmony Hall
];
const PLACE_APPROACH = 2.3 + 1.4;
export function placePosition(place) {
  return { x: Math.cos(place.angle) * place.radius, z: Math.sin(place.angle) * place.radius };
}

export function shrinePosition(i) {
  const a = SHRINE_ANGLES[i] ?? i * (Math.PI / 2);
  return { x: Math.cos(a) * SHRINE_RING_RADIUS, z: Math.sin(a) * SHRINE_RING_RADIUS };
}

// Where the Home Plot trail ends: just inside the plot, on the fountain side,
// well away from the nearby shrine so arriving does not offer its challenge.
export const PLOT_ENTRANCE = { x: PLOT.x + PLOT.w / 2 - 3.5, z: PLOT.z - PLOT.d / 2 + 3 };

export function inPlot(x, z, margin = 0.6) {
  return Math.abs(x - PLOT.x) <= PLOT.w / 2 - margin && Math.abs(z - PLOT.z) <= PLOT.d / 2 - margin;
}

// The stepping-stone positions between the fountain and a destination (the
// same wobble the world draws, so stones and route nodes coincide).
export function trailStones(tx, tz, steps = TRAIL_STEPS) {
  const out = [];
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    out.push({
      x: FOUNTAIN.x + (tx - FOUNTAIN.x) * t + Math.sin(k * 3.3) * 1.2,
      z: FOUNTAIN.z + (tz - FOUNTAIN.z) * t + Math.cos(k * 2.7) * 1.2,
    });
  }
  return out;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Distance from point p to segment ab.
export function pointSegmentDistance(p, a, b) {
  const abx = b.x - a.x, abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2)) : 0;
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

export function segmentClear(a, b, obstacles, pad = PLAYER_RADIUS) {
  for (const o of obstacles) {
    if (pointSegmentDistance(o, a, b) < o.r + pad - 0.02) return false;
  }
  return true;
}

// Build the trail network. Returns nodes, adjacency and named destinations:
// shrine-<i>, plot, fountain. `shrines` is a list of { x, z } (defaults to the
// standard layout for `shrineCount`).
export function buildTrailGraph({ shrineCount = 4, shrines = null } = {}) {
  const S = shrines ?? Array.from({ length: shrineCount }, (_, i) => shrinePosition(i));
  const nodes = [];
  const adj = [];
  const add = (p, tag = null) => { nodes.push({ x: p.x, z: p.z, tag }); adj.push([]); return nodes.length - 1; };
  const link = (a, b) => { const w = dist(nodes[a], nodes[b]); adj[a].push([b, w]); adj[b].push([a, w]); };
  const destinations = {};
  const ring = []; // [angle, nodeId]
  const places = THEORY_PLACES.map((p) => ({ ...p, ...placePosition(p) }));
  const keepOut = [{ ...FOUNTAIN, r: FOUNTAIN.r + 0.9 }, ...S.map((s) => ({ x: s.x, z: s.z, r: SHRINE_CORE_RADIUS + 0.9 })),
    ...places.map((p) => ({ x: p.x, z: p.z, r: p.coreR + 0.9 }))];
  const usable = (p) => keepOut.every((o) => dist(p, o) > o.r);

  const trail = (target, endPoint, name) => {
    const ang = Math.atan2(target.z - FOUNTAIN.z, target.x - FOUNTAIN.x);
    const start = add({ x: FOUNTAIN.x + Math.cos(ang) * RING_RADIUS, z: FOUNTAIN.z + Math.sin(ang) * RING_RADIUS }, `${name}:start`);
    ring.push([ang, start]);
    let prev = start;
    for (const st of trailStones(target.x, target.z)) {
      if (!usable(st)) continue; // stones under the fountain basin / shrine centre
      const id = add(st);
      link(prev, id);
      prev = id;
    }
    const end = add(endPoint, name);
    link(prev, end);
    destinations[name] = end;
  };

  S.forEach((s, i) => {
    const d = Math.hypot(s.x - FOUNTAIN.x, s.z - FOUNTAIN.z) || 1;
    const ux = (s.x - FOUNTAIN.x) / d, uz = (s.z - FOUNTAIN.z) / d;
    trail(s, { x: s.x - ux * SHRINE_APPROACH, z: s.z - uz * SHRINE_APPROACH }, `shrine-${i}`);
  });
  trail(PLOT_ENTRANCE, PLOT_ENTRANCE, 'plot');
  for (const p of places) {
    const d = Math.hypot(p.x, p.z);
    trail(p, { x: p.x - (p.x / d) * PLACE_APPROACH, z: p.z - (p.z / d) * PLACE_APPROACH }, p.id);
  }

  // Ring path around the fountain joining every trail start.
  for (let k = 0; k < 12; k++) {
    const a = -Math.PI + (k / 12) * Math.PI * 2;
    ring.push([a, add({ x: FOUNTAIN.x + Math.cos(a) * RING_RADIUS, z: FOUNTAIN.z + Math.sin(a) * RING_RADIUS })]);
  }
  ring.sort((p, q) => p[0] - q[0]);
  for (let k = 0; k < ring.length; k++) link(ring[k][1], ring[(k + 1) % ring.length][1]);
  destinations.fountain = ring[0][1];
  // Tonic Plaza: the hub stop on the camera side (south, +z) of the fountain.
  destinations.plaza = ring.reduce((best, r) => (Math.abs(r[0] - Math.PI / 2) < Math.abs(best[0] - Math.PI / 2) ? r : best))[1];

  // Every trail polyline (for keeping vegetation off the trails).
  const segments = [];
  for (let a = 0; a < adj.length; a++) for (const [b] of adj[a]) if (a < b) segments.push([nodes[a], nodes[b]]);
  return { nodes, adj, destinations, segments, shrines: S, places };
}

// True when a circle at (x, z) with radius r would sit on a trail corridor.
export function onTrailCorridor(graph, x, z, r = 0, clearance = TRAIL_CLEARANCE) {
  const p = { x, z };
  return graph.segments.some(([a, b]) => pointSegmentDistance(p, a, b) < r + clearance);
}

function dijkstra(adj, sources, targets) {
  const n = adj.length;
  const best = new Float64Array(n + 1).fill(Infinity);
  const prev = new Int32Array(n + 1).fill(-1);
  const done = new Uint8Array(n + 1);
  const END = n;
  for (const [id, w] of sources) if (w < best[id]) { best[id] = w; prev[id] = -2; }
  for (;;) {
    let u = -1;
    for (let i = 0; i <= n; i++) if (!done[i] && best[i] < Infinity && (u < 0 || best[i] < best[u])) u = i;
    if (u < 0 || u === END) break;
    done[u] = 1;
    const out = u < n ? adj[u] : [];
    for (const [v, w] of out) if (best[u] + w < best[v]) { best[v] = best[u] + w; prev[v] = u; }
    const tw = targets.get(u);
    if (tw != null && best[u] + tw < best[END]) { best[END] = best[u] + tw; prev[END] = u; }
  }
  if (best[END] === Infinity) return null;
  const path = [];
  for (let u = prev[END]; u >= 0; u = prev[u]) path.push(u);
  return path.reverse();
}

// Plan a walk from `from` to `to` ({ x, z }). Returns the list of points to
// walk through (ending at `to`) and whether the trails were used.
export function planRoute(graph, from, to, obstacles, { reach = 16 } = {}) {
  if (segmentClear(from, to, obstacles)) return { points: [{ x: to.x, z: to.z }], viaTrail: false };
  // Join the trail network nearby first; widen the search when far off-trail.
  let path = null;
  for (const r of [reach, reach * 3, Infinity]) {
    const sources = [];
    const targets = new Map();
    graph.nodes.forEach((nd, id) => {
      const a = dist(from, nd), b = dist(nd, to);
      if (a <= r && segmentClear(from, nd, obstacles)) sources.push([id, a * 1.3]);
      if (b <= r && segmentClear(nd, to, obstacles)) targets.set(id, b * 1.3);
    });
    path = dijkstra(graph.adj, sources, targets);
    if (path) break;
  }
  if (!path) return { points: [{ x: to.x, z: to.z }], viaTrail: false };
  const pts = [...path.map((id) => ({ x: graph.nodes[id].x, z: graph.nodes[id].z })), { x: to.x, z: to.z }];
  // Smooth: skip ahead to the farthest point still reachable in a straight line.
  const out = [];
  let cur = from;
  let i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !segmentClear(cur, pts[j], obstacles)) j--;
    out.push(pts[j]);
    cur = pts[j];
    i = j + 1;
  }
  return { points: out, viaTrail: true };
}

// Named destination for the travel menu.
export function destinationPoint(graph, name) {
  const id = graph.destinations[name];
  return id == null ? null : { x: graph.nodes[id].x, z: graph.nodes[id].z };
}

// Guided travel: the route to a named stop strictly along the trails (no
// shortcuts across the grass). From the current position the walk joins the
// nearest trail point, then follows the trail graph. Points are thinned only
// where the walk stays on the trail corridor.
export function trailRoute(graph, from, toName, { corridor = 1.0 } = {}) {
  const dest = graph.destinations[toName];
  if (dest == null) return null;
  const sources = [];
  graph.nodes.forEach((nd, id) => {
    const d = dist(from, nd);
    if (d < 6) sources.push([id, d * 3]);
  });
  if (!sources.length) {
    let best = 0;
    graph.nodes.forEach((nd, id) => { if (dist(from, nd) < dist(from, graph.nodes[best])) best = id; });
    sources.push([best, 0]);
  }
  const path = dijkstra(graph.adj, sources, new Map([[dest, 0]]));
  if (!path) return null;
  const pts = path.map((id) => ({ x: graph.nodes[id].x, z: graph.nodes[id].z }));
  const out = [];
  let i = 0;
  let cur = from;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 3);
    for (; j > i; j--) {
      const a = cur, b = pts[j];
      if (pts.slice(i, j).every((p) => pointSegmentDistance(p, a, b) <= corridor)) break;
    }
    out.push(pts[j]);
    cur = pts[j];
    i = j + 1;
  }
  return out;
}

// The stop nearest to a world point (for "tap a place in the scene").
export function nearestStop(graph, names, point, maxDist = Infinity) {
  let best = null, bd = maxDist;
  for (const n of names) {
    const p = destinationPoint(graph, n);
    if (!p) continue;
    const d = dist(p, point);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
