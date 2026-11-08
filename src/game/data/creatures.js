// Data-driven creature definitions. Every collectible represents a real musical
// concept; name, appearance, behavior and challenge all express that concept.
// To add a creature: add one entry here (plus optional mesh params). No systems change.

export const CHALLENGE_TYPES = ['noteId', 'rhythm', 'singMatch', 'singMemory'];

export const CREATURES = [
  {
    id: 'arpeggio',
    name: 'Arpeggio',
    emoji: '🐉',
    concept: 'Arpeggio — the notes of a chord played one at a time',
    epithet: 'The Step-Wing Dragon',
    description:
      'Arpeggio climbs and descends in single musical steps, never landing on two notes at once. ' +
      'When a chord is split into individual notes and played in order, that is an arpeggio. ' +
      'Listen to each note by name — Arpeggio only trusts singers and listeners who know every step.',
    colors: { body: 0x7b5cff, belly: 0xc9baff, wings: 0x9d8bff, accent: 0xffd166 },
    mesh: { body: 'capsule', size: 1.15, wings: true, horns: true, tail: true, eyes: 'dragon' },
    behavior: { type: 'steps', period: 2.2, amp: 0.55 }, // hops note-step by note-step
    challenge: { type: 'noteId', rounds: 5 },
    demo: { kind: 'arpeggio', root: 60, chord: 'major' }, // plays C4 E4 G4 C5
    baseRarity: 'uncommon',
    habitat: 'The arpeggio steps near its shrine.',
  },
  {
    id: 'staccato',
    name: 'Staccato',
    emoji: '🐸',
    concept: 'Staccato — short, detached, bouncy notes',
    epithet: 'The Bounce-Puff',
    description:
      'Staccato hops in short, separated bursts — every note is crisp and separate, like dots. ' +
      'In music, staccato means "detached": notes are played shorter than their full length. ' +
      'Tap its rhythm back to earn this bouncy friend.',
    colors: { body: 0x4ade80, belly: 0xd9ffe9, wings: 0, accent: 0x22c55e },
    mesh: { body: 'sphere', size: 0.85, ears: 'puff', legs: 'spring', eyes: 'big' },
    behavior: { type: 'hop', period: 0.55, amp: 0.5, bursts: 3, pause: 0.9 }, // short separated hops
    challenge: { type: 'rhythm', rounds: 4 },
    demo: { kind: 'rhythm', bpm: 112, pattern: [0.5, 0.5, 0.25, 0.25, 1] },
    baseRarity: 'common',
    habitat: 'Hops around the meadow in short bursts.',
  },
  {
    id: 'legato',
    name: 'Legato',
    emoji: '🦢',
    concept: 'Legato — smooth, connected notes with no breaks',
    epithet: 'The Glide-Swan',
    description:
      'Legato glides in one smooth, connected motion — notes flow into each other with no gap, ' +
      'like a swan on still water. Sing the note you hear back to it in one smooth breath.',
    colors: { body: 0xe8f4ff, belly: 0xffffff, wings: 0xbfdcff, accent: 0x6ec1ff },
    mesh: { body: 'elongated', size: 1.0, neck: true, wings: 'swan', eyes: 'gentle' },
    behavior: { type: 'glide', period: 4.0, amp: 1.4 }, // smooth sine glide, never stops
    challenge: { type: 'singMatch', rounds: 4 },
    demo: { kind: 'legato', notes: [67, 69, 72, 71, 67], legato: true },
    baseRarity: 'uncommon',
    habitat: 'Glides along the lagoon in smooth loops.',
  },
  {
    id: 'fermata',
    name: 'Fermata',
    emoji: '🐢',
    concept: 'Fermata — a hold: a note or rest held longer than its written value',
    epithet: 'The Hold-Shell',
    description:
      'Fermata can freeze time. The little arc over a note (𝄐) means "hold this note" — ' +
      'sustain it, steady and calm, until it is released. Sing the note you are shown from memory ' +
      'and hold it rock-steady.',
    colors: { body: 0xd9a05b, belly: 0xf7e3c3, wings: 0, accent: 0x8b5e34, shell: true },
    mesh: { body: 'dome', size: 1.0, shell: true, legs: 'stub', eyes: 'calm' },
    behavior: { type: 'hold', holdTime: 3.2, period: 5.0 }, // moves, then freezes mid-pose
    challenge: { type: 'singMemory', rounds: 4 },
    demo: { kind: 'hold', note: 69, seconds: 2.5 },
    baseRarity: 'rare',
    habitat: 'Waits patiently on the stone circle.',
  },
  // ---- Future creatures: defined now so the encyclopedia and systems can grow ----
  {
    id: 'crescendo',
    name: 'Crescendo',
    emoji: '🦁',
    concept: 'Crescendo — gradually getting louder (and brighter)',
    epithet: 'The Glow-Mane',
    description:
      'Crescendo swells: each step grows a little louder and brighter until it blazes. ' +
      'In music, crescendo (cresc.) means gradually increase the volume.',
    colors: { body: 0xff9f43, belly: 0xffe0b3, wings: 0, accent: 0xffd166, mane: true },
    mesh: { body: 'sphere', size: 1.05, mane: true, legs: 'stub', eyes: 'fierce' },
    behavior: { type: 'expand', period: 4.0, minScale: 0.8, maxScale: 1.5 },
    challenge: { type: 'noteId', rounds: 5 },
    demo: { kind: 'crescendo', note: 64, seconds: 3 },
    baseRarity: 'rare',
    habitat: 'Coming soon: the Sunrise Cliffs.',
    future: true,
  },
  {
    id: 'syncopation',
    name: 'Syncopation',
    emoji: '🐒',
    concept: 'Syncopation — emphasis on the off-beats, between the main pulses',
    epithet: 'The Off-Beat Imp',
    description:
      'Syncopation is mischievous: it lands between the main beats, where you least expect it. ' +
      'Rhythms that accent the "ands" instead of the counted beats feel playful and surprising.',
    colors: { body: 0xf472b6, belly: 0xffd6ea, wings: 0, accent: 0xc026d3 },
    mesh: { body: 'sphere', size: 0.8, tail: 'curl', ears: 'pointy', eyes: 'mischief' },
    behavior: { type: 'offbeat', period: 2.0, amp: 0.7 },
    challenge: { type: 'rhythm', rounds: 4 },
    demo: { kind: 'rhythm', bpm: 100, pattern: [0.25, 0.75, 0.5, 0.5] },
    baseRarity: 'epic',
    habitat: 'Coming soon: Rhythm Valley.',
    future: true,
  },
  {
    id: 'octave',
    name: 'Octave',
    emoji: '👯',
    concept: 'Octave — the same pitch class, eight steps apart (double the frequency)',
    epithet: 'The Twin Echoes',
    description:
      'Octave comes in two connected forms: a little one and a big one. They are the same note ' +
      'name in different registers — the high one vibrates exactly twice as fast as the low one.',
    colors: { body: 0x38bdf8, belly: 0xcdefff, wings: 0, accent: 0x0ea5e9 },
    mesh: { body: 'sphere', size: 0.9, twin: true, eyes: 'wise' },
    behavior: { type: 'mirror', period: 3.0, amp: 0.8 },
    challenge: { type: 'singMatch', rounds: 4 },
    demo: { kind: 'octave', note: 60 },
    baseRarity: 'epic',
    habitat: 'Coming soon: Pitch Grove.',
    future: true,
  },
  {
    id: 'tonic',
    name: 'Tonic',
    emoji: '🛡️',
    concept: 'Tonic — the home note of a key; where music wants to return',
    epithet: 'The Home Guardian',
    description:
      'Tonic is the guardian of "home". Every melody feels finished when it lands on the tonic. ' +
      'No matter how far a tune wanders, the tonic is where it rests.',
    colors: { body: 0xfbbf24, belly: 0xfef3c7, wings: 0, accent: 0xb45309, crest: true },
    mesh: { body: 'capsule', size: 1.2, crest: true, wings: 'royal', eyes: 'noble' },
    behavior: { type: 'home', period: 6.0, radius: 2.2 },
    challenge: { type: 'singMemory', rounds: 4 },
    demo: { kind: 'cadence', from: 67, to: 60 },
    baseRarity: 'legendary',
    habitat: 'Coming soon: the heart of Composition Kingdom.',
    future: true,
  },
];

