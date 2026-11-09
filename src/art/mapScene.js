// Composes the illustrated world map as one SVG string (presentation only).
// Layers, back to front: sky and stars, mountains, sea, island, region
// glows, river and falls, paths and bridges, scenery, landmarks, creatures,
// atmosphere. Scenery is placed by a seeded RNG, kept off paths, water and
// landmarks, so the page looks hand-made but is the same every time.
import { makeRng } from '../core/rng.js';
import { MAP_W, MAP_H, PLACES, CURVES, REGIONS, curvePathD, sampleCurve, distanceToPaths } from '../map/places.js';
import { creatureSvg } from './creatures.js';
import * as LM from './landmarks.js';

const f = (n) => n.toFixed(1);

// ---------------- island shape ----------------
// Half-width of the island at height y (centre x = 500), with gentle wobble.
export function islandHalfWidth(y) {
  if (y < 330 || y > 1775) return 0;
  const top = Math.min(1, (y - 330) / 430);          // widens below the peak
  const bottom = Math.min(1, (1775 - y) / 150);       // rounds off at the shore
  const base = 120 + 360 * Math.sin((top * Math.PI) / 2);
  return Math.max(0, base * Math.sqrt(Math.max(0, bottom)) + 14 * Math.sin(y / 61) + 9 * Math.sin(y / 23));
}
export const onLand = (x, y, margin = 0) => Math.abs(x - 500) < islandHalfWidth(y) - margin;

function islandPath(offsetY = 0, grow = 0) {
  const left = [], right = [];
  for (let y = 330; y <= 1775; y += 15) {
    const w = islandHalfWidth(y) + grow;
    left.push(`${f(500 - w)} ${f(y + offsetY)}`);
    right.unshift(`${f(500 + w)} ${f(y + offsetY)}`);
  }
  return `M${left.join(' L')} L${right.join(' L')} Z`;
}

// ---------------- river ----------------
const RIVER = 'M610 405 C 560 560, 650 700, 605 880 S 560 1080, 620 1230 S 760 1460, 760 1560 S 860 1720, 960 1800';
function riverPoints() {
  // Sample the river (cubic segments written out) for crossing detection.
  const segs = [
    [[610, 405], [560, 560], [650, 700], [605, 880]],
    [[605, 880], [560, 1060], [560, 1080], [620, 1230]],
    [[620, 1230], [680, 1380], [760, 1460], [760, 1560]],
    [[760, 1560], [760, 1660], [860, 1720], [960, 1800]],
  ];
  const pts = [];
  for (const [p0, p1, p2, p3] of segs) {
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, u = 1 - t;
      pts.push({ x: u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], y: u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1] });
    }
  }
  return pts;
}
const RIVER_PTS = riverPoints();
const distToRiver = (x, y) => Math.min(...RIVER_PTS.map((p) => Math.hypot(p.x - x, p.y - y)));

function segIntersect(a, b, c, d) {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (!den) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) } : null;
}
// Bridges wherever a path crosses the river.
export function bridges() {
  const out = [];
  for (const c of CURVES) {
    const pts = sampleCurve(c, 48);
    for (let i = 1; i < pts.length; i++) {
      for (let j = 1; j < RIVER_PTS.length; j++) {
        const hit = segIntersect(pts[i - 1], pts[i], RIVER_PTS[j - 1], RIVER_PTS[j]);
        if (hit) out.push(hit);
      }
    }
  }
  return out;
}

// ---------------- scenery ----------------
const regionAt = (x, y) => {
  let best = null, bd = Infinity;
  for (const p of PLACES) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best.region;
};

