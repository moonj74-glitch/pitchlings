// Chord Workshop model. Pure module (no DOM/audio) — unit-tested in Node.
//
// The player changes the ACTUAL notes of a chord (raise or lower a note by a
// half step, add a note from the keyboard, remove a note) and the chord is
// renamed by what it now sounds like. Each edited note keeps its identity, so
// the workshop can show exactly what changed (C♯ → C, "added G").
// Edits are spelled from the root by function: raising A major's C♯ gives D
// (a 4th: Asus4), not C𝄪; lowering its E gives E♭ (a diminished 5th).
import {
  transpose, midiOf, pc, identifyChord, buildChord, chordSymbol, chordLongName, intervalKey, INTERVALS, noteName,
} from '../core/theory.js';

const mod = (n, m) => ((n % m) + m) % m;

// Usual spelling above a root for each semitone distance. Context decides the
// two ambiguous ones: 9 is a diminished 7th in a chord with a diminished 5th
// (A C E♭ G♭), otherwise a major 6th; 8 is an augmented 5th.
export function spellAbove(root, semis, chordSemis = []) {
  const s = mod(semis, 12);
  let key = { 0: 'P1', 1: 'm2', 2: 'M2', 3: 'm3', 4: 'M3', 5: 'P4', 6: 'd5', 7: 'P5', 8: 'A5', 9: 'M6', 10: 'm7', 11: 'M7' }[s];
  if (s === 9 && chordSemis.includes(6) && chordSemis.includes(3)) key = 'd7';
  return transpose(root, INTERVALS[key]);
}

let nextId = 1;
export function startChord(root, type) {
  return { root, tones: buildChord(root, type).map((note, i) => ({ id: i === 0 ? 'root' : `t${nextId++}`, note })) };
}
const semisOf = (chord, n) => mod(midiOf(n) - midiOf(chord.root), 12);
const others = (chord, id) => chord.tones.filter((t) => t.id !== id).map((t) => semisOf(chord, t.note));

// Spelled note at an exact MIDI pitch, spelled as a function of the root.
function noteAtMidi(chord, midi, ctxSemis) {
  const n = spellAbove(chord.root, midi - midiOf(chord.root), ctxSemis);
  return { ...n, octave: n.octave + Math.floor((midi - midiOf(n)) / 12) };
}

// Raise (+1) or lower (-1) one note by a half step. The root stays put:
// it names the chord.
export function nudge(chord, id, dir) {
  if (id === 'root') return { chord, ok: false, reason: 'The root names the chord. Pick a different root to change it.' };
  const t = chord.tones.find((x) => x.id === id);
  if (!t) return { chord, ok: false };
  const midi = midiOf(t.note) + dir;
  if (midi <= midiOf(chord.root)) return { chord, ok: false, reason: 'That would cross below the root.' };
  if (chord.tones.some((x) => x.id !== id && midiOf(x.note) === midi)) return { chord, ok: false, reason: 'That note is already in the chord.' };
  const note = noteAtMidi(chord, midi, others(chord, id));
  return { chord: { ...chord, tones: chord.tones.map((x) => (x.id === id ? { ...x, note } : x)) }, ok: true };
}

export function removeTone(chord, id) {
  if (id === 'root') return { chord, ok: false, reason: 'The root names the chord, so it stays.' };
  if (chord.tones.length <= 2) return { chord, ok: false, reason: 'Keep at least two notes so there is a chord to hear.' };
  return { chord: { ...chord, tones: chord.tones.filter((x) => x.id !== id) }, ok: true };
}

// Keyboard press: an existing chord note is removed; a new pitch is added
// (spelled from the root). Notes below the root are not part of this chord.
export function toggleMidi(chord, midi) {
  const hit = chord.tones.find((t) => midiOf(t.note) === midi);
  if (hit) return removeTone(chord, hit.id);
  if (midi <= midiOf(chord.root)) return { chord, ok: false, reason: 'Add notes above the root.' };
  if (chord.tones.length >= 5) return { chord, ok: false, reason: 'Five notes is plenty for now.' };
  const note = noteAtMidi(chord, midi, chord.tones.map((t) => semisOf(chord, t.note)));
  const tones = [...chord.tones, { id: `t${nextId++}`, note }].sort((a, b) => midiOf(a.note) - midiOf(b.note));
  return { chord: { ...chord, tones }, ok: true };
}

export const chordNotes = (chord) => chord.tones.map((t) => t.note);
export const chordMidis = (chord) => chord.tones.map((t) => midiOf(t.note));

