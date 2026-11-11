// Chunky, rounded, dimensional cartoon art for the music park (presentation
// only, pure SVG strings). Every creature is built from its `look` in
// creatures.js: a shaded body, big glossy eyes, concept features and a
// musical prop. Shading uses gradients only (no SVG filters: costly on iOS).
//
// Creature coordinates: ground at y = 0, x centred, about 130 × 130 units.

const hex = (n) => `#${(n ?? 0xffffff).toString(16).padStart(6, '0')}`;
function mix(color, target, amt) {
  const c = parseInt(color.slice(1), 16);
  const t = parseInt(target.slice(1), 16);
  const ch = (v, s) => Math.round(((v >> s) & 255) * (1 - amt) + ((t >> s) & 255) * amt);
  return `#${((ch(c, 16) << 16) | (ch(c, 8) << 8) | ch(c, 0)).toString(16).padStart(6, '0')}`;
}
const light = (c, a = 0.4) => mix(c, '#ffffff', a);
const dark = (c, a = 0.3) => mix(c, '#1f2a37', a);

let uid = 0;
const nextId = (p) => `${p}${(uid++).toString(36)}`;

// A shaded fill: radial highlight up-left, rim shade low-right.
function shadeDef(id, color) {
  return `<radialGradient id="${id}" cx="0.36" cy="0.3" r="0.78">
    <stop offset="0" stop-color="${light(color, 0.45)}"/>
    <stop offset="0.55" stop-color="${color}"/>
    <stop offset="1" stop-color="${dark(color, 0.22)}"/></radialGradient>`;
}

// ---------------- eyes and face ----------------
function face(x, y, { spread = 13, r = 8.5, mood = 'awake', kind = 'big', mouth = true } = {}) {
  const sleep = mood !== 'awake';
  let eyes;
  if (sleep) {
    eyes = `<path class="ck-lidline" d="M${x - spread - r} ${y} q${r} ${r * 0.9} ${r * 2} 0 M${x + spread - r} ${y} q${r} ${r * 0.9} ${r * 2} 0"/>`;
  } else {
    const one = (ex) => `<ellipse class="ck-eye" cx="${ex}" cy="${y}" rx="${r}" ry="${r * 1.12}"/>`
      + `<circle class="ck-pupil" cx="${ex + r * 0.12}" cy="${y + r * 0.15}" r="${r * 0.62}"/>`
      + `<circle class="ck-glint" cx="${ex + r * 0.38}" cy="${y - r * 0.3}" r="${r * 0.26}"/>`
      + `<circle class="ck-glint" cx="${ex - r * 0.2}" cy="${y + r * 0.42}" r="${r * 0.12}"/>`;
    const lids = kind === 'calm'
      ? `<path class="ck-lid" d="M${x - spread - r - 0.5} ${y - r * 0.1} a${r + 0.5} ${r * 1.15} 0 0 1 ${2 * r + 1} 0 z M${x + spread - r - 0.5} ${y - r * 0.1} a${r + 0.5} ${r * 1.15} 0 0 1 ${2 * r + 1} 0 z"/>`
      : '';
    eyes = `<g class="ck-eyes">${one(x - spread)}${one(x + spread)}${lids}</g>`;
  }
  const cheeks = `<ellipse class="ck-cheek" cx="${x - spread - r * 0.9}" cy="${y + r * 1.5}" rx="${r * 0.75}" ry="${r * 0.45}"/>`
    + `<ellipse class="ck-cheek" cx="${x + spread + r * 0.9}" cy="${y + r * 1.5}" rx="${r * 0.75}" ry="${r * 0.45}"/>`;
  const m = !mouth ? '' : sleep
    ? `<ellipse class="ck-mouth-o" cx="${x}" cy="${y + r * 1.9}" rx="2.2" ry="1.6"/>`
    : `<path class="ck-mouth" d="M${x - 5} ${y + r * 1.55} q5 5.5 10 0"/>`;
  return eyes + cheeks + m;
}

