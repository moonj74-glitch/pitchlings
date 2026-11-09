// The illustrated world map: places, regions and the winding paths between
// them. Pure data + geometry (no DOM) — unit-tested in Node. The art layer
// draws from these coordinates, so moving a place moves its art and paths.
//
// Map units: a portrait storybook page 1000 wide × 1800 tall, y downward.
// The journey climbs from the Home Settlement at the bottom, through Pitch
// Grove (left) and Rhythm Valley (right), past the Chord Workshop and Harmony
// Hall, up to the Circle of Fifths Observatory on the peak.

export const MAP_W = 1000;
export const MAP_H = 1800;

export const REGIONS = {
  home: { name: 'Home Settlement', tint: '#ffd9a0' },
  grove: { name: 'Pitch Grove', tint: '#9be7b0' },
  valley: { name: 'Rhythm Valley', tint: '#8fd3ff' },
  meadow: { name: 'Chord Meadow', tint: '#ffc2d9' },
  heights: { name: 'Harmony Heights', tint: '#c9b8ff' },
  peak: { name: 'Starlight Peak', tint: '#b9c7ff' },
};

// kind: 'home' (settlement), 'habitat' (creature challenge), 'workshop',
// 'hall', 'circle' (music-theory activities). Habitat ids are creature ids.
export const PLACES = [
  { id: 'settlement', name: 'Home Settlement', region: 'home', kind: 'home', x: 500, y: 1585, icon: '🏡',
    blurb: 'Your own corner of the island. Decorate it with everything you earn.', action: '🔨 Decorate' },
  { id: 'arpeggio', name: 'Arpeggio’s Nest', region: 'grove', kind: 'habitat', creatureId: 'arpeggio', x: 185, y: 1355, icon: '🐉',
    blurb: 'Name the note you hear.', action: '▶ Play' },
  { id: 'fermata', name: 'Fermata’s Mossy Stone', region: 'grove', kind: 'habitat', creatureId: 'fermata', x: 380, y: 1150, icon: '🐢',
    blurb: 'Remember a note, then sing it back.', action: '▶ Play' },
  { id: 'legato', name: 'Legato’s Moon Pond', region: 'grove', kind: 'habitat', creatureId: 'legato', x: 175, y: 955, icon: '🦢',
    blurb: 'Hear a note and sing it back.', action: '▶ Play' },
  { id: 'staccato', name: 'Staccato’s Drum Hollow', region: 'valley', kind: 'habitat', creatureId: 'staccato', x: 800, y: 1200, icon: '🐸',
    blurb: 'Hear a rhythm, read it, tap it back.', action: '▶ Play' },
  { id: 'workshop', name: 'Chord Workshop', region: 'meadow', kind: 'workshop', x: 255, y: 680, icon: '🎹',
    blurb: 'Change one note and hear one chord turn into another.', action: '▶ Open the workshop' },
  { id: 'hall', name: 'Harmony Hall', region: 'heights', kind: 'hall', x: 755, y: 600, icon: '🏛️',
    blurb: 'Roman numerals, progressions and inversions.', action: '▶ Enter the hall' },
  { id: 'observatory', name: 'Circle of Fifths Observatory', region: 'peak', kind: 'circle', x: 500, y: 255, icon: '🔭',
    blurb: 'Keys, key signatures and how they connect.', action: '▶ Look through the telescope' },
];
export const HOME_PLACE = 'settlement';
export const placeById = (id) => PLACES.find((p) => p.id === id) ?? null;

// Paths: [from, to, bend]. bend > 0 swings the path one way, < 0 the other.
export const EDGES = [
  ['settlement', 'arpeggio', 0.22],
  ['settlement', 'staccato', -0.2],
  ['arpeggio', 'fermata', -0.38],
  ['fermata', 'legato', 0.38],
  ['fermata', 'staccato', 0.2],
  ['legato', 'workshop', -0.3],
  ['staccato', 'hall', 0.2],
  ['workshop', 'hall', -0.17],
  ['workshop', 'observatory', 0.22],
  ['hall', 'observatory', -0.22],
];

// Saves from the 3D-island versions stored a trail-stop id; map them here.
const LEGACY_LOCATION = {
  plaza: 'settlement', plot: 'settlement', circle: 'observatory',
  'shrine-0': 'arpeggio', 'shrine-1': 'staccato', 'shrine-2': 'legato', 'shrine-3': 'fermata',
};
export function migrateLocation(id) {
  if (placeById(id)) return id;
  return LEGACY_LOCATION[id] ?? HOME_PLACE;
}

