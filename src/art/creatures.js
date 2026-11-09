// Original creature illustrations as SVG strings (presentation only).
// Each creature is drawn standing on y = 0 at x = 0, about 120 units wide,
// using its own palette from creatures.js. mood 'awake' = befriended (full
// colour, lively idle animation); 'shy' = not met yet (muted, asleep).
const hex = (n) => `#${(n ?? 0xffffff).toString(16).padStart(6, '0')}`;

function eyes(kind, x1, x2, y, r = 9, shy = false) {
  if (shy) {
    return `<path class="cr-eye-closed" d="M${x1 - r} ${y} q${r} ${r * 0.8} ${r * 2} 0 M${x2 - r} ${y} q${r} ${r * 0.8} ${r * 2} 0"/>`;
  }
  const pupil = kind === 'big' ? r * 0.72 : kind === 'gentle' ? r * 0.5 : r * 0.6;
  const lid = kind === 'calm' || kind === 'gentle' ? `<path class="cr-lid" d="M${x1 - r} ${y - r * 0.15} a${r} ${r} 0 0 1 ${r * 2} 0 Z M${x2 - r} ${y - r * 0.15} a${r} ${r} 0 0 1 ${r * 2} 0 Z"/>` : '';
  const one = (x) => `<circle class="cr-eye-white" cx="${x}" cy="${y}" r="${r}"/><circle class="cr-pupil" cx="${x + r * 0.15}" cy="${y + r * 0.1}" r="${pupil}"/>`
    + `<circle class="cr-shine" cx="${x + r * 0.4}" cy="${y - r * 0.35}" r="${r * 0.28}"/>`;
  return `<g class="cr-eyes">${one(x1)}${one(x2)}${lid}</g>`;
}
const cheeks = (x1, x2, y) => `<ellipse class="cr-cheek" cx="${x1}" cy="${y}" rx="7" ry="4"/><ellipse class="cr-cheek" cx="${x2}" cy="${y}" rx="7" ry="4"/>`;
const shadow = (w = 46) => `<ellipse class="cr-shadow" cx="0" cy="2" rx="${w}" ry="${w * 0.22}"/>`;