function tree(x, y, s, rng) {
  const greens = [['#3f9b62', '#57b878'], ['#2f8a57', '#4caf6f'], ['#4aa36b', '#6cc788']][rng.int(0, 2)];
  // Only about a third of the fruit pulses (chosen by position, so the seeded
  // layout is unchanged); the rest glow steadily. Keeps phones at 60 fps.
  const pulse = Math.floor(x * 7 + y * 13) % 3 === 0 ? ' pulse' : '';
  const fruit = rng.next() < 0.45 ? `<circle class="sc-fruit${pulse}" cx="${f(x + 10 * s)}" cy="${f(y - 52 * s)}" r="${f(4 * s)}" style="animation-delay:${f(rng.range(0, 3))}s"/>` : '';
  return `<g class="sc-tree"><ellipse class="sc-shadow" cx="${f(x)}" cy="${f(y + 2)}" rx="${f(24 * s)}" ry="${f(6 * s)}"/>`
    + `<rect fill="#8b5e34" x="${f(x - 4 * s)}" y="${f(y - 24 * s)}" width="${f(8 * s)}" height="${f(26 * s)}" rx="2"/>`
    + `<circle fill="${greens[0]}" cx="${f(x)}" cy="${f(y - 46 * s)}" r="${f(28 * s)}"/>`
    + `<circle fill="${greens[1]}" cx="${f(x - 8 * s)}" cy="${f(y - 54 * s)}" r="${f(17 * s)}"/>${fruit}</g>`;
}
function pine(x, y, s) {
  return `<g class="sc-pine"><ellipse class="sc-shadow" cx="${f(x)}" cy="${f(y + 2)}" rx="${f(18 * s)}" ry="${f(5 * s)}"/>`
    + `<path fill="#3d6e8f" d="M${f(x)} ${f(y - 74 * s)} L${f(x + 22 * s)} ${f(y - 8 * s)} H${f(x - 22 * s)} Z"/>`
    + `<path fill="#4f86a8" d="M${f(x)} ${f(y - 74 * s)} L${f(x - 22 * s)} ${f(y - 8 * s)} H${f(x)} Z"/>`
    + `<path fill="#ffffff" opacity="0.8" d="M${f(x)} ${f(y - 74 * s)} l${f(7 * s)} ${f(18 * s)} h${f(-14 * s)} Z"/></g>`;
}
function flowers(x, y, rng) {
  const cols = ['#ff7b9c', '#ffd166', '#c98bff', '#ffffff', '#7ef0ff'];
  let out = '';
  for (let i = 0; i < 5; i++) out += `<circle fill="${rng.pick(cols)}" cx="${f(x + rng.range(-16, 16))}" cy="${f(y + rng.range(-6, 6))}" r="${f(rng.range(2.5, 4.5))}"/>`;
  return `<g class="sc-flowers">${out}</g>`;
}
function mushroom(x, y, s, rng) {
  const cap = rng.pick(['#ff7b9c', '#ffd166', '#8e7bff']);
  return `<g class="sc-mushroom"><rect fill="#fff1e0" x="${f(x - 4 * s)}" y="${f(y - 16 * s)}" width="${f(8 * s)}" height="${f(16 * s)}" rx="3"/>`
    + `<ellipse fill="${cap}" cx="${f(x)}" cy="${f(y - 16 * s)}" rx="${f(15 * s)}" ry="${f(9 * s)}"/>`
    + `<circle fill="#fff" opacity="0.8" cx="${f(x - 5 * s)}" cy="${f(y - 19 * s)}" r="${f(2.4 * s)}"/></g>`;
}
function rock(x, y, s) {
  return `<g class="sc-rock"><path fill="#9aa3b8" d="M${f(x - 16 * s)} ${f(y)} q${f(4 * s)} ${f(-22 * s)} ${f(18 * s)} ${f(-20 * s)} q${f(14 * s)} ${f(2 * s)} ${f(14 * s)} ${f(20 * s)} z"/>`
    + `<path fill="#c3cad8" d="M${f(x - 10 * s)} ${f(y - 10 * s)} q${f(4 * s)} ${f(-10 * s)} ${f(12 * s)} ${f(-9 * s)}" stroke="none"/></g>`;
}
function crystal(x, y, s) {
  return `<g class="sc-crystal"><path fill="#b9a8ff" d="M${f(x)} ${f(y - 34 * s)} l${f(9 * s)} ${f(14 * s)} l${f(-3 * s)} ${f(20 * s)} h${f(-12 * s)} l${f(-3 * s)} ${f(-20 * s)} z"/>`
    + `<path fill="#e4dcff" d="M${f(x)} ${f(y - 34 * s)} l${f(-9 * s)} ${f(14 * s)} l${f(3 * s)} ${f(20 * s)} h${f(6 * s)} z"/></g>`;
}