// ---------------- geometry ----------------
// Each path is a cubic Bézier: control points pushed sideways by `bend`, so
// paths wind like footpaths instead of running straight.
export function edgeCurve([fromId, toId, bend]) {
  const a = placeById(fromId), b = placeById(toId);
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const px = -dy / len, py = dx / len; // unit perpendicular
  const s = bend * len;
  return {
    from: fromId, to: toId,
    p0: { x: a.x, y: a.y },
    p1: { x: a.x + dx / 3 + px * s, y: a.y + dy / 3 + py * s },
    p2: { x: a.x + (2 * dx) / 3 - px * s * 0.6, y: a.y + (2 * dy) / 3 - py * s * 0.6 },
    p3: { x: b.x, y: b.y },
  };
}

export function bezierPoint(c, t) {
  const u = 1 - t;
  return {
    x: u * u * u * c.p0.x + 3 * u * u * t * c.p1.x + 3 * u * t * t * c.p2.x + t * t * t * c.p3.x,
    y: u * u * u * c.p0.y + 3 * u * u * t * c.p1.y + 3 * u * t * t * c.p2.y + t * t * t * c.p3.y,
  };
}

export const curvePathD = (c) => `M${c.p0.x.toFixed(1)} ${c.p0.y.toFixed(1)} C${c.p1.x.toFixed(1)} ${c.p1.y.toFixed(1)} ${c.p2.x.toFixed(1)} ${c.p2.y.toFixed(1)} ${c.p3.x.toFixed(1)} ${c.p3.y.toFixed(1)}`;

// Sample a curve into a polyline (from → to).
export function sampleCurve(c, n = 32) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(bezierPoint(c, i / n));
  return pts;
}

const polyLength = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

export const CURVES = EDGES.map(edgeCurve);

// Shortest path along the map paths. Returns the sequence of place ids and
// the walkable polyline (sampled along each winding path, in travel order).
export function findRoute(fromId, toId) {
  if (!placeById(fromId) || !placeById(toId)) return null;
  if (fromId === toId) { const p = placeById(fromId); return { places: [fromId], points: [{ x: p.x, y: p.y }], length: 0 }; }
  const lens = CURVES.map((c) => polyLength(sampleCurve(c, 24)));
  const dist = new Map(PLACES.map((p) => [p.id, Infinity]));
  const prev = new Map();
  const done = new Set();
  dist.set(fromId, 0);
  while (done.size < PLACES.length) {
    let u = null;
    for (const [id, d] of dist) if (!done.has(id) && d < Infinity && (u === null || d < dist.get(u))) u = id;
    if (u === null || u === toId) break;
    done.add(u);
    CURVES.forEach((c, i) => {
      const v = c.from === u ? c.to : c.to === u ? c.from : null;
      if (!v || done.has(v)) return;
      const nd = dist.get(u) + lens[i];
      if (nd < dist.get(v)) { dist.set(v, nd); prev.set(v, { from: u, curve: i }); }
    });
  }
  if (dist.get(toId) === Infinity) return null;
  const steps = [];
  for (let v = toId; v !== fromId; v = prev.get(v).from) steps.unshift({ ...prev.get(v), to: v });
  const points = [];
  for (const s of steps) {
    const c = CURVES[s.curve];
    let seg = sampleCurve(c, 32);
    if (c.from !== s.from) seg = seg.reverse();
    points.push(...(points.length ? seg.slice(1) : seg));
  }
  return { places: [fromId, ...steps.map((s) => s.to)], points, length: polyLength(points) };
}

// Point a fraction t (0..1) of the way along a route polyline, plus heading.
export function pointAlong(points, t) {
  if (points.length === 1) return { ...points[0], angle: 0 };
  const total = polyLength(points);
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (target <= seg || i === points.length - 1) {
      const k = seg ? Math.min(1, target / seg) : 1;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    target -= seg;
  }
  return { ...points[points.length - 1], angle: 0 };
}

// Short, optional travel: a brisk pace with a ceiling so long trips stay quick.
export const travelSeconds = (length) => Math.min(2.2, Math.max(0.6, length / 900));

// Distance from a point to the nearest path (for keeping scenery off paths).
export function distanceToPaths(x, y, samples = 24) {
  let best = Infinity;
  for (const c of CURVES) {
    const pts = sampleCurve(c, samples);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const abx = b.x - a.x, aby = b.y - a.y;
      const L = abx * abx + aby * aby;
      const t = L ? Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / L)) : 0;
      best = Math.min(best, Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t)));
    }
  }
  return best;
}
