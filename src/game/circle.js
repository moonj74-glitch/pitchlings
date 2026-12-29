// Circle of Fifths model: how the selected key relates to every position.
// Pure module — Node-tested.
//
// Outer ring = major keys, inner ring = their relative minors. For a key at
// position i: I is outer i, V is outer i+1 (clockwise), IV is outer i-1;
// vi is inner i (relative minor), iii is inner i+1, ii is inner i-1. So the
// six major/minor diatonic chords form one wedge of three neighbouring
// positions. (vii° is diminished and has no place on the circle.)
import { CIRCLE, circleIndexOf, parseNote, noteName } from '../core/theory.js';

const mod = (n, m) => ((n % m) + m) % m;

// Spelled id (as stored in theory.key) for a circle position, honouring the
// current spelling when it is the enharmonic alternative (G♭ vs F♯).
export function keyIdAt(index, preferAlt = false) {
  const c = CIRCLE[mod(index, 12)];
  const n = preferAlt && c.alt ? c.alt : c.tonic;
  return `${'CDEFGAB'[n.letter]}${n.acc > 0 ? '#' : n.acc < 0 ? 'b' : ''}`;
}

// A chord's root spelled the way the key spells it (V of C♯ major is G♯, not A♭): letters up, half steps up.
const HALF = [0, 2, 4, 5, 7, 9, 11];
const spelled = (tonic, letters, half) => {
  const letter = mod(tonic.letter + letters, 7);
  const acc = mod(HALF[tonic.letter] + tonic.acc + half - HALF[letter] + 6, 12) - 6;
  return { letter, acc };
};

export function circleLayout(keyId) {
  const tonic = parseNote(keyId);
  const i = circleIndexOf(tonic);
  const rel = (k) => mod(k - i, 12);
  return CIRCLE.map((c, k) => {
    const r = rel(k);
    const outer = r === 0 ? 'I' : r === 1 ? 'V' : r === 11 ? 'IV' : null;
    const inner = r === 0 ? 'vi' : r === 1 ? 'iii' : r === 11 ? 'ii' : null;
    const usual = noteName(c.tonic), other = c.alt ? noteName(c.alt) : null;
    const major = outer === 'V' ? noteName(spelled(tonic, 4, 7)) : outer === 'IV' ? noteName(spelled(tonic, 3, 5)) : usual;
    const minor = inner === 'vi' ? spelled(tonic, 5, 9) : inner === 'iii' ? spelled(tonic, 2, 4) : inner === 'ii' ? spelled(tonic, 1, 2) : c.relativeMinor;
    return {
      index: k,
      major,
      majorAlt: major === usual ? other : usual,
      altKey: major !== usual && major === other, // a tap chooses the spelling that is shown
      minorLabel: `${noteName(minor)}m`,
      steps: r <= 6 ? r : r - 12, // fifths away: + clockwise (sharper), − counter-clockwise (flatter)
      outerRole: outer,
      innerRole: inner,
      selected: r === 0,
    };
  });
}

// Plain-language relation of another key to the selected one.
export function relationTo(keyId, otherIndex) {
  const i = circleIndexOf(parseNote(keyId));
  const r = mod(otherIndex - i, 12);
  if (r === 0) return 'the selected key';
  if (r === 1) return 'its dominant (V): one step clockwise, one more sharp or one fewer flat';
  if (r === 11) return 'its subdominant (IV): one step counter-clockwise';
  if (r === 6) return 'the farthest key: opposite side of the circle';
  const n = r <= 6 ? r : 12 - r;
  return `${n} fifths ${r <= 6 ? 'clockwise (sharper)' : 'counter-clockwise (flatter)'}`;
}

export const LANTERN_KEYS = 6;
// Visiting keys: a shard for each new key; six keys unlock the Fifths Lantern.
export function recordKeyVisit(theory, keyId) {
  const earned = { shards: 0, unlocks: [], isNew: false };
  if (!theory.keysVisited.includes(keyId)) {
    theory.keysVisited.push(keyId);
    earned.isNew = true;
    earned.shards = 1;
  }
  if (theory.keysVisited.length >= LANTERN_KEYS && !theory.unlocks.includes('fifths-lantern')) {
    theory.unlocks.push('fifths-lantern');
    earned.unlocks.push('fifths-lantern');
  }
  return earned;
}