// ---------------- body shapes ----------------
// Each returns { body (svg using fill/stroke), face: {x,y,spread,r}, top, w }.
function bodyShape(shape, fill, stroke) {
  const s = `fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"`;
  switch (shape) {
    case 'tall': return { body: `<rect ${s} x="-31" y="-96" width="62" height="94" rx="31"/>`, face: { x: 0, y: -64 }, top: -96, w: 31 };
    case 'wide': return { body: `<ellipse ${s} cx="0" cy="-34" rx="46" ry="32"/>`, face: { x: 6, y: -42, spread: 12, r: 7.5 }, top: -66, w: 46 };
    case 'pear': return { body: `<path ${s} d="M0 -96 C22 -96 30 -74 30 -60 C30 -50 44 -40 44 -24 C44 -6 26 -2 0 -2 C-26 -2 -44 -6 -44 -24 C-44 -40 -30 -50 -30 -60 C-30 -74 -22 -96 0 -96 Z"/>`, face: { x: 0, y: -68, spread: 11, r: 7.5 }, top: -96, w: 44 };
    case 'dome': return { body: `<path ${s} d="M-50 -10 C-50 -60 -24 -78 0 -78 C24 -78 50 -60 50 -10 Q0 2 -50 -10 Z"/>`, face: { x: 0, y: -44 }, top: -78, w: 50 };
    case 'cloud': return { body: `<path ${s} d="M-40 -8 C-58 -10 -58 -40 -38 -42 C-42 -66 -14 -76 -2 -60 C8 -82 42 -74 38 -48 C60 -48 58 -10 40 -8 Z"/>`, face: { x: 0, y: -36 }, top: -76, w: 50 };
    case 'ant': return { body: `<ellipse ${s} cx="-30" cy="-22" rx="20" ry="17"/><ellipse ${s} cx="-2" cy="-30" rx="13" ry="12"/><circle ${s} cx="24" cy="-48" r="22"/>`, face: { x: 26, y: -50, spread: 9, r: 6.5 }, top: -70, w: 50 };
    case 'stack': return { body: `<circle ${s} cx="0" cy="-24" r="24"/><circle ${s} cx="0" cy="-62" r="20"/><circle ${s} cx="0" cy="-94" r="16"/>`, face: { x: 0, y: -96, spread: 7, r: 5 }, top: -110, w: 24 };
    case 'star': return { body: `<path ${s} d="M0 -100 L13 -70 L46 -68 L21 -46 L30 -12 L0 -30 L-30 -12 L-21 -46 L-46 -68 L-13 -70 Z"/>`, face: { x: 0, y: -56, spread: 10, r: 6.5 }, top: -100, w: 46 };
    case 'braid': return { body: '', face: null, top: -96, w: 40 };
    case 'round':
    default: return { body: `<circle ${s} cx="0" cy="-42" r="38"/>`, face: { x: 0, y: -50 }, top: -80, w: 38 };
  }
}

