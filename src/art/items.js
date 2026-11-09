// Settlement decorations as SVG (presentation only). Each stands on y = 0 at
// x = 0 and is about 70 units wide, to sit on one isometric tile.
const sh = (rx = 30) => `<ellipse class="it-shadow" cx="0" cy="2" rx="${rx}" ry="${rx * 0.3}"/>`;

export const ITEM_ART = {
  'note-tree': () => `${sh(26)}<rect fill="#8b5e34" x="-5" y="-34" width="10" height="36" rx="3"/>
    <circle fill="#3f9b62" cx="0" cy="-58" r="30"/><circle fill="#57b878" cx="-9" cy="-66" r="18"/>
    <circle class="it-glow" fill="#ffd166" cx="12" cy="-62" r="6"/><circle class="it-glow" fill="#ffd166" cx="-14" cy="-46" r="5"/>
    <text x="4" y="-40" font-size="16" fill="#fff6d8">♪</text>`,
  'mushroom-house': () => `${sh(30)}<rect fill="#fff1e0" x="-20" y="-40" width="40" height="42" rx="10"/>
    <rect fill="#8b5e34" x="-7" y="-20" width="14" height="22" rx="7"/><circle fill="#7ec8ff" cx="10" cy="-30" r="5"/>
    <path fill="#ff6f91" d="M-38 -36 q38 -52 76 0 z"/><circle fill="#fff" cx="-14" cy="-52" r="5"/><circle fill="#fff" cx="12" cy="-58" r="6"/><circle fill="#fff" cx="22" cy="-44" r="3.5"/>`,
  'flower-patch': () => `${sh(30)}<ellipse fill="#5fb878" cx="0" cy="-4" rx="30" ry="10"/>
    ${[[-18, -14, '#ff7b9c'], [-4, -20, '#ffd166'], [10, -12, '#c98bff'], [20, -18, '#fff'], [-10, -8, '#7ef0ff'], [4, -6, '#ff9f43']]
    .map(([x, y, c]) => `<path stroke="#2f8a57" stroke-width="2" d="M${x} ${y + 10} v-8"/><circle fill="${c}" cx="${x}" cy="${y}" r="5"/><circle fill="#ffe9a8" cx="${x}" cy="${y}" r="2"/>`).join('')}`,
  'stone-arch': () => `${sh(34)}<path fill="#b9a8f2" d="M-32 0 v-44 a32 32 0 0 1 64 0 v44 h-14 v-44 a18 18 0 0 0 -36 0 v44 z"/>
    <path fill="#d9cdf7" d="M-32 -44 a32 32 0 0 1 32 -32 v14 a18 18 0 0 0 -18 18 z"/><circle class="it-glow" fill="#ffd166" cx="0" cy="-80" r="5"/>`,
  'harp-statue': () => `${sh(28)}<rect fill="#d9cdf7" x="-24" y="-12" width="48" height="14" rx="3"/>
    <path fill="none" stroke="#ffd166" stroke-width="7" stroke-linecap="round" d="M-14 -14 v-60 q30 -10 30 34 l-16 26"/>
    <path stroke="#fff6d8" stroke-width="1.6" d="M-8 -16 v-52 M-2 -16 v-48 M4 -18 v-40 M10 -24 v-24"/>`,
  crystal: () => `${sh(24)}<path fill="#8e7bff" d="M0 -72 l16 26 l-6 46 h-20 l-6 -46 z"/><path fill="#c9b8ff" d="M0 -72 l-16 26 l6 46 h10 z"/>
    <path fill="#7ef0ff" opacity="0.8" d="M18 -40 l8 12 l-3 26 h-8 l-3 -26 z"/><circle class="it-glow" fill="#ffffff" cx="-2" cy="-50" r="3"/>`,
  'rainbow-flag': () => `${sh(18)}<rect fill="#8b5e34" x="-3" y="-80" width="5" height="82" rx="2"/>
    ${['#ff7b9c', '#ff9f43', '#ffd166', '#6ee7a0', '#7ec8ff', '#c98bff'].map((c, i) => `<rect class="it-flag" fill="${c}" x="2" y="${-78 + i * 6}" width="40" height="6"/>`).join('')}`,
  'drum-circle': () => `${sh(36)}${[[-22, -2], [22, -2], [0, -12], [0, 8]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><rect fill="${i % 2 ? '#d9a05b' : '#b9a8f2'}" x="-12" y="-22" width="24" height="22" rx="3"/><ellipse fill="#fff3d6" cx="0" cy="-22" rx="12" ry="4"/></g>`).join('')}`,
  'chord-chime': () => `${sh(30)}<rect fill="#8b5e34" x="-34" y="-74" width="68" height="6" rx="3"/><rect fill="#8b5e34" x="-34" y="-74" width="5" height="76"/><rect fill="#8b5e34" x="29" y="-74" width="5" height="76"/>
    ${[[-16, 30, '#ff8fb3'], [0, 38, '#ffd166'], [16, 24, '#7ef0ff']].map(([x, l, c]) => `<path stroke="#d8ccff" stroke-width="2" d="M${x} -68 v${l}"/><path class="it-chime" fill="${c}" d="M${x - 7} ${-68 + l + 12} q7 -18 14 0 z"/>`).join('')}`,
  'seventh-tower': () => `${sh(26)}${['#ff8fb3', '#ffd166', '#6ee7a0', '#8e7bff'].map((c, i) => `<rect fill="${c}" x="${-22 + i * 3}" y="${-24 - i * 22}" width="${44 - i * 6}" height="24" rx="5"/>`).join('')}
    <text x="0" y="-48" font-size="18" text-anchor="middle" fill="#2a1b4e" font-weight="bold">7</text><path class="it-glow" fill="#fff" d="M0 -112 l6 10 l-6 10 l-6 -10 z"/>`,
  'cadence-bridge': () => `${sh(40)}<path fill="none" stroke="#b9855a" stroke-width="10" stroke-linecap="round" d="M-38 0 q38 -50 76 0"/>
    <path fill="none" stroke="#8b5e34" stroke-width="3" d="M-34 -12 q34 -42 68 0"/>
    <text x="-30" y="-34" font-size="13" fill="#fff6d8" font-weight="bold">V</text><text x="22" y="-34" font-size="13" fill="#fff6d8" font-weight="bold">I</text>`,
  'fifths-lantern': () => `${sh(20)}<rect fill="#5b4a8a" x="-3" y="-66" width="6" height="68" rx="2"/>
    <circle class="it-glow" fill="#ffb347" cx="0" cy="-74" r="13"/>${Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<circle fill="#ffd166" cx="${(Math.cos(a) * 21).toFixed(1)}" cy="${(-74 + Math.sin(a) * 21).toFixed(1)}" r="2.4"/>`;
  }).join('')}`,
};

export function itemSvg(itemId) {
  return (ITEM_ART[itemId] ?? (() => `${sh(20)}<rect fill="#fff" x="-16" y="-32" width="32" height="32" rx="6"/>`))();
}