export function scenery(seed = 7) {
  const rng = makeRng(seed);
  const items = [];
  for (let k = 0; k < 900 && items.length < 150; k++) {
    const x = rng.range(40, 960), y = rng.range(400, 1740);
    if (!onLand(x, y, 34)) continue;
    if (distanceToPaths(x, y, 16) < 48) continue;
    if (PLACES.some((p) => Math.hypot(p.x - x, (p.y - y) * 1.3) < 135)) continue;
    if (distToRiver(x, y) < 40) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.y - y) < 34)) continue;
    const region = regionAt(x, y);
    const s = rng.range(0.8, 1.25);
    let svg;
    if (region === 'grove') svg = rng.next() < 0.8 ? tree(x, y, s, rng) : mushroom(x, y, s * 0.8, rng);
    else if (region === 'valley') svg = rng.next() < 0.45 ? mushroom(x, y, s, rng) : rng.next() < 0.5 ? tree(x, y, s * 0.9, rng) : flowers(x, y, rng);
    else if (region === 'meadow') svg = rng.next() < 0.6 ? flowers(x, y, rng) : tree(x, y, s * 0.85, rng);
    else if (region === 'heights') svg = rng.next() < 0.7 ? pine(x, y, s) : rock(x, y, s);
    else if (region === 'peak') svg = rng.next() < 0.5 ? crystal(x, y, s) : pine(x, y, s * 0.9);
    else svg = rng.next() < 0.5 ? flowers(x, y, rng) : tree(x, y, s * 0.85, rng);
    items.push({ x, y, svg });
  }
  return items.sort((a, b) => a.y - b.y);
}

// ---------------- atmosphere ----------------
function stars(rng) {
  let out = '';
  for (let i = 0; i < 70; i++) {
    const x = rng.range(10, 990), y = rng.range(10, 470);
    out += `<circle class="atm-star${i % 3 ? ' still' : ''}" cx="${f(x)}" cy="${f(y)}" r="${f(rng.range(1, 2.8))}" style="animation-delay:${f(rng.range(0, 4))}s"/>`;
  }
  return out;
}
function fireflies(rng, cx, cy, n) {
  let out = '';
  for (let i = 0; i < n; i++) {
    out += `<circle class="atm-firefly" cx="${f(cx + rng.range(-150, 150))}" cy="${f(cy + rng.range(-120, 120))}" r="${f(rng.range(2.5, 4))}" style="animation-delay:${f(rng.range(0, 5))}s;animation-duration:${f(rng.range(4, 7))}s"/>`;
  }
  return out;
}