export const FUTURE_CONCEPTS = [
  { id: 'tempo', name: 'Tempo', concept: 'The speed of music, measured in BPM' },
  { id: 'allegro', name: 'Allegro', concept: 'A fast, lively tempo' },
  { id: 'adagio', name: 'Adagio', concept: 'A slow, gentle tempo' },
  { id: 'triad', name: 'Triad', concept: 'A three-note chord' },
  { id: 'tritone', name: 'Tritone', concept: 'The "devil\'s interval" — six semitones' },
  { id: 'harmony', name: 'Harmony', concept: 'Notes sounding together' },
  { id: 'chromatic', name: 'Chromatic', concept: 'All twelve notes of the octave' },
  { id: 'pentatonic', name: 'Pentatonic', concept: 'The five-note scale' },
  { id: 'modulation', name: 'Modulation', concept: 'Changing key mid-piece' },
  { id: 'counterpoint', name: 'Counterpoint', concept: 'Two melodies woven together' },
  { id: 'polyrhythm', name: 'Polyrhythm', concept: 'Two conflicting rhythms at once' },
];

export const creatureById = (id) => CREATURES.find((c) => c.id === id) ?? null;
export const catchableCreatures = () => CREATURES.filter((c) => !c.future);

export function validateCreatures() {
  const problems = [];
  const ids = new Set();
  for (const c of CREATURES) {
    if (ids.has(c.id)) problems.push(`duplicate id ${c.id}`);
    ids.add(c.id);
    for (const f of ['id', 'name', 'concept', 'description', 'colors', 'mesh', 'behavior', 'challenge', 'demo', 'baseRarity']) {
      if (!(f in c)) problems.push(`${c.id ?? '?'} missing field ${f}`);
    }
    if (!CHALLENGE_TYPES.includes(c.challenge?.type)) problems.push(`${c.id} invalid challenge type`);
    if (!c.behavior || !c.behavior.type) problems.push(`${c.id} missing behavior type`);
  }
  return problems;
}