// ---------------- concept features ----------------
function feature(name, c, g) {
  const acc = c.accent;
  const st = (col) => `stroke="${dark(col, 0.35)}" stroke-width="2.5" stroke-linejoin="round"`;
  switch (name) {
    case 'wings': return { back: `<path class="ck-wing ck-wing-l" fill="${light(c.wings || c.body, 0.15)}" ${st(c.wings || c.body)} d="M-26 -62 C-60 -86 -78 -52 -62 -36 C-52 -44 -44 -40 -34 -40 Z"/><path class="ck-wing ck-wing-r" fill="${light(c.wings || c.body, 0.15)}" ${st(c.wings || c.body)} d="M26 -62 C60 -86 78 -52 62 -36 C52 -44 44 -40 34 -40 Z"/>` };
    case 'horns': return { back: `<path fill="${acc}" ${st(acc)} d="M-18 -90 L-24 -114 L-6 -96 Z M18 -90 L24 -114 L6 -96 Z"/>` };
    case 'tail': return { back: `<path fill="${c.body}" ${st(c.body)} d="M24 -16 C50 -10 64 -26 58 -44 C68 -38 72 -14 52 -2 C42 4 30 0 22 -4 Z"/>` };
    case 'puffEars': return { back: `<circle fill="${c.body}" ${st(c.body)} cx="-24" cy="-80" r="13"/><circle fill="${c.body}" ${st(c.body)} cx="24" cy="-80" r="13"/><circle fill="${c.belly}" cx="-24" cy="-80" r="6"/><circle fill="${c.belly}" cx="24" cy="-80" r="6"/>` };
    case 'springs': return { back: `<path class="ck-spring" d="M-14 0 l7 -5 l-7 -5 l7 -5 M14 0 l-7 -5 l7 -5 l-7 -5"/>` };
    case 'neck': return { front: `<path fill="none" stroke="${dark(c.body, 0.25)}" stroke-width="19" stroke-linecap="round" d="M-24 -40 C-34 -78 -14 -98 4 -96"/><path fill="none" stroke="${c.body}" stroke-width="14" stroke-linecap="round" d="M-24 -40 C-34 -78 -14 -98 4 -96"/><circle fill="url(#${g})" ${st(c.body)} cx="6" cy="-98" r="17"/>`, face: { x: 6, y: -101, spread: 7, r: 5 } };
    case 'beak': return (c.hasNeck ? { front: `<path fill="${acc}" ${st(acc)} d="M20 -100 L38 -94 L20 -88 Z"/>` } : {});
    case 'shell': return { front: `<path fill="url(#${g}s)" stroke="${dark(acc, 0.3)}" stroke-width="3" d="M-44 -14 C-44 -58 -20 -74 0 -74 C20 -74 44 -58 44 -14 Q0 -4 -44 -14 Z"/><path fill="none" stroke="${light(acc, 0.5)}" stroke-width="4" stroke-linecap="round" d="M-20 -44 a20 20 0 0 1 40 0"/><circle fill="${light(acc, 0.5)}" cx="0" cy="-36" r="4"/><circle fill="url(#${g})" ${st(c.body)} cx="-46" cy="-30" r="18"/>`, face: { x: -48, y: -33, spread: 7, r: 5 } };
    case 'sunShell': return { front: `<path fill="url(#${g}s)" stroke="${dark(c.body, 0.3)}" stroke-width="3" d="M-44 -14 C-44 -58 -20 -74 0 -74 C20 -74 44 -58 44 -14 Q0 -4 -44 -14 Z"/><circle fill="${acc}" cx="0" cy="-22" r="16"/><path fill="none" stroke="${acc}" stroke-width="4" stroke-linecap="round" d="M0 -46 v-12 M-22 -36 l-9 -8 M22 -36 l9 -8 M-30 -18 h-10 M30 -18 h10"/><circle fill="url(#${g})" ${st(c.body)} cx="-46" cy="-30" r="18"/>`, face: { x: -48, y: -33, spread: 7, r: 5 } };
    case 'mane': return { back: `<g class="ck-mane"><circle fill="${acc}" ${st(acc)} cx="0" cy="-46" r="50"/><path fill="${mix(acc, '#ff7a00', 0.4)}" d="M0 -100 l8 14 l14 -8 l-2 16 l16 0 l-8 13 l14 8 l-15 5 l6 15 l-16 -4 l-3 16 l-12 -11 l-12 11 l-3 -16 l-16 4 l6 -15 l-15 -5 l14 -8 l-8 -13 l16 0 l-2 -16 l14 8 Z"/></g>` };
    case 'roundEars': return { back: `<circle fill="${c.body}" ${st(c.body)} cx="-40" cy="-54" r="13"/><circle fill="${c.belly}" cx="-40" cy="-54" r="6"/><circle fill="${c.body}" ${st(c.body)} cx="40" cy="-54" r="13"/><circle fill="${c.belly}" cx="40" cy="-54" r="6"/>` };
    case 'curlTail': return { back: `<path fill="none" stroke="${dark(c.body, 0.3)}" stroke-width="9" stroke-linecap="round" d="M30 -14 C58 -8 66 -40 50 -46 C38 -50 36 -34 46 -32"/><path fill="none" stroke="${c.body}" stroke-width="5" stroke-linecap="round" d="M30 -14 C58 -8 66 -40 50 -46 C38 -50 36 -34 46 -32"/>` };
    case 'twin': return { back: `<g transform="translate(-44 -2) scale(0.5)"><circle fill="url(#${g})" ${st(c.body)} cx="0" cy="-42" r="38"/>${face(0, -50, { r: 9 })}</g>`, shiftX: 12 };
    case 'crown': return { front: `<path fill="${acc === 0 ? '#facc15' : '#facc15'}" stroke="#b45309" stroke-width="2.5" stroke-linejoin="round" d="M-20 -94 L-22 -116 L-10 -104 L0 -120 L10 -104 L22 -116 L20 -94 Z"/><circle fill="#ef4444" cx="0" cy="-104" r="3"/>` };
    case 'cape': return { back: `<path fill="${acc}" ${st(acc)} d="M-30 -70 C-48 -40 -46 -12 -36 -2 L36 -2 C46 -12 48 -40 30 -70 Z"/>` };
    case 'puffs': return { front: `<circle fill="${light(c.body, 0.5)}" cx="-26" cy="-50" r="7"/><circle fill="${light(c.body, 0.5)}" cx="18" cy="-62" r="5"/>` };
    case 'foxEars': return { back: `<path fill="${c.body}" ${st(c.body)} d="M-28 -84 L-30 -116 L-8 -94 Z M28 -84 L30 -116 L8 -94 Z"/><path fill="${c.belly}" d="M-25 -90 L-26 -108 L-14 -95 Z M25 -90 L26 -108 L14 -95 Z"/>` };
    case 'bushyTail': return { back: `<path fill="${c.body}" ${st(c.body)} d="M34 -14 C70 -10 74 -60 56 -74 C60 -50 50 -34 30 -32 Z"/><path fill="${c.belly}" d="M56 -74 C64 -66 66 -56 64 -48 C58 -52 56 -62 56 -74 Z"/>` };
    case 'antennae': return { back: `<path fill="none" stroke="${dark(c.body, 0.4)}" stroke-width="3" stroke-linecap="round" d="M16 -66 C10 -84 2 -88 -2 -92 M32 -66 C38 -84 46 -88 50 -92"/><circle fill="${acc}" cx="-2" cy="-92" r="4.5"/><circle fill="${acc}" cx="50" cy="-92" r="4.5"/>` };
    case 'pendulum': return { back: `<g class="ck-pendulum"><path stroke="${dark(acc, 0.3)}" stroke-width="4" stroke-linecap="round" d="M0 -30 L0 6"/><circle fill="${acc}" stroke="${dark(acc, 0.35)}" stroke-width="2.5" cx="0" cy="8" r="8"/></g>` };
    case 'longEars': return { back: `<rect fill="${c.body}" ${st(c.body)} x="-24" y="-138" width="16" height="50" rx="8" transform="rotate(-8 -16 -96)"/><rect fill="${c.body}" ${st(c.body)} x="8" y="-138" width="16" height="50" rx="8" transform="rotate(8 16 -96)"/><rect fill="#fecdd3" x="-20" y="-130" width="8" height="34" rx="4" transform="rotate(-8 -16 -96)"/><rect fill="#fecdd3" x="12" y="-130" width="8" height="34" rx="4" transform="rotate(8 16 -96)"/>` };
    case 'speedLines': return { back: `<path class="ck-speed" stroke="${dark(acc, 0.1)}" stroke-width="4" stroke-linecap="round" d="M-46 -60 h-18 M-50 -44 h-22 M-46 -28 h-16"/>` };
    case 'mask': return { front: `<ellipse fill="${dark(c.body, 0.35)}" cx="-11" cy="-66" rx="10" ry="8"/><ellipse fill="${dark(c.body, 0.35)}" cx="11" cy="-66" rx="10" ry="8"/>` , under: true };
    case 'leaf': return { front: `<path fill="${acc}" stroke="${dark(acc, 0.35)}" stroke-width="2" d="M14 -94 C30 -112 46 -104 42 -94 C34 -88 22 -88 14 -94 Z"/>` };
    case 'halfMoon': return { front: `<path fill="${dark(c.body, 0.35)}" opacity="0.55" d="M0 -80 A38 38 0 0 1 0 -4 Q12 -20 6 -42 Q12 -62 0 -80 Z"/>`, under: true };
    case 'owlTufts': return { back: `<path fill="${c.body}" ${st(c.body)} d="M-30 -66 L-36 -92 L-14 -76 Z M30 -66 L36 -92 L14 -76 Z"/>` };
    case 'stripes': return { front: `<path fill="none" stroke="#f87171" stroke-width="5" stroke-linecap="round" d="M-16 -28 q16 6 32 0"/><path fill="none" stroke="#fbbf24" stroke-width="5" stroke-linecap="round" d="M-18 -19 q18 6 36 0"/><path fill="none" stroke="#34d399" stroke-width="5" stroke-linecap="round" d="M-16 -10 q16 6 32 0"/>`, under: true };
    case 'rainbowStripes': return { front: `<g class="ck-shift" opacity="0.85"><path fill="none" stroke="#f472b6" stroke-width="5" stroke-linecap="round" d="M-30 -48 q8 -14 16 0"/><path fill="none" stroke="#facc15" stroke-width="5" stroke-linecap="round" d="M-12 -56 q8 -14 16 0"/><path fill="none" stroke="#60a5fa" stroke-width="5" stroke-linecap="round" d="M-34 -30 q8 -14 16 0"/><path fill="none" stroke="#a78bfa" stroke-width="5" stroke-linecap="round" d="M-16 -36 q8 -14 16 0"/></g>`, under: true };
    case 'butterflyWings': return { back: `<g class="ck-flutter"><path fill="${c.wings}" stroke="${dark(c.wings, 0.35)}" stroke-width="2.5" d="M-12 -50 C-56 -100 -82 -60 -60 -40 C-80 -26 -60 0 -14 -32 Z"/><path fill="${acc}" stroke="${dark(acc, 0.35)}" stroke-width="2.5" d="M12 -50 C56 -100 82 -60 60 -40 C80 -26 60 0 14 -32 Z"/><circle fill="#fff" opacity=".7" cx="-50" cy="-62" r="7"/><circle fill="#fff" opacity=".7" cx="50" cy="-62" r="7"/></g>` };
    case 'tentacles': return { back: `<path fill="none" stroke="${dark(c.body, 0.15)}" stroke-width="9" stroke-linecap="round" d="M-40 -10 q-10 10 -4 18 M-22 -6 q-4 12 2 18 M0 -4 q0 12 0 18 M22 -6 q4 12 -2 18 M40 -10 q10 10 4 18"/>` };
    default: return {};
  }
}