export function describe(chord) {
  const id = identifyChord(chord.root, chordNotes(chord));
  const rootName = noteName(chord.root);
  return {
    type: id?.type ?? null,
    symbol: id ? chordSymbol(chord.root, id.type) : null,
    name: id ? chordLongName(chord.root, id.type) : null,
    misspelled: id?.misspelled ?? [],
    tones: chord.tones.map((t) => {
      const k = intervalKey(chord.root, t.note);
      return { id: t.id, note: t.note, label: noteName(t.note), role: t.id === 'root' ? `root (${rootName})` : (k ? INTERVALS[k].name : `${semisOf(chord, t.note)} semitones up`) };
    }),
  };
}

// What changed between the start chord and now, note by note.
export function diffChords(start, now) {
  const before = new Map(start.tones.map((t) => [t.id, t.note]));
  const after = new Map(now.tones.map((t) => [t.id, t.note]));
  const changes = [];
  for (const t of now.tones) {
    const was = before.get(t.id);
    if (!was) changes.push({ id: t.id, kind: 'added', to: t.note });
    else if (midiOf(was) !== midiOf(t.note) || was.letter !== t.note.letter || was.acc !== t.note.acc) {
      changes.push({ id: t.id, kind: midiOf(t.note) > midiOf(was) ? 'raised' : 'lowered', from: was, to: t.note });
    }
  }
  for (const t of start.tones) if (!after.has(t.id)) changes.push({ id: t.id, kind: 'removed', from: t.note });
  return changes;
}

export function changeText(change, root) {
  const role = (n) => { const k = intervalKey(root, n); return k ? INTERVALS[k].name : 'note'; };
  switch (change.kind) {
    case 'added': return `added ${noteName(change.to)} (${role(change.to)})`;
    case 'removed': return `removed ${noteName(change.from)} (the ${role(change.from)})`;
    default: return `${change.kind} ${noteName(change.from)} to ${noteName(change.to)} (${role(change.from)} → ${role(change.to)})`;
  }
}

