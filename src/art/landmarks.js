// Landmark illustrations for the map (presentation only). Each draws at its
// own origin, standing on y = 0; the map composer translates it to a place.

export function cottage({ roof = '#e86a8a', wall = '#fff4dc', door = '#8b5e34', w = 120 } = {}) {
  const h = w * 0.62;
  return `<g class="lm-cottage">
    <ellipse class="lm-shadow" cx="0" cy="4" rx="${w * 0.72}" ry="${w * 0.14}"/>
    <rect fill="${wall}" x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="6"/>
    <rect fill="#000" opacity="0.06" x="${w * 0.15}" y="${-h}" width="${w * 0.35}" height="${h}"/>
    <path fill="${roof}" d="M${-w * 0.62} ${-h + 4} L0 ${-h - w * 0.52} L${w * 0.62} ${-h + 4} Z"/>
    <path fill="#000" opacity="0.12" d="M0 ${-h - w * 0.52} L${w * 0.62} ${-h + 4} L${w * 0.2} ${-h + 4} Z"/>
    <rect fill="${door}" x="${-w * 0.1}" y="${-h * 0.62}" width="${w * 0.2}" height="${h * 0.62}" rx="${w * 0.1}"/>
    <rect class="lm-window" x="${-w * 0.4}" y="${-h * 0.7}" width="${w * 0.18}" height="${w * 0.16}" rx="3"/>
    <rect class="lm-window" x="${w * 0.22}" y="${-h * 0.7}" width="${w * 0.18}" height="${w * 0.16}" rx="3"/>
  </g>`;
}

// Home Settlement: cottage, fence, garden plot, a few of the player's items.
export function settlement(itemIcons = []) {
  const fence = [];
  for (let i = -6; i <= 6; i++) fence.push(`<rect x="${i * 20 - 3}" y="-20" width="6" height="22" rx="2"/>`);
  // The player's decorations peek out on both sides of the cottage.
  const spots = [[-112, 18], [118, 22], [-146, 46], [150, 50], [-84, 52], [94, 56]];
  const items = itemIcons.slice(0, 6).map((icon, i) => `<text x="${spots[i][0]}" y="${spots[i][1]}" font-size="30" text-anchor="middle">${icon}</text>`).join('');
  return `<g class="lm-settlement">
    <ellipse fill="#c9e88f" cx="0" cy="34" rx="160" ry="44"/>
    <ellipse fill="#b4dc78" cx="0" cy="34" rx="130" ry="32"/>
    <g transform="translate(-10 0)">${cottage({ roof: '#ff8f6b', w: 130 })}</g>
    <path fill="#8b5e34" d="M38 -128 h16 v30 h-16 z"/>
    <g class="lm-smoke"><circle cx="46" cy="-140" r="8"/><circle cx="52" cy="-158" r="10"/><circle cx="44" cy="-178" r="12"/></g>
    <g class="lm-fence" fill="#ffe9a8" transform="translate(0 70)">${fence.join('')}<rect x="-125" y="-14" width="250" height="5" rx="2"/></g>
    <g class="lm-garden">${items}</g>
  </g>`;
}

export function workshop() {
  const keys = [];
  for (let i = 0; i < 9; i++) keys.push(`<rect x="${-63 + i * 14}" y="-80" width="13" height="26" fill="#fff" rx="2"/>`);
  for (const i of [0, 1, 3, 4, 5, 7]) keys.push(`<rect x="${-55 + i * 14}" y="-80" width="8" height="15" fill="#2a1b4e" rx="1.5"/>`);
  return `<g class="lm-workshop">
    <ellipse class="lm-shadow" cx="0" cy="4" rx="100" ry="18"/>
    <rect fill="#fff1e0" x="-70" y="-100" width="140" height="100" rx="8"/>
    <path fill="#c96fd8" d="M-86 -96 L0 -168 L86 -96 Z"/>
    <path fill="#000" opacity="0.12" d="M0 -168 L86 -96 L30 -96 Z"/>
    <rect fill="#8b5e34" x="40" y="-170" width="18" height="40"/>
    <g class="lm-notes-rise"><text x="44" y="-178">♪</text><text x="56" y="-196">♫</text><text x="40" y="-214">♪</text></g>
    <g>${keys.join('')}</g>
    <path fill="#ffd166" d="M-70 -54 h140 v6 h-140 z"/>
    <rect fill="#7b4fd6" x="-14" y="-44" width="28" height="44" rx="14"/>
    <rect class="lm-window" x="-56" y="-40" width="26" height="22" rx="4"/>
    <rect class="lm-window" x="30" y="-40" width="26" height="22" rx="4"/>
  </g>`;
}