// ---------------- musical props ----------------
export function propSvg(kind) {
  const ink = '#1f3b36';
  const nh = (x, y, fill = ink) => `<ellipse fill="${fill}" cx="${x}" cy="${y}" rx="5.5" ry="4.2" transform="rotate(-20 ${x} ${y})"/>`;
  const stem = (x, y1, y2) => `<path stroke="${ink}" stroke-width="2.2" d="M${x} ${y1} V${y2}"/>`;
  switch (kind) {
    case 'stairs': return `${nh(-12, 10)}${stem(-7, 10, -6)}${nh(0, 0)}${stem(5, 0, -16)}${nh(12, -10)}${stem(17, -10, -26)}`;
    case 'dots': return `${nh(-8, 8)}${stem(-3, 8, -10)}<circle fill="${ink}" cx="-8" cy="-14" r="2.6"/>${nh(10, 8)}${stem(15, 8, -10)}<circle fill="${ink}" cx="10" cy="-14" r="2.6"/>`;
    case 'slur': return `${nh(-12, 8)}${stem(-7, 8, -10)}${nh(10, 2)}${stem(15, 2, -16)}<path fill="none" stroke="${ink}" stroke-width="2.4" d="M-16 16 Q0 30 16 12"/>`;
    case 'fermata': return `<path fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round" d="M-16 4 A16 16 0 0 1 16 4"/><circle fill="${ink}" cx="0" cy="0" r="3.2"/>`;
    case 'hairpin': return `<path fill="none" stroke="${ink}" stroke-width="3.2" stroke-linecap="round" d="M15 -10 L-14 0 L15 10"/>`;
    case 'and': return `<text x="0" y="10" text-anchor="middle" font-size="30" font-weight="800" fill="#c026d3">&amp;</text>`;
    case 'star': return `<path fill="#facc15" stroke="#b45309" stroke-width="2" d="M0 -16 L5 -5 L17 -4 L8 4 L11 16 L0 9 L-11 16 L-8 4 L-17 -4 L-5 -5 Z"/>`;
    case 'house': return `<path fill="#fde68a" stroke="#b45309" stroke-width="2.5" stroke-linejoin="round" d="M-14 14 V-2 L0 -14 L14 -2 V14 Z"/><rect fill="#b45309" x="-4" y="4" width="8" height="10" rx="1.5"/>`;
    case 'tie': return `${nh(-12, 6)}${stem(-7, 6, -12)}${nh(12, 6)}${stem(17, 6, -12)}<path fill="none" stroke="${ink}" stroke-width="2.6" d="M-8 13 Q0 21 8 13"/>`;
    case 'lantern': return `<path stroke="#78350f" stroke-width="2.5" d="M0 -18 V-12"/><rect fill="#f59e0b" stroke="#78350f" stroke-width="2.5" x="-10" y="-12" width="20" height="24" rx="6"/><rect fill="#fef3c7" x="-5" y="-6" width="10" height="12" rx="3"/>`;
    case 'sun': return `<circle fill="#facc15" cx="0" cy="2" r="9"/><path stroke="#f59e0b" stroke-width="3" stroke-linecap="round" d="M0 -16 v6 M-13 -9 l4 4 M13 -9 l-4 4 M-17 2 h6 M17 2 h-6"/><path stroke="#475569" stroke-width="2.5" d="M-18 12 H18"/>`;
    case 'barline': return `${nh(-14, 8)}${stem(-9, 8, -8)}${nh(-4, 8)}${stem(1, 8, -8)}<path stroke="${ink}" stroke-width="2.6" d="M8 -16 V18"/>${nh(16, 4, '#ef4444')}`;
    case 'metronome': return `<path fill="#fed7aa" stroke="#9a3412" stroke-width="2.5" stroke-linejoin="round" d="M-12 16 L-6 -16 H6 L12 16 Z"/><path class="ck-tick" stroke="#9a3412" stroke-width="2.5" stroke-linecap="round" d="M0 12 L8 -12"/>`;
    case 'fast': return `<text x="0" y="6" text-anchor="middle" font-size="12" font-weight="800" fill="${ink}">♩=144</text><path stroke="#ea580c" stroke-width="2.5" stroke-linecap="round" d="M-16 14 h10 M-10 18 h14"/>`;
    case 'slow': return `<text x="0" y="6" text-anchor="middle" font-size="12" font-weight="800" fill="${ink}">♩=64</text><path fill="none" stroke="#65a30d" stroke-width="2.5" d="M-14 14 q7 -6 14 0 q7 6 14 0"/>`;
    case 'chord': return `${nh(0, 10)}${nh(0, 0)}${nh(0, -10)}${stem(5, 10, -26)}`;
    case 'split': return `<circle fill="#e0e7ff" stroke="#4338ca" stroke-width="2.5" cx="0" cy="0" r="14"/><path fill="#4338ca" d="M0 -14 A14 14 0 0 1 0 14 Z"/>`;
    case 'flower': return `<g fill="#f9a8d4" stroke="#be185d" stroke-width="1.8"><circle cx="0" cy="-9" r="6"/><circle cx="8.5" cy="-3" r="6"/><circle cx="5" cy="7" r="6"/><circle cx="-5" cy="7" r="6"/><circle cx="-8.5" cy="-3" r="6"/></g><circle fill="#facc15" cx="0" cy="0" r="5"/>`;
    case 'bells': return `<g stroke="#92400e" stroke-width="2"><path fill="#fbbf24" d="M-16 8 q0 -14 6 -14 q6 0 6 14 z"/><path fill="#fde047" d="M-3 8 q0 -18 6 -18 q6 0 6 18 z"/><path fill="#facc15" d="M10 8 q0 -12 5 -12 q5 0 5 12 z"/></g>`;
    case 'arrowUp': return `<path fill="#22d3ee" stroke="#0e7490" stroke-width="2.5" stroke-linejoin="round" d="M0 -16 L13 0 H5 V14 H-5 V0 H-13 Z"/>`;
    case 'twoLines': return `<path fill="none" stroke="#22c55e" stroke-width="3.5" stroke-linecap="round" d="M-18 -6 C-8 -18 0 6 18 -10"/><path fill="none" stroke="#3b82f6" stroke-width="3.5" stroke-linecap="round" d="M-18 8 C-6 18 4 -6 18 6"/>`;
    case 'drums': return `<ellipse fill="#fde68a" stroke="#9a3412" stroke-width="2" cx="-9" cy="-2" rx="9" ry="4"/><path fill="#f97316" stroke="#9a3412" stroke-width="2" d="M-18 -2 v10 a9 4 0 0 0 18 0 v-10"/><ellipse fill="#fde68a" stroke="#0e7490" stroke-width="2" cx="10" cy="2" rx="8" ry="3.5"/><path fill="#22d3ee" stroke="#0e7490" stroke-width="2" d="M2 2 v10 a8 3.5 0 0 0 16 0 v-10"/>`;
    default: return `${nh(0, 6)}${stem(5, 6, -14)}`;
  }
}

