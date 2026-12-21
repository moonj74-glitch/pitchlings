// The walkable music world: a compact network of path corridors. Pure (no
// THREE, no DOM) so movement rules are unit-tested in Node.
//
// Coordinates are metres; -z is "up" on screen (north), +x is right (east).
// Movement is constrained to the paths: the avatar is always on an edge
// between two nodes. Junctions have at most four exits, and where two exits
// match the player's direction about equally the avatar stops and the game
// shows the choices instead of guessing.
import { ACTIVITIES, activityById, ZONES } from '../park/catalog.js';

// kind: 'junction' (a choice point), 'station' (an activity), 'bend' (a curve).
const N = (id, x, z, extra = {}) => ({ id, x, z, kind: 'bend', ...extra });

export const NODES = [
  N('plaza', 0, 0, { kind: 'junction', zone: 'settlement', label: 'Tonic Plaza' }),
  N('st-bandstand', 0, 5, { kind: 'station', zone: 'settlement', activity: 'bandstand' }),
  N('garden', 0, 12, { kind: 'station', zone: 'settlement', activity: 'garden', side: -1 }), // platform beside the plot
  N('west-fork', -11, 0, { kind: 'junction', zone: 'pitch-grove', label: 'West Fork' }),
  N('east-fork', 11, 0, { kind: 'junction', zone: 'rhythm-valley', label: 'East Fork' }),
  N('north-gate', 0, -10, { zone: 'harmony-highlands', label: 'Harmony Gate' }),
  // Pitch Grove: a junction with a north branch and a west branch.
  N('grove', -19, -8, { kind: 'junction', zone: 'pitch-grove', label: 'Pitch Grove' }),
  N('st-note-names', -19, -14, { kind: 'station', zone: 'pitch-grove', activity: 'note-names' }),
  N('st-starfall', -21, -20, { kind: 'station', zone: 'pitch-grove', activity: 'starfall' }),
  N('st-tuning-garden', -25, -25, { kind: 'station', zone: 'pitch-grove', activity: 'tuning-garden' }),
  N('st-chorus', -25, -8, { kind: 'station', zone: 'pitch-grove', activity: 'chorus' }),
  N('st-sing-back', -31, -9, { kind: 'station', zone: 'pitch-grove', activity: 'sing-back' }),
  N('st-sing-memory', -37, -12, { kind: 'station', zone: 'pitch-grove', activity: 'sing-memory' }),
  // Directive M stations, east and south of the Grove junction (keeps every
  // exit in its own screen direction and each walk under 50 m from the plaza).
  N('st-interval-ladder', -13, -8, { kind: 'station', zone: 'pitch-grove', activity: 'interval-ladder' }),
  N('st-vocal-technique', -13, -16, { kind: 'station', zone: 'pitch-grove', activity: 'vocal-technique' }),
  // Rhythm Valley mirrors it on the east.
  N('valley', 19, -8, { kind: 'junction', zone: 'rhythm-valley', label: 'Rhythm Valley' }),
  N('st-tap-back', 19, -14, { kind: 'station', zone: 'rhythm-valley', activity: 'tap-back' }),
  N('st-tempo', 21, -20, { kind: 'station', zone: 'rhythm-valley', activity: 'tempo' }),
  N('st-meter', 25, -25, { kind: 'station', zone: 'rhythm-valley', activity: 'meter' }),
  N('st-offbeat', 25, -8, { kind: 'station', zone: 'rhythm-valley', activity: 'offbeat' }),
  N('st-pickup', 31, -9, { kind: 'station', zone: 'rhythm-valley', activity: 'pickup' }),
  N('st-polyrhythm', 37, -12, { kind: 'station', zone: 'rhythm-valley', activity: 'polyrhythm' }),
  // Harmony Highlands, through the gate to the north.
  N('highlands', 0, -17, { kind: 'junction', zone: 'harmony-highlands', label: 'Harmony Highlands' }),
  N('st-workshop', -6, -21, { kind: 'station', zone: 'harmony-highlands', activity: 'workshop' }),
  N('st-hall', -9, -27, { kind: 'station', zone: 'harmony-highlands', activity: 'hall' }),
  N('st-homecoming', 6, -21, { kind: 'station', zone: 'harmony-highlands', activity: 'homecoming' }),
  N('st-circle', 9, -27, { kind: 'station', zone: 'harmony-highlands', activity: 'circle' }),
  // Scale Caverns (south-west) and Composition Kingdom (south-east).
  N('st-crystal-stairs', -17, 7, { kind: 'station', zone: 'scale-caverns', activity: 'crystal-stairs' }),
  N('st-mode-lanterns', -23, 12, { kind: 'station', zone: 'scale-caverns', activity: 'mode-lanterns' }),
  N('st-composer', 17, 7, { kind: 'station', zone: 'composition-kingdom', activity: 'composer' }),
  N('st-dynamics', 23, 12, { kind: 'station', zone: 'composition-kingdom', activity: 'dynamics' }),
];