// ---------------- the whole page ----------------
// caught: Set of befriended creature ids; itemIcons: emoji of placed items;
// celebrate: Set of creature ids befriended since the last render (burst fx).
export function mapSvg({ creatures = [], caught = new Set(), itemIcons = [], celebrate = new Set() } = {}) {
  const rng = makeRng(11);
  // Region glows use radial gradients (cheap on mobile) instead of a
  // feGaussianBlur filter, which the polish brief flagged as frame-costly.
  const regionGlows = Object.entries(REGIONS).map(([id, r]) => {
    const ps = PLACES.filter((p) => p.region === id);
    if (!ps.length) return '';
    const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length, cy = ps.reduce((s, p) => s + p.y, 0) / ps.length;
    return `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${ps.length > 1 ? 260 : 200}" ry="${ps.length > 1 ? 260 : 170}" fill="url(#g-glow-${id})"/>`;
  }).join('');
  const paths = CURVES.map((c) => {
    const d = curvePathD(c);
    return `<path class="path-edge" d="${d}"/><path class="path-main" d="${d}"/><path class="path-dots" d="${d}"/>`;
  }).join('');
  const bridgeSvg = bridges().map((b) => `<g class="bridge" transform="translate(${f(b.x)} ${f(b.y)}) rotate(${f((b.angle * 180) / Math.PI)})">`
    + `<rect x="-34" y="-20" width="68" height="40" rx="6" fill="#b9855a"/>`
    + `<path d="M-30 -20 v40 M-18 -20 v40 M-6 -20 v40 M6 -20 v40 M18 -20 v40 M30 -20 v40" stroke="#8b5e34" stroke-width="2"/>`
    + `<rect x="-36" y="-24" width="72" height="6" rx="3" fill="#8b5e34"/><rect x="-36" y="18" width="72" height="6" rx="3" fill="#8b5e34"/></g>`).join('');
  const scene = scenery().map((s) => s.svg).join('');
  const lm = (p, svg, s = 1) => `<g class="landmark lm-${p.id}" data-place="${p.id}" transform="translate(${p.x} ${p.y + 6}) scale(${s})">${svg}</g>`;
  const landmarks = PLACES.map((p) => {
    if (p.kind === 'home') return lm(p, LM.settlement(itemIcons), 1);
    if (p.kind === 'workshop') return lm(p, LM.workshop(), 1);
    if (p.kind === 'hall') return lm(p, LM.hall(), 1);
    if (p.kind === 'circle') return lm(p, LM.observatory(), 1);
    const def = creatures.find((c) => c.id === p.creatureId);
    const home = LM.habitat[p.creatureId]?.() ?? '';
    const cr = def ? creatureSvg(def, { mood: caught.has(def.id) ? 'awake' : 'shy', scale: 0.92, celebrate: celebrate.has(def.id) }) : '';
    return lm(p, `${home}${cr}`, 1);
  }).join('');
  const regionLabels = [
    ['Pitch Grove', 150, 1095], ['Rhythm Valley', 790, 1010], ['Chord Meadow', 230, 520], ['Harmony Heights', 780, 400], ['Starlight Peak', 662, 252], ['Home Settlement', 500, 1745],
  ].map(([t, x, y]) => `<text class="region-label" x="${x}" y="${y}" text-anchor="middle">${t}</text>`).join('');

  return `<svg id="world-map" viewBox="0 0 ${MAP_W} ${MAP_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map of the Pitchlings island">
  <defs>
    <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#120a33"/><stop offset="0.45" stop-color="#3a2481"/><stop offset="0.8" stop-color="#9c5ab8"/><stop offset="1" stop-color="#ffb38a"/>
    </linearGradient>
    <linearGradient id="g-sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a7fc4"/><stop offset="1" stop-color="#1d4f8f"/>
    </linearGradient>
    <linearGradient id="g-land" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8fd18c"/><stop offset="0.5" stop-color="#6cc47e"/><stop offset="1" stop-color="#7fd08a"/>
    </linearGradient>
    <linearGradient id="g-mtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d7ad6"/><stop offset="1" stop-color="#5b4aa0"/></linearGradient>
    <linearGradient id="g-mtn2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c5bb8"/><stop offset="1" stop-color="#3f3184"/></linearGradient>
    <linearGradient id="g-river" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fe3ff"/><stop offset="1" stop-color="#4aa8e8"/></linearGradient>
    <linearGradient id="g-aurora" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6ee7a0" stop-opacity="0"/><stop offset="0.5" stop-color="#7ef0ff" stop-opacity="0.55"/><stop offset="1" stop-color="#c98bff" stop-opacity="0"/></linearGradient>
    <radialGradient id="g-moon"><stop offset="0.6" stop-color="#fff6d8"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient>
    <radialGradient id="g-glow"><stop offset="0" stop-color="#fff3b0" stop-opacity="0.9"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></radialGradient>
    <radialGradient id="g-vignette" cx="0.5" cy="0.42" r="0.85"><stop offset="0.55" stop-color="#0a0628" stop-opacity="0"/><stop offset="1" stop-color="#0a0628" stop-opacity="0.38"/></radialGradient>
    ${Object.entries(REGIONS).map(([id, r]) => `<radialGradient id="g-glow-${id}"><stop offset="0" stop-color="${r.tint}" stop-opacity="0.5"/><stop offset="1" stop-color="${r.tint}" stop-opacity="0"/></radialGradient>`).join('')}
  </defs>
  <rect width="${MAP_W}" height="${MAP_H}" fill="url(#g-sky)"/>
  <g class="atm-stars">${stars(rng)}</g>
  <circle cx="830" cy="130" r="70" fill="url(#g-moon)"/><circle cx="830" cy="130" r="42" fill="#fff6d8"/><circle cx="848" cy="118" r="40" fill="#3a2481" opacity="0.9"/>
  <path class="atm-aurora" d="M-20 210 C 200 120, 380 260, 560 170 S 900 120, 1020 200 L1020 260 C 860 200, 640 300, 470 240 S 140 200, -20 280 Z" fill="url(#g-aurora)"/>
  <g class="atm-clouds"><g class="atm-cloud" style="animation-duration:70s"><ellipse cx="160" cy="330" rx="90" ry="22"/><ellipse cx="210" cy="316" rx="56" ry="22"/></g>
    <g class="atm-cloud" style="animation-duration:95s;animation-delay:-40s"><ellipse cx="700" cy="380" rx="110" ry="24"/><ellipse cx="760" cy="364" rx="60" ry="22"/></g></g>
  <rect y="470" width="${MAP_W}" height="${MAP_H - 470}" fill="url(#g-sea)"/>
  <g class="atm-sea"><path d="M0 560 q40 -10 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0"/><path d="M0 1300 q40 -10 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0"/></g>
  <path d="M120 520 L330 250 L420 330 L500 120 L590 320 L680 230 L900 520 Z" fill="url(#g-mtn2)"/>
  <path d="M500 120 L540 210 L515 200 L500 225 L480 196 L462 210 Z" fill="#fff" opacity="0.9"/>
  <path d="M330 250 L360 290 L340 285 L325 300 L310 280 Z" fill="#fff" opacity="0.8"/>
  <path d="M640 290 L720 360 L700 356 L688 370 L668 350 Z" fill="#fff" opacity="0.7"/>
  <path class="island-cliff" d="${islandPath(22, 6)}"/>
  <path class="island-sand" d="${islandPath(8, 10)}"/>
  <path class="island-foam" d="${islandPath(5, 13)}"/>
  <path class="island-land" d="${islandPath(0, 0)}" fill="url(#g-land)"/>
  <path d="M370 470 L500 300 L640 470 Z" fill="url(#g-mtn)"/>
  <path d="M500 300 L528 340 L508 334 L496 350 L478 336 Z" fill="#fff" opacity="0.85"/>
  <g class="region-glows">${regionGlows}</g>
  <path class="river-bank" d="${RIVER}"/><path class="river" d="${RIVER}"/><path class="river-shimmer" d="${RIVER}"/>
  <g class="falls" transform="translate(604 880)"><rect x="-26" y="-80" width="52" height="84" rx="10" fill="#c6efff"/>
    <path class="falls-streak" d="M-16 -76 v76 M0 -78 v78 M16 -76 v76"/><ellipse cx="0" cy="6" rx="44" ry="12" fill="#e8fbff" opacity="0.8"/></g>
  <g class="paths">${paths}</g>
  ${bridgeSvg}
  <g class="scenery">${scene}</g>
  <circle cx="500" cy="60" r="0" fill="none"/>
  <g class="landmarks">${landmarks}</g>
  <g class="region-labels">${regionLabels}</g>
  <g class="atm-fireflies">${fireflies(rng, 270, 1150, 9)}${fireflies(rng, 780, 1150, 5)}${fireflies(rng, 500, 1560, 3)}</g>
  <g class="atm-notes"><text x="230" y="1240">♪</text><text x="330" y="1020">♫</text><text x="820" y="1080">♪</text><text x="160" y="1120">♩</text><text x="700" y="520">♫</text></g>
  <rect width="${MAP_W}" height="${MAP_H}" fill="url(#g-vignette)" pointer-events="none"/>
  <g id="map-avatar" transform="translate(500 1585)">${avatarSvg()}</g>
</svg>`;
}

export function avatarSvg() {
  return `<g class="avatar-body">
    <ellipse class="cr-shadow" cx="0" cy="2" rx="22" ry="6"/>
    <path fill="#8e7bff" d="M-18 0 L-12 -40 H12 L18 0 Z"/>
    <rect fill="#8e7bff" x="-11" y="-56" width="22" height="22" rx="10"/>
    <circle fill="#ffd9b8" cx="0" cy="-68" r="15"/>
    <path fill="#6b4226" d="M-16 -70 a16 16 0 0 1 32 0 q-6 -6 -16 -6 q-10 0 -16 6 z"/>
    <path fill="none" stroke="#ffd166" stroke-width="4" d="M-17 -68 a17 17 0 0 1 34 0"/>
    <rect fill="#ffd166" x="-20" y="-72" width="7" height="12" rx="3"/><rect fill="#ffd166" x="13" y="-72" width="7" height="12" rx="3"/>
    <circle fill="#2a1b4e" cx="-5" cy="-67" r="2"/><circle fill="#2a1b4e" cx="5" cy="-67" r="2"/>
    <path fill="none" stroke="#2a1b4e" stroke-width="1.6" stroke-linecap="round" d="M-4 -61 q4 3 8 0"/>
  </g>`;
}