export function hall() {
  const cols = [];
  for (let i = 0; i < 6; i++) cols.push(`<rect x="${-75 + i * 28}" y="-96" width="14" height="80" rx="5" fill="#fbf7ff"/><rect x="${-77 + i * 28}" y="-98" width="18" height="6" fill="#e2d8ff"/>`);
  return `<g class="lm-hall">
    <ellipse class="lm-shadow" cx="0" cy="4" rx="118" ry="20"/>
    <path fill="#d9cdf7" d="M-110 0 h220 v-8 h-12 v-8 h-196 v8 h-12 z"/>
    <rect fill="#cbbdf5" x="-92" y="-96" width="184" height="80"/>
    ${cols.join('')}
    <path fill="#efe8ff" d="M-100 -96 L0 -150 L100 -96 Z"/>
    <path fill="none" stroke="#b9a8f2" stroke-width="4" d="M-100 -96 L0 -150 L100 -96 Z"/>
    <text class="lm-numerals" x="0" y="-108" text-anchor="middle">I · IV · V</text>
    <circle class="lm-orb" cx="0" cy="-160" r="10"/>
  </g>`;
}

export function observatory() {
  const dots = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dots.push(`<circle cx="${(Math.cos(a) * 64).toFixed(1)}" cy="${(Math.sin(a) * 64).toFixed(1)}" r="${i === 0 ? 7 : 4.5}"/>`);
  }
  return `<g class="lm-observatory">
    <ellipse class="lm-shadow" cx="0" cy="4" rx="96" ry="16"/>
    <path fill="#6d5aa8" d="M-80 0 L-70 -70 H70 L80 0 Z"/>
    <path fill="#000" opacity="0.15" d="M20 -70 H70 L80 0 H26 Z"/>
    <path fill="#e9e4ff" d="M-76 -70 a76 70 0 0 1 152 0 Z"/>
    <path fill="#c9bdf5" d="M-8 -138 h16 v68 h-16 z"/>
    <g transform="translate(26 -118) rotate(-38)"><rect fill="#ffd166" x="-10" y="-10" width="76" height="20" rx="8"/><rect fill="#2a1b4e" x="60" y="-12" width="8" height="24" rx="3"/></g>
    <rect class="lm-window" x="-16" y="-48" width="32" height="48" rx="16"/>
    <g class="lm-ring" transform="translate(0 -190)">
      <circle class="lm-ring-line" r="64"/>${dots.join('')}
    </g>
  </g>`;
}

// Habitats: a little home around each creature.
export const habitat = {
  arpeggio: () => `<g class="lm-habitat">
    <ellipse fill="#a77c52" cx="0" cy="8" rx="84" ry="22"/><ellipse fill="#c99a68" cx="0" cy="2" rx="70" ry="16"/>
    <g class="lm-steps"><rect x="58" y="-24" width="22" height="10" rx="3"/><rect x="74" y="-44" width="22" height="10" rx="3"/><rect x="90" y="-64" width="22" height="10" rx="3"/></g>
    <g class="lm-notes-rise"><text x="70" y="-36">♪</text><text x="96" y="-74">♪</text></g></g>`,
  fermata: () => `<g class="lm-habitat">
    <ellipse fill="#7c8a99" cx="0" cy="6" rx="96" ry="24"/><ellipse fill="#9aa9b8" cx="-6" cy="0" rx="82" ry="18"/>
    <ellipse fill="#6fbf73" cx="-50" cy="-4" rx="26" ry="8"/><ellipse fill="#6fbf73" cx="54" cy="0" rx="20" ry="7"/>
    <g class="lm-fermata-sign" transform="translate(-74 -40)"><path d="M-16 0 a16 16 0 0 1 32 0"/><circle cx="0" cy="-3" r="3.5"/></g></g>`,
  legato: () => `<g class="lm-habitat">
    <ellipse class="lm-pond" cx="0" cy="4" rx="110" ry="34"/>
    <ellipse class="lm-pond-shine" cx="-26" cy="-4" rx="44" ry="8"/>
    <g class="lm-reeds" stroke="#2f8a57" stroke-width="4" stroke-linecap="round"><path d="M92 6 q4 -40 -4 -56 M100 8 q8 -30 4 -46 M-100 8 q-6 -34 2 -50"/></g>
    <g class="lm-lily"><ellipse fill="#5fb878" cx="64" cy="14" rx="14" ry="5"/><circle fill="#ffb3cf" cx="64" cy="10" r="4"/></g></g>`,
  staccato: () => `<g class="lm-habitat">
    <ellipse fill="#7a5a3a" cx="0" cy="8" rx="98" ry="24"/>
    <g class="lm-drum lm-drum-a" transform="translate(-74 -4)"><rect fill="#e86a8a" x="-18" y="-30" width="36" height="30" rx="4"/><ellipse fill="#fff1e0" cx="0" cy="-30" rx="18" ry="6"/></g>
    <g class="lm-drum lm-drum-b" transform="translate(78 0)"><rect fill="#ffd166" x="-15" y="-24" width="30" height="24" rx="4"/><ellipse fill="#fff1e0" cx="0" cy="-24" rx="15" ry="5"/></g>
    <g class="lm-mushroom" transform="translate(54 -6)"><rect fill="#fff1e0" x="-4" y="-18" width="8" height="18" rx="3"/><ellipse fill="#ff7b9c" cx="0" cy="-18" rx="16" ry="10"/></g></g>`,
};