// ---------------- transformation quests ----------------
// tier 1 → 4 runs simple → advanced. `steps` is a model solution used by the
// tests (and as a gentle hint): ops on chord-tone roles.
export const QUESTS = [
  { id: 'maj-min', tier: 1, from: 'maj', to: 'min', hint: 'Lower ONE note by a half step. Which note decides major or minor?',
    explain: 'Only the 3rd moved: a major 3rd (4 half steps) became a minor 3rd (3). That single note is the whole difference between major and minor.',
    steps: [['nudge', 'M3', -1]], unlock: 'chord-chime' },
  { id: 'min-maj', tier: 1, from: 'min', to: 'maj', hint: 'Now go back: raise one note by a half step.',
    explain: 'Raising the minor 3rd to a major 3rd brightens the whole chord.', steps: [['nudge', 'm3', 1]] },
  { id: 'maj-five', tier: 1, from: 'maj', to: 'five', hint: 'Take away the note that makes it major.',
    explain: 'Without a 3rd the chord is neither major nor minor: root and 5th only — a power chord.', steps: [['remove', 'M3']] },
  { id: 'maj-sus4', tier: 2, from: 'maj', to: 'sus4', hint: 'Push the 3rd up a half step, past the line between major and minor.',
    explain: 'The 3rd rose to a 4th (A–D). With no 3rd the chord hangs "suspended" and wants to fall back to the 3rd.', steps: [['nudge', 'M3', 1]] },
  { id: 'maj-sus2', tier: 2, from: 'maj', to: 'sus2', hint: 'Bring the 3rd down… and keep going past minor.',
    explain: 'The 3rd dropped to a 2nd. Open and airy: a sus2.', steps: [['nudge', 'M3', -1], ['nudge', 'm3', -1]] },
  { id: 'maj-dom7', tier: 2, from: 'maj', to: 'dom7', hint: 'Add one note from the keyboard: two half steps below the next root.',
    explain: 'Adding the minor 7th makes a dominant 7th: a chord that leans hard toward home.', steps: [['add', 10]], unlock: 'seventh-tower' },
  { id: 'maj-maj7', tier: 2, from: 'maj', to: 'maj7', hint: 'Add a note just one half step below the next root.',
    explain: 'The major 7th sits a half step under the octave: soft, dreamy, unresolved.', steps: [['add', 11]], unlock: 'seventh-tower' },
  { id: 'min-min7', tier: 2, from: 'min', to: 'min7', hint: 'Add the same kind of 7th you added to make a dominant 7th.',
    explain: 'Minor triad + minor 7th = minor 7th chord.', steps: [['add', 10]], unlock: 'seventh-tower' },
  { id: 'dom7-maj7', tier: 2, from: 'dom7', to: 'maj7', hint: 'Only the 7th changes.',
    explain: 'Minor 7th up to major 7th: from bluesy pull to dreamy shimmer.', steps: [['nudge', 'm7', 1]] },
  { id: 'min-dim', tier: 3, from: 'min', to: 'dim', hint: 'Lower the top note of the triad.',
    explain: 'A minor triad with a diminished 5th is diminished: two minor 3rds stacked.', steps: [['nudge', 'P5', -1]] },
  { id: 'maj-aug', tier: 3, from: 'maj', to: 'aug', hint: 'Raise the top note of the triad.',
    explain: 'Two major 3rds stacked: augmented. It sounds like it is stretching upward.', steps: [['nudge', 'P5', 1]] },
  { id: 'dim-dim7', tier: 3, from: 'dim', to: 'dim7', hint: 'Stack one more minor 3rd on top.',
    explain: 'Three minor 3rds: a fully diminished 7th. Every note is equally far from the next.', steps: [['add', 9]] },
  { id: 'min7-m7b5', tier: 3, from: 'min7', to: 'm7b5', hint: 'Lower one note of the minor 7th chord.',
    explain: 'Lowering the 5th gives the half-diminished 7th (ø7), the vii chord of every major key.', steps: [['nudge', 'P5', -1]] },
  { id: 'maj-six', tier: 4, from: 'maj', to: 'six', hint: 'Add a note above the 5th, below the 7ths.',
    explain: 'A major triad plus a major 6th: a sweet, settled colour.', steps: [['add', 9]] },
  { id: 'dom7-7sus4', tier: 4, from: 'dom7', to: 'sus4dom7', hint: 'Suspend the 3rd of a dominant 7th.',
    explain: 'Dominant 7th with the 3rd lifted to a 4th: 7sus4.', steps: [['nudge', 'M3', 1]] },
  { id: 'min-minmaj7', tier: 4, from: 'min', to: 'minMaj7', hint: 'Add the 7th that sits a half step below the octave.',
    explain: 'Minor triad + major 7th: dark and tense (the "spy movie" chord).', steps: [['add', 11]] },
];
export const TIERS = { 1: 'Major & minor', 2: 'Suspensions & sevenths', 3: 'Diminished & augmented', 4: 'Colour chords' };
export const questById = (id) => QUESTS.find((q) => q.id === id) ?? null;

// Beginners open each tier after two quests of the previous one;
// players who read music get everything at once.
export function tierOpen(tier, theory) {
  if (theory.readsMusic || tier <= 1) return true;
  return QUESTS.filter((q) => q.tier === tier - 1 && theory.quests[q.id]).length >= 2;
}

// Apply a quest's model solution (tests, and the "show me" hint).
export function applySteps(chord, steps) {
  let c = chord;
  for (const [op, a, b] of steps) {
    const roleTone = (key) => c.tones.find((t) => intervalKey(c.root, t.note) === key);
    let res;
    if (op === 'nudge') res = nudge(c, roleTone(a)?.id, b);
    else if (op === 'remove') res = removeTone(c, roleTone(a)?.id);
    else res = toggleMidi(c, midiOf(c.root) + a);
    if (!res.ok) return null;
    c = res.chord;
  }
  return c;
}

// Rewards: first completion of a quest; first time a chord type is built.
export const QUEST_SHARDS = { 1: 4, 2: 6, 3: 8, 4: 10 };
export const DISCOVERY_SHARDS = 2;

// Record a built chord; returns what was newly earned.
export function recordResult(theory, quest, type) {
  const earned = { shards: 0, unlocks: [], newChord: false, questDone: false };
  if (type) {
    earned.newChord = !theory.chordsFound[type];
    theory.chordsFound[type] = (theory.chordsFound[type] ?? 0) + 1;
    if (earned.newChord) earned.shards += DISCOVERY_SHARDS;
  }
  if (quest && type === quest.to && !theory.quests[quest.id]) {
    theory.quests[quest.id] = true;
    earned.questDone = true;
    earned.shards += QUEST_SHARDS[quest.tier];
    if (quest.unlock && !theory.unlocks.includes(quest.unlock)) {
      theory.unlocks.push(quest.unlock);
      earned.unlocks.push(quest.unlock);
    }
  }
  return earned;
}

export { pc };
