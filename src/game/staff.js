// Pitched notation: a five-line treble staff rendered as an SVG string.
// Pure module (Node-testable). Shows a key signature and one or more chords
// (or single notes) as stacked whole notes with correct accidentals, ledger
// lines and second-interval offsets. Each note carries classes so the
// activities can highlight what changed, the root and the bass.
import { LETTERS, accidentalText, noteName } from '../core/theory.js';

export const MIN_SCALE = 0.75; // smallest on-screen scale before the staff scrolls
const GAP = 10;             // distance between staff lines
const TOP = 34;             // y of the top line (F5)
const BOTTOM = TOP + 4 * GAP;

// Diatonic staff step: 0 = E4 (bottom line), 2 = G4, 8 = F5 (top line).
export const staffStep = (n) => n.octave * 7 + n.letter - (4 * 7 + 2);
export const stepY = (step) => BOTTOM - step * (GAP / 2);

// Treble-clef positions of key-signature accidentals (standard order).
const SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4];  // F5 C5 G5 D5 A4 E5 B4
const FLAT_STEPS = [4, 7, 3, 6, 2, 5, 1];   // B4 E5 A4 D5 G4 C5 F4

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;

// Stylised G clef drawn as a path (no music font needed on the device).
function trebleClef(x) {
  const g = stepY(2); // the G line the clef curls around
  return `<path class="clef" transform="translate(${x} 0)" d="M14 ${BOTTOM + 14} C 14 ${BOTTOM + 20} 5 ${BOTTOM + 20} 6 ${BOTTOM + 13}`
    + ` M14 ${BOTTOM + 14} L 14 ${TOP - 12} C 23 ${TOP - 6} 21 ${TOP + 8} 11 ${TOP + 17}`
    + ` C 0 ${TOP + 27} 3 ${BOTTOM + 1} 14 ${BOTTOM + 1} C 25 ${BOTTOM + 1} 25 ${g - 5} 14 ${g - 5} C 7 ${g - 5} 7 ${g + 4} 13 ${g + 4}"/>`
    + `<circle class="clef-dot" cx="${x + 6.5}" cy="${BOTTOM + 13}" r="2.6"/>`;
}

function accidentalGlyph(acc, x, y, cls = 'acc') {
  const txt = accidentalText(acc, { natural: true });
  const dy = acc < 0 ? 3 : 5;
  return `<text class="${cls}" x="${r1(x)}" y="${r1(y + dy)}" font-size="${Math.abs(acc) > 1 ? 13 : 17}" text-anchor="middle">${txt}</text>`;
}

// options:
//   keySig: { kind: 'sharp'|'flat'|'none', count }
//   chords: [{ notes: [pitched], label?, sub?, classes?: [string per note], cls? }]
//   chordGap: horizontal space per chord
// Accidentals follow the notes as written; with a key signature, notes that
// already match it are drawn without a repeated accidental, and a note that
// contradicts it gets its accidental (or a natural).
export function renderStaff({ keySig = null, chords = [], chordGap = 74, aria = '' } = {}) {
  const sigAcc = new Map(); // letter -> accidental from the key signature
  if (keySig && keySig.kind !== 'none') {
    const order = keySig.kind === 'sharp' ? ['F', 'C', 'G', 'D', 'A', 'E', 'B'] : ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
    order.slice(0, keySig.count).forEach((l) => sigAcc.set(LETTERS.indexOf(l), keySig.kind === 'sharp' ? 1 : -1));
  }
  const sigWidth = keySig && keySig.kind !== 'none' ? keySig.count * 10 + 8 : 0;
  const startX = 46 + sigWidth + 22;
  const width = Math.max(160, startX + chords.length * chordGap);
  const height = 132;
  // Readable floor: 75% of the drawing's own width. Short staffs (a chord or
  // two) always fit a 320 px phone whole; long ones (seven chords) scroll.
  const parts = [`<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.round(width * MIN_SCALE)}px" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(aria)}">`];
  for (let i = 0; i < 5; i++) parts.push(`<line class="staff-line" x1="4" y1="${TOP + i * GAP}" x2="${width - 4}" y2="${TOP + i * GAP}"/>`);
  parts.push(trebleClef(8));
  if (sigWidth) {
    const steps = keySig.kind === 'sharp' ? SHARP_STEPS : FLAT_STEPS;
    for (let i = 0; i < keySig.count; i++) parts.push(accidentalGlyph(keySig.kind === 'sharp' ? 1 : -1, 46 + i * 10, stepY(steps[i]), 'acc keysig'));
  }

  chords.forEach((ch, ci) => {
    const cx = startX + ci * chordGap + chordGap / 2 - 10;
    const items = ch.notes.map((n, i) => ({ n, i, step: staffStep(n), cls: ch.classes?.[i] ?? '' }))
      .sort((a, b) => a.step - b.step || a.n.acc - b.n.acc);
    // seconds: the upper of two adjacent notes moves to the right
    let prev = null;
    for (const it of items) {
      it.dx = prev && it.step - prev.step === 1 && prev.dx === 0 ? 13 : 0;
      prev = it;
    }
    const g = [];
    // ledger lines
    const lo = Math.min(...items.map((it) => it.step)), hi = Math.max(...items.map((it) => it.step));
    for (let s = -2; s >= lo; s -= 2) g.push(`<line class="ledger" x1="${cx - 10}" y1="${stepY(s)}" x2="${cx + 23}" y2="${stepY(s)}"/>`);
    for (let s = 10; s <= hi; s += 2) g.push(`<line class="ledger" x1="${cx - 10}" y1="${stepY(s)}" x2="${cx + 23}" y2="${stepY(s)}"/>`);
    // accidentals: top to bottom, stagger columns when they would collide
    const placed = [];
    for (const it of [...items].reverse()) {
      if (it.n.acc === (sigAcc.get(it.n.letter) ?? 0)) continue; // already implied (natural when it cancels the signature)
      let col = 0;
      while (placed.some((p) => p.col === col && Math.abs(p.step - it.step) < 6)) col++;
      placed.push({ col, step: it.step });
      g.push(accidentalGlyph(it.n.acc, cx - 13 - col * 11, stepY(it.step), `acc ${it.cls}`));
    }
    for (const it of items) {
      const x = cx + it.dx, y = stepY(it.step);
      g.push(`<g class="sn ${it.cls}" data-i="${it.i}"><ellipse cx="${r1(x)}" cy="${r1(y)}" rx="6.8" ry="4.7" transform="rotate(-22 ${r1(x)} ${r1(y)})"/>`
        + `<title>${esc(noteName(it.n, { octave: true }))}</title></g>`);
    }
    if (ch.label) g.push(`<text class="chord-label" x="${cx + 6}" y="${BOTTOM + 34}" text-anchor="middle" font-size="15" font-weight="bold">${esc(ch.label)}</text>`);
    if (ch.sub) g.push(`<text class="chord-sub" x="${cx + 6}" y="${BOTTOM + 50}" text-anchor="middle" font-size="11">${esc(ch.sub)}</text>`);
    parts.push(`<g class="staff-chord ${ch.cls ?? ''}" data-chord="${ci}">${g.join('')}</g>`);
  });
  parts.push('</svg>');
  return parts.join('');
}
