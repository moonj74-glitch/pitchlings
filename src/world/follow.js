// Pure geometry for things that walk with the player in the world: the guide
// who leads a new player to a first activity, and a befriended companion who
// trails behind. No THREE, no DOM — unit-tested in Node.
import { nodeById, route } from './paths.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// The first-time guide: Pentatonic ("Penta") fetches a new player from the
// plaza and leads them to its own easy game, Chorus of Echoes. The first
// success there (even a practice round) earns a small gift for the garden.
export const TUTORIAL = { node: 'st-chorus', activity: 'chorus', mode: 'chorus-echo', creature: 'pentatonic', gift: 10 };

// The points of a route between two nodes, following the paths.
export function routePoints(fromNode, toNode) {
  const r = route(fromNode, toNode);
  return r ? r.nodes.map((id) => ({ x: nodeById(id).x, z: nodeById(id).z })) : [];
}

export function lengthOf(points) {
  let n = 0;
  for (let i = 1; i < points.length; i++) n += dist(points[i - 1], points[i]);
  return n;
}

// The point `d` metres along a polyline (clamped), with its travel direction.
export function pointAt(points, d) {
  if (!points.length) return { x: 0, z: 0, dx: 0, dz: 1 };
  let left = Math.max(0, d);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const len = dist(a, b) || 1e-9;
    if (left <= len || i === points.length - 1) {
      const t = Math.min(1, left / len);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len };
    }
    left -= len;
  }
  const p = points[0];
  return { x: p.x, z: p.z, dx: 0, dz: 1 };
}

// How far along a polyline the closest point to p is, and how far p is from it.
export function progressAlong(points, p) {
  let best = { s: 0, off: Infinity };
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const abx = b.x - a.x, abz = b.z - a.z;
    const l2 = abx * abx + abz * abz || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2));
    const off = Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
    const len = Math.sqrt(l2);
    if (off < best.off) best = { s: acc + t * len, off };
    acc += len;
  }
  return best;
}

// Where the guide should stand: a few metres ahead of the player along the
// route. If the player wanders onto another path the guide waits where they
// left the route (it never runs off, and never walks backwards past them).
export const GUIDE_LEAD = 3.4;
export function guideTarget(points, playerPoint, lastGood = 0, lead = GUIDE_LEAD) {
  const total = lengthOf(points);
  const pr = progressAlong(points, playerPoint);
  const onRoute = pr.off <= 1.2;
  const good = onRoute ? Math.max(lastGood, pr.s) : lastGood;
  return { target: Math.min(total, good + lead), onRoute, good, arrived: onRoute && pr.s >= total - 0.6, total };
}

// A breadcrumb trail of where the player walked; the companion stands a fixed
// distance back along it, so it follows around corners instead of cutting them.
export function createTrail(maxLength = 8) {
  const pts = [];
  return {
    push(p) {
      const last = pts[pts.length - 1];
      if (last && dist(last, p) < 0.12) return;
      pts.push({ x: p.x, z: p.z });
      while (pts.length > 2 && lengthOf(pts) > maxLength) pts.shift();
    },
    // Point `d` metres back from the newest breadcrumb (clamped to the oldest).
    behind(d) {
      if (!pts.length) return null;
      let left = d;
      for (let i = pts.length - 1; i > 0; i--) {
        const a = pts[i], b = pts[i - 1];
        const len = dist(a, b);
        if (left <= len) { const t = left / (len || 1e-9); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; }
        left -= len;
      }
      return { ...pts[0] };
    },
    reset(p) { pts.length = 0; if (p) pts.push({ x: p.x, z: p.z }); },
    get length() { return lengthOf(pts); },
  };
}

// Which befriended creature walks with the player: their own choice if it is
// still a friend, otherwise the newest friend. Returns a species id or null.
export function companionFor(collection, chosen) {
  const friends = collection.filter((c) => c && typeof c.speciesId === 'string');
  if (!friends.length) return null;
  if (chosen && friends.some((c) => c.speciesId === chosen)) return chosen;
  return friends.reduce((best, c) => ((c.caughtAt ?? 0) >= (best.caughtAt ?? 0) ? c : best)).speciesId;
}

// The first sentence of a description, ending in exactly one full stop
// (station cards show one line of what an activity teaches).
export const firstSentence = (text) => `${String(text ?? '').split('. ')[0].replace(/[.\s]+$/, '')}.`;