// ---------------- creatures ----------------
export function chunkyCreature(def, { mood = 'awake', prop = true, celebrate = false } = {}) {
  const look = def.look ?? { shape: 'round', features: [] };
  const c = {
    body: hex(def.colors.body), belly: hex(def.colors.belly),
    wings: def.colors.wings ? hex(def.colors.wings) : hex(def.colors.body), accent: hex(def.colors.accent),
  };
  c.hasNeck = (look.features ?? []).includes('neck');
  const g = nextId('ck');
  const stroke = dark(c.body, 0.38);
  const defs = `<defs>${shadeDef(g, c.body)}${shadeDef(`${g}s`, c.accent)}</defs>`;
  let back = '';
  let front = '';
  let under = '';
  let faceAt = null;
  let shiftX = 0;
  let { body, face: f, w } = bodyShape(look.shape, `url(#${g})`, stroke);
  if (look.shape === 'braid') {
    body = `<path fill="none" stroke="${dark(c.body, 0.35)}" stroke-width="22" stroke-linecap="round" d="M-30 -6 C-30 -40 30 -40 30 -70 C30 -86 14 -96 0 -96"/><path fill="none" stroke="${c.body}" stroke-width="16" stroke-linecap="round" d="M-30 -6 C-30 -40 30 -40 30 -70 C30 -86 14 -96 0 -96"/>`
      + `<path fill="none" stroke="${dark(c.accent, 0.35)}" stroke-width="22" stroke-linecap="round" d="M30 -6 C30 -40 -30 -40 -30 -70 C-30 -86 -14 -96 -4 -98"/><path fill="none" stroke="${c.accent}" stroke-width="16" stroke-linecap="round" d="M30 -6 C30 -40 -30 -40 -30 -70 C-30 -86 -14 -96 -4 -98"/>`
      + `<circle fill="url(#${g})" stroke="${stroke}" stroke-width="3" cx="-34" cy="-96" r="15"/><circle fill="url(#${g}s)" stroke="${dark(c.accent, 0.38)}" stroke-width="3" cx="34" cy="-96" r="15"/>`;
    under = face(-34, -98, { spread: 6, r: 4.5, mood, mouth: false }) + face(34, -98, { spread: 6, r: 4.5, mood, mouth: false });
  }
  for (const name of look.features ?? []) {
    const part = feature(name, c, g);
    if (part.back) back += part.back;
    if (part.front) { if (part.under) under += part.front; else front += part.front; }
    if (part.face) faceAt = part.face;
    if (part.shiftX) shiftX = part.shiftX;
  }
  // Belly patch for shapes that have a clear front.
  const belly = ['round', 'tall', 'pear'].includes(look.shape)
    ? `<ellipse fill="${c.belly}" opacity="0.9" cx="0" cy="${look.shape === 'round' ? -24 : -26}" rx="${Math.round(w * 0.55)}" ry="${look.shape === 'round' ? 14 : 18}"/>`
    : look.shape === 'wide' ? `<ellipse fill="${c.belly}" opacity="0.9" cx="4" cy="-20" rx="26" ry="10"/>` : '';
  const sheen = look.shape === 'braid' ? '' : `<ellipse class="ck-sheen" cx="${-w * 0.38}" cy="${(bodyShape(look.shape).top) * 0.72}" rx="${w * 0.22}" ry="${w * 0.12}" transform="rotate(-28 ${-w * 0.38} ${(bodyShape(look.shape).top) * 0.72})"/>`;
  const fa = faceAt ?? f;
  const faceSvg = fa ? face(fa.x, fa.y, { spread: fa.spread ?? 13, r: fa.r ?? 8.5, mood, kind: look.eyes === 'calm' ? 'calm' : 'big' }) : '';
  const beak = (look.features ?? []).includes('beak') && !(look.features ?? []).includes('neck')
    ? `<path fill="${c.accent}" stroke="${dark(c.accent, 0.35)}" stroke-width="2" stroke-linejoin="round" d="M${(fa?.x ?? 0) - 6} ${(fa?.y ?? -50) + 10} L${fa?.x ?? 0} ${(fa?.y ?? -50) + 18} L${(fa?.x ?? 0) + 6} ${(fa?.y ?? -50) + 10} Z"/>` : '';
  const zzz = mood === 'awake' ? '' : `<g class="ck-zzz"><text x="34" y="-92">z</text><text x="44" y="-106" font-size="15">z</text></g>`;
  const propBadge = prop && look.prop
    ? `<g class="ck-prop" transform="translate(${look.shape === 'braid' ? 0 : 52} -16)"><circle r="20" class="ck-badge"/>${propSvg(look.prop)}</g>` : '';
  const burst = celebrate ? '<g class="ck-burst"><circle r="62" cx="0" cy="-50"/></g>' : '';
  const behavior = def.behavior?.type ?? 'idle';
  return `<svg class="chunky ck-${def.id} ${mood}${celebrate ? ' celebrate' : ''}" viewBox="-76 -128 152 140" role="img" aria-label="${def.name}${mood === 'awake' ? '' : ' (asleep)'}">${defs}
    <ellipse class="ck-ground" cx="0" cy="2" rx="${Math.min(56, w + 10)}" ry="9"/>
    ${burst}
    <g class="ck-motion ckb-${behavior}"><g transform="translate(${shiftX} 0)">${back}${body}${belly}${under}${sheen}${front}${beak}${faceSvg}</g></g>
    ${propBadge}${zzz}</svg>`;
}