export const EDGES = [
  ['plaza', 'st-bandstand'], ['st-bandstand', 'garden'], ['plaza', 'west-fork'], ['plaza', 'east-fork'], ['plaza', 'north-gate'],
  ['north-gate', 'highlands'],
  ['west-fork', 'grove'], ['west-fork', 'st-crystal-stairs'], ['st-crystal-stairs', 'st-mode-lanterns'],
  ['grove', 'st-note-names'], ['st-note-names', 'st-starfall'], ['st-starfall', 'st-tuning-garden'],
  ['grove', 'st-chorus'], ['st-chorus', 'st-sing-back'], ['st-sing-back', 'st-sing-memory'],
  ['grove', 'st-interval-ladder'], ['st-interval-ladder', 'st-vocal-technique'],
  ['east-fork', 'valley'], ['east-fork', 'st-composer'], ['st-composer', 'st-dynamics'],
  ['valley', 'st-tap-back'], ['st-tap-back', 'st-tempo'], ['st-tempo', 'st-meter'],
  ['valley', 'st-offbeat'], ['st-offbeat', 'st-pickup'], ['st-pickup', 'st-polyrhythm'],
  ['highlands', 'st-workshop'], ['st-workshop', 'st-hall'],
  ['highlands', 'st-homecoming'], ['st-homecoming', 'st-circle'],
];

// The 3D garden plot (7 × 7 cells) east of the path from the bandstand to the garden station.
export const GARDEN_PLOT = { x0: 5.2, z0: 7, cell: 1.25, cells: 7 };
export const PATH_WIDTH = 2.4;
export const WALK_SPEED = 7;       // m/s
export const STATION_REACH = 1.3;  // stand this close to a station's node to use it
const AMBIGUOUS = 0.18;            // two exits within this alignment => ask
const MIN_ALIGN = 0.35;            // input must roughly point along a path

const byId = new Map(NODES.map((n) => [n.id, n]));
export const nodeById = (id) => byId.get(id) ?? null;
const adj = new Map(NODES.map((n) => [n.id, []]));
for (const [a, b] of EDGES) { adj.get(a).push(b); adj.get(b).push(a); }
export const neighbours = (id) => adj.get(id) ?? [];
export const degree = (id) => neighbours(id).length;
export const stationNodes = () => NODES.filter((n) => n.kind === 'station');
export const stationFor = (activityId) => NODES.find((n) => n.activity === activityId) ?? null;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const edgeLength = (a, b) => dist(nodeById(a), nodeById(b));

export function unitDir(a, b) {
  const A = nodeById(a), B = nodeById(b);
  const d = dist(A, B) || 1;
  return { x: (B.x - A.x) / d, z: (B.z - A.z) / d };
}

// A position is { a, b, t }: on the edge from a to b, t in [0, 1]. At a node
// when t === 0 (node a).
export const atNode = (id) => ({ a: id, b: neighbours(id)[0], t: 0 });
export function pointOf(pos) {
  const A = nodeById(pos.a), B = nodeById(pos.b);
  return { x: A.x + (B.x - A.x) * pos.t, z: A.z + (B.z - A.z) * pos.t };
}
export function nodeAt(pos, eps = 1e-6) {
  if (pos.t <= eps) return pos.a;
  if (pos.t >= 1 - eps) return pos.b;
  return null;
}

// The exits from a node ranked by how well they match a direction.
export function rankExits(nodeId, dir) {
  return neighbours(nodeId)
    .map((to) => { const u = unitDir(nodeId, to); return { to, align: u.x * dir.x + u.z * dir.z }; })
    .sort((p, q) => q.align - p.align);
}

// Which exit does this input choose at a node? Returns { to } or
// { stop: 'ambiguous', options } or { stop: 'none' }. A degree-2 bend or
// station passes straight through in the direction of travel.
export function chooseExit(nodeId, dir, cameFrom = null) {
  const ranked = rankExits(nodeId, dir);
  if (!ranked.length) return { stop: 'none' };
  const ahead = ranked.filter((r) => r.to !== cameFrom);
  const node = nodeById(nodeId);
  if (cameFrom && node.kind !== 'junction' && ahead.length === 1 && ranked[0].to !== cameFrom) return { to: ahead[0].to };
  const best = ranked[0];
  if (best.align < MIN_ALIGN) return { stop: 'none' };
  const second = ranked[1];
  if (second && second.align >= MIN_ALIGN && best.align - second.align < AMBIGUOUS) {
    return { stop: 'ambiguous', options: ranked.filter((r) => r.align >= MIN_ALIGN).map((r) => r.to) };
  }
  return { to: best.to };
}

// A stride that ends this close (in metres) to a node has arrived there. Without it, a stride landing
// exactly on a station (slow devices take equal strides every frame) counted as passing through it.
const LANDING = 0.02;