const DRAW = {
  // The Step-Wing Dragon: plump capsule, little wings, gold horns, curly tail.
  arpeggio(c, shy) {
    return `${shadow(44)}
      <path fill="${c.wings}" class="cr-wing cr-wing-l" d="M-22 -58 q-40 -30 -52 -4 q14 -4 20 6 q8 -10 16 -2 z"/>
      <path fill="${c.wings}" class="cr-wing cr-wing-r" d="M22 -58 q40 -30 52 -4 q-14 -4 -20 6 q-8 -10 -16 -2 z"/>
      <path fill="${c.body}" d="M30 -18 q34 2 40 -22 q4 -12 -6 -12 q4 10 -6 14 q-12 4 -28 2 z"/>
      <rect fill="${c.body}" x="-36" y="-92" width="72" height="92" rx="36"/>
      <ellipse fill="${c.belly}" cx="0" cy="-34" rx="22" ry="28"/>
      <path fill="${c.accent}" d="M-20 -86 l-6 -22 l14 14 z M20 -86 l6 -22 l-14 14 z"/>
      ${eyes('dragon', -14, 14, -66, 9, shy)}${shy ? '' : cheeks(-24, 24, -52)}
      <path class="cr-mouth" d="M-6 -50 q6 6 12 0"/>
      <path fill="${c.accent}" d="M-14 -2 h10 v4 h-10 z M4 -2 h10 v4 h-10 z"/>`;
  },
  // The Bounce-Puff: round, springy legs, fluffy ears.
  staccato(c, shy) {
    return `${shadow(36)}
      <path class="cr-spring" d="M-14 0 l6 -6 l-6 -6 l6 -6 M14 0 l-6 -6 l6 -6 l-6 -6"/>
      <g class="cr-bounce">
      <circle fill="${c.body}" cx="-26" cy="-82" r="13"/><circle fill="${c.body}" cx="26" cy="-82" r="13"/>
      <circle fill="${c.belly}" cx="-26" cy="-82" r="6"/><circle fill="${c.belly}" cx="26" cy="-82" r="6"/>
      <circle fill="${c.body}" cx="0" cy="-52" r="38"/>
      <ellipse fill="${c.belly}" cx="0" cy="-38" rx="22" ry="18"/>
      ${eyes('big', -14, 14, -60, 11, shy)}${shy ? '' : cheeks(-26, 26, -44)}
      <path class="cr-mouth" d="M-7 -44 q7 8 14 0"/>
      </g>`;
  },
  // The Glide-Swan: long curved neck, folded wings, gentle eyes.
  legato(c, shy) {
    return `${shadow(48)}
      <path fill="${c.body}" d="M-48 -16 q8 -40 52 -36 q34 2 42 26 q-10 18 -48 18 q-34 0 -46 -8 z"/>
      <path fill="${c.wings}" class="cr-wing cr-wing-r" d="M-26 -30 q30 -30 60 -10 q-20 14 -60 10 z"/>
      <path fill="none" stroke="${c.body}" stroke-width="16" stroke-linecap="round" d="M-30 -34 q-10 -40 10 -60 q16 -12 24 4"/>
      <circle fill="${c.body}" cx="6" cy="-92" r="15"/>
      <path fill="${c.accent}" d="M18 -94 l18 5 l-18 5 z"/>
      ${shy ? `<path class="cr-eye-closed" d="M0 -95 q5 4 10 0"/>` : `<circle class="cr-pupil" cx="7" cy="-96" r="3.6"/><circle class="cr-shine" cx="8.4" cy="-97.4" r="1.2"/>`}
      ${shy ? '' : `<ellipse class="cr-cheek" cx="0" cy="-86" rx="5" ry="3"/>`}`;
  },
  // The Hold-Shell: domed shell marked with fermata arcs, calm face.
  fermata(c, shy) {
    return `${shadow(50)}
      <ellipse fill="${c.belly}" cx="-36" cy="-6" rx="10" ry="7"/><ellipse fill="${c.belly}" cx="30" cy="-6" rx="10" ry="7"/>
      <circle fill="${c.belly}" cx="44" cy="-30" r="17"/>
      ${eyes('calm', 38, 52, -34, 5.5, shy)}
      <path class="cr-mouth" d="M40 -24 q5 4 10 0"/>
      <path fill="${c.body}" d="M-50 -10 q0 -62 46 -62 q46 0 46 62 z"/>
      <path fill="none" stroke="${c.accent}" stroke-width="5" stroke-linecap="round" d="M-30 -30 q14 -22 28 0 M6 -42 q14 -22 28 0"/>
      <circle fill="${c.accent}" cx="-16" cy="-32" r="3.5"/><circle fill="${c.accent}" cx="20" cy="-44" r="3.5"/>
      <path fill="${c.accent}" opacity="0.5" d="M-50 -10 h92 v5 h-92 z"/>`;
  },
};

// Generic fallback for creatures without a bespoke drawing (collection book).
function blob(c, shy) {
  return `${shadow(36)}<circle fill="${c.body}" cx="0" cy="-44" r="38"/><ellipse fill="${c.belly}" cx="0" cy="-32" rx="22" ry="16"/>
    ${eyes('big', -13, 13, -52, 9, shy)}<path class="cr-mouth" d="M-6 -36 q6 6 12 0"/>`;
}

export function creatureSvg(def, { mood = 'awake', scale = 1, x = 0, y = 0, celebrate = false } = {}) {
  const shy = mood === 'shy';
  const c = Object.fromEntries(Object.entries(def.colors ?? {}).map(([k, v]) => [k, typeof v === 'number' ? hex(v) : v]));
  const body = (DRAW[def.id] ?? blob)(c, shy);
  const zzz = shy ? '<g class="cr-zzz"><text x="34" y="-96" font-size="20">z</text><text x="46" y="-114" font-size="15">z</text></g>' : '';
  const burst = celebrate ? '<circle class="cr-burst" cx="0" cy="-52" r="14"/>' : '';
  return `<g class="creature cr-${def.id} ${shy ? 'shy' : 'awake'}${celebrate ? ' celebrate' : ''}" transform="translate(${x} ${y}) scale(${scale})">`
    + `${burst}<g class="cr-idle">${body}</g>${zzz}</g>`;
}

// A whole standalone SVG (collection book, place card portrait).
export function creaturePortrait(def, mood = 'awake') {
  return `<svg viewBox="-80 -130 160 145" xmlns="http://www.w3.org/2000/svg" class="creature-portrait" role="img" aria-label="${def.name}">${creatureSvg(def, { mood })}</svg>`;
}