// ---------------- zone landmarks (park entrances) ----------------
// viewBox 0 0 200 150: an island plot with depth, a landmark and decoration.
function plot(color, deep) {
  return `<ellipse cx="100" cy="122" rx="92" ry="24" fill="${deep}"/>
    <rect x="8" y="108" width="184" height="14" fill="${deep}"/>
    <ellipse cx="100" cy="108" rx="92" ry="24" fill="${color}"/>
    <ellipse cx="78" cy="100" rx="48" ry="9" fill="#ffffff" opacity="0.28"/>`;
}

const LANDMARKS = {
  'pitch-grove': (z) => `${plot('#8fdca4', '#3f9b62')}
    <rect x="90" y="62" width="20" height="46" rx="6" fill="#a16207" stroke="#713f12" stroke-width="3"/>
    <circle cx="100" cy="50" r="40" fill="#34b26b" stroke="#1f7f50" stroke-width="3"/>
    <circle cx="70" cy="62" r="24" fill="#3fc27a" stroke="#1f7f50" stroke-width="3"/>
    <circle cx="130" cy="62" r="24" fill="#3fc27a" stroke="#1f7f50" stroke-width="3"/>
    <ellipse cx="86" cy="34" rx="16" ry="8" fill="#ffffff" opacity="0.3"/>
    <g fill="#1f3b36"><ellipse cx="82" cy="58" rx="5" ry="4" transform="rotate(-20 82 58)"/><path d="M86 58 V44" stroke="#1f3b36" stroke-width="2"/>
    <ellipse cx="116" cy="42" rx="5" ry="4" transform="rotate(-20 116 42)"/><path d="M120 42 V28" stroke="#1f3b36" stroke-width="2"/></g>
    <circle cx="146" cy="104" r="7" fill="#f9a8d4"/><circle cx="58" cy="110" r="6" fill="#fde047"/>`,
  'rhythm-valley': () => `${plot('#ffc7a8', '#d4582c')}
    <rect x="58" y="52" width="84" height="56" fill="#ff8a5c" stroke="#9a3412" stroke-width="3"/>
    <ellipse cx="100" cy="108" rx="42" ry="10" fill="#f97316" stroke="#9a3412" stroke-width="3"/>
    <path d="M58 60 L100 104 L142 60 M58 104 L100 60 L142 104" stroke="#fde68a" stroke-width="4" fill="none"/>
    <ellipse cx="100" cy="52" rx="42" ry="12" fill="#fff4e0" stroke="#9a3412" stroke-width="3"/>
    <path d="M118 30 L142 50 M82 30 L58 50" stroke="#713f12" stroke-width="5" stroke-linecap="round"/>
    <circle cx="118" cy="28" r="6" fill="#fde68a" stroke="#713f12" stroke-width="2.5"/><circle cx="82" cy="28" r="6" fill="#fde68a" stroke="#713f12" stroke-width="2.5"/>
    <rect x="90" y="80" width="20" height="28" rx="10" fill="#7c2d12"/>`,
  'harmony-highlands': () => `${plot('#cbbdf7', '#5b42b8')}
    <path d="M24 112 L84 30 L120 72 L140 50 L184 112 Z" fill="#a594ef" stroke="#4c1d95" stroke-width="3" stroke-linejoin="round"/>
    <path d="M70 50 L84 30 L98 48 L90 44 L84 52 L76 46 Z" fill="#ffffff"/>
    <rect x="64" y="76" width="72" height="8" rx="2" fill="#f5f3ff" stroke="#4c1d95" stroke-width="2.5"/>
    <path d="M60 76 L100 58 L140 76 Z" fill="#f5f3ff" stroke="#4c1d95" stroke-width="2.5" stroke-linejoin="round"/>
    <g fill="#ede9fe" stroke="#4c1d95" stroke-width="2.5"><rect x="70" y="84" width="10" height="22"/><rect x="88" y="84" width="10" height="22"/><rect x="104" y="84" width="10" height="22"/><rect x="120" y="84" width="10" height="22"/></g>
    <rect x="62" y="104" width="76" height="7" rx="2" fill="#f5f3ff" stroke="#4c1d95" stroke-width="2.5"/>`,
  'scale-caverns': () => `${plot('#9fe1f0', '#16809b')}
    <path d="M36 110 C36 50 70 26 100 26 C130 26 164 50 164 110 Z" fill="#5b6b8c" stroke="#1e293b" stroke-width="3"/>
    <path d="M70 110 C70 76 84 62 100 62 C116 62 130 76 130 110 Z" fill="#1e293b"/>
    <g stroke="#0e7490" stroke-width="2.5" stroke-linejoin="round">
      <path d="M78 110 l6 -16 l6 16 z" fill="#67e8f9"/><path d="M90 110 l6 -24 l6 24 z" fill="#22d3ee"/><path d="M102 110 l6 -32 l6 32 z" fill="#a5f3fc"/><path d="M114 110 l5 -40 l5 40 z" fill="#67e8f9"/></g>
    <path d="M44 70 l8 -22 l8 22 z M146 74 l7 -18 l7 18 z" fill="#c4b5fd" stroke="#6d28d9" stroke-width="2.5" stroke-linejoin="round"/>`,
  'composition-kingdom': () => `${plot('#f9c2d0', '#b8475f')}
    <rect x="56" y="54" width="88" height="56" fill="#fde2ea" stroke="#9f1239" stroke-width="3"/>
    <rect x="44" y="40" width="26" height="70" fill="#fbcfe8" stroke="#9f1239" stroke-width="3"/>
    <rect x="130" y="40" width="26" height="70" fill="#fbcfe8" stroke="#9f1239" stroke-width="3"/>
    <path d="M40 42 L57 18 L74 42 Z M126 42 L143 18 L160 42 Z" fill="#e8738f" stroke="#9f1239" stroke-width="3" stroke-linejoin="round"/>
    <path d="M86 54 L100 24 L114 54 Z" fill="#e8738f" stroke="#9f1239" stroke-width="3" stroke-linejoin="round"/>
    <path d="M100 24 V8" stroke="#9f1239" stroke-width="2.5"/><path d="M100 8 L116 13 L100 18 Z" fill="#facc15" stroke="#9f1239" stroke-width="2"/>
    <path d="M88 110 V88 a12 12 0 0 1 24 0 V110 Z" fill="#9f1239"/>
    <g fill="#1f3b36"><ellipse cx="62" cy="70" rx="4" ry="3"/><path d="M65 70 V60" stroke="#1f3b36" stroke-width="2"/><ellipse cx="140" cy="66" rx="4" ry="3"/><path d="M143 66 V56" stroke="#1f3b36" stroke-width="2"/></g>`,
  settlement: () => `${plot('#ffe2a1', '#b8821b')}
    <rect x="66" y="64" width="68" height="46" rx="4" fill="#fff7e6" stroke="#92400e" stroke-width="3"/>
    <path d="M56 68 L100 30 L144 68 Z" fill="#f97316" stroke="#9a3412" stroke-width="3" stroke-linejoin="round"/>
    <rect x="92" y="82" width="16" height="28" rx="3" fill="#b45309"/>
    <rect x="72" y="74" width="14" height="14" rx="2" fill="#bae6fd" stroke="#92400e" stroke-width="2.5"/>
    <rect x="114" y="74" width="14" height="14" rx="2" fill="#bae6fd" stroke="#92400e" stroke-width="2.5"/>
    <g stroke="#92400e" stroke-width="2.5"><path d="M26 112 V96 M38 114 V98 M162 114 V98 M174 112 V96 M22 102 H42 M158 102 H178"/></g>
    <circle cx="150" cy="96" r="6" fill="#f472b6"/><circle cx="48" cy="96" r="6" fill="#a3e635"/>`,
};

export function zoneLandmark(zoneId) {
  const draw = LANDMARKS[zoneId];
  return draw ? `<svg class="landmark lm-${zoneId}" viewBox="0 0 200 140" aria-hidden="true">${draw()}</svg>` : '';
}

// The player's little marker for brief travel between entrances.
export function travellerSvg() {
  return `<svg viewBox="-20 -40 40 44" aria-hidden="true"><ellipse cx="0" cy="2" rx="12" ry="3.5" fill="rgba(31,59,54,.25)"/>
    <circle cx="0" cy="-16" r="15" fill="#ffc24b" stroke="#b8821b" stroke-width="2.5"/>
    <circle cx="-5" cy="-19" r="2.6" fill="#1f3b36"/><circle cx="5" cy="-19" r="2.6" fill="#1f3b36"/>
    <path d="M-4 -11 q4 4 8 0" stroke="#1f3b36" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M6 -34 v-6 l7 2" stroke="#1f3b36" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
}