// Move along the paths by up to `distance` metres following direction `dir`
// (a unit-ish world vector from the joystick or keys). Returns
// { pos, moved, stoppedAt: nodeId|null, reason }.
export function step(pos, dir, distance) {
  let p = { ...pos };
  let left = distance;
  let moved = 0;
  const mag = Math.hypot(dir.x, dir.z);
  if (mag < 0.2 || distance <= 0) return { pos: p, moved: 0, stoppedAt: nodeAt(p), reason: 'idle' };
  const d = { x: dir.x / mag, z: dir.z / mag };
  let guard = 0;
  let cameFrom = null;
  while (left > 1e-6 && guard++ < 12) {
    const here = nodeAt(p);
    if (here) {
      const choice = chooseExit(here, d, cameFrom);
      if (!choice.to) return { pos: { a: here, b: neighbours(here)[0], t: 0 }, moved, stoppedAt: here, reason: choice.stop, options: choice.options };
      p = { a: here, b: choice.to, t: 0 };
    }
    const u = unitDir(p.a, p.b);
    const along = u.x * d.x + u.z * d.z;
    if (Math.abs(along) < MIN_ALIGN) return { pos: p, moved, stoppedAt: nodeAt(p), reason: 'sideways' };
    const len = edgeLength(p.a, p.b);
    if (along > 0) {
      const room = (1 - p.t) * len;
      if (left < room - LANDING) { p.t += left / len; moved += left; left = 0; } else {
        moved += room; left = Math.max(0, left - room); cameFrom = p.a; p = { a: p.b, b: p.a, t: 0 };
        if (nodeById(p.a).kind === 'station') return { pos: p, moved, stoppedAt: p.a, reason: 'station' };
      }
    } else {
      const room = p.t * len;
      if (left < room - LANDING) { p.t -= left / len; moved += left; left = 0; } else {
        moved += room; left = Math.max(0, left - room); cameFrom = p.b; p = { a: p.a, b: p.b, t: 0 };
        if (nodeById(p.a).kind === 'station') return { pos: p, moved, stoppedAt: p.a, reason: 'station' };
      }
    }
  }
  return { pos: p, moved, stoppedAt: nodeAt(p), reason: 'moving' };
}

// Shortest path between nodes (Dijkstra) — for assisted walking.
export function route(from, to) {
  if (!byId.has(from) || !byId.has(to)) return null;
  const distTo = new Map([[from, 0]]);
  const prev = new Map();
  const open = new Set([from]);
  while (open.size) {
    let cur = null;
    for (const n of open) if (cur == null || distTo.get(n) < distTo.get(cur)) cur = n;
    open.delete(cur);
    if (cur === to) break;
    for (const nb of neighbours(cur)) {
      const nd = distTo.get(cur) + edgeLength(cur, nb);
      if (nd < (distTo.get(nb) ?? Infinity)) { distTo.set(nb, nd); prev.set(nb, cur); open.add(nb); }
    }
  }
  if (!distTo.has(to)) return null;
  const out = [to];
  while (out[0] !== from) out.unshift(prev.get(out[0]));
  return { nodes: out, length: distTo.get(to) };
}

// The node nearest a point (for taps on the ground, and restoring a position).
export function nearestNode(x, z, filter = () => true) {
  let best = null;
  let bd = Infinity;
  for (const n of NODES) {
    if (!filter(n)) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd) { bd = d; best = n; }
  }
  return { node: best, distance: bd };
}

// Where each exit leads: the zone or station you reach first going that way.
export function exitLabel(from, to) {
  let prev = from;
  let cur = to;
  for (let i = 0; i < 12; i++) {
    const n = nodeById(cur);
    if (n.kind === 'junction' && n.id !== from) return n.label;
    if (n.kind === 'station') {
      const zone = ZONES.find((z) => z.id === n.zone);
      if (nodeById(from).zone !== n.zone || nodeById(from).kind === 'junction') {
        const a = activityById(n.activity);
        return nodeById(from).zone === n.zone ? a.title : zone?.name ?? a.title;
      }
      return activityById(n.activity).title;
    }
    const next = neighbours(cur).find((x) => x !== prev);
    if (!next) return n.label ?? '';
    prev = cur;
    cur = next;
  }
  return '';
}

// Saved positions: the node the avatar last stood at. Older saves only know a
// zone; start them at that zone's junction.
const ZONE_START = {
  settlement: 'plaza', 'pitch-grove': 'grove', 'rhythm-valley': 'valley', 'harmony-highlands': 'highlands',
  'scale-caverns': 'west-fork', 'composition-kingdom': 'east-fork',
};
export function startNode(savedNode, zoneId) {
  if (typeof savedNode === 'string' && byId.has(savedNode)) return savedNode;
  return ZONE_START[zoneId] ?? 'plaza';
}

export function validateWorld() {
  const problems = [];
  for (const a of ACTIVITIES) if (!stationFor(a.id)) problems.push(`no station for ${a.id}`);
  for (const n of NODES) {
    if (!neighbours(n.id).length) problems.push(`${n.id} unconnected`);
    if (n.kind === 'junction' && degree(n.id) > 4) problems.push(`${n.id} has too many exits`);
  }
  for (const [a, b] of EDGES) if (!byId.has(a) || !byId.has(b)) problems.push(`bad edge ${a}-${b}`);
  const r = NODES.every((n) => route('plaza', n.id));
  if (!r) problems.push('not all nodes reachable');
  return problems;
}
