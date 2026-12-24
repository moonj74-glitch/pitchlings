// Data-driven creature definitions. Every collectible represents a real musical
// concept; name, appearance, behavior and challenge all express that concept.
// To add a creature: add one entry here and host it in a park mode
// (src/park/catalog.js). `look` drives the chunky park art (src/art/chunky.js).
//
// challenge.type:
//   noteId | rhythm | singMatch | singMemory — the original creature challenges
//   game   — befriended by succeeding in a park game mode (challenge.mode)
//   theory — befriended through theory progress (challenge.goal)

export const CHALLENGE_TYPES = ['noteId', 'rhythm', 'singMatch', 'singMemory', 'game', 'theory'];

export const CREATURES = [
  {
    id: 'arpeggio',
    name: 'Arpeggio',
    emoji: '🐉',
    concept: 'Arpeggio — the notes of a chord played one at a time',
    epithet: 'The Step-Wing Dragon',
    description:
      'Arpeggio leaps up and down through the notes of a chord, one at a time — like C, E, G — never two at once. ' +
      'When a chord is split into individual notes and played in order, that is an arpeggio. ' +
      'Listen to each note by name — Arpeggio only trusts singers and listeners who know every step.',
    colors: { body: 0x7b5cff, belly: 0xc9baff, wings: 0x9d8bff, accent: 0xffd166 },
    mesh: { body: 'capsule', size: 1.15, wings: true, horns: true, tail: true, eyes: 'dragon' },
    look: { shape: 'tall', features: ['wings', 'horns', 'tail'], prop: 'stairs' },
    behavior: { type: 'steps', period: 2.2, amp: 0.55 }, // hops note-step by note-step
    challenge: { type: 'noteId', rounds: 5 },
    demo: { kind: 'arpeggio', root: 60, chord: 'major' }, // plays C4 E4 G4 C5
    baseRarity: 'uncommon',
    habitat: 'Pitch Grove · Note Names.',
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
    look: { shape: 'round', features: ['puffEars', 'springs'], prop: 'dots' },
    behavior: { type: 'hop', period: 0.55, amp: 0.5, bursts: 3, pause: 0.9 }, // short separated hops
    challenge: { type: 'rhythm', rounds: 4 },
    demo: { kind: 'rhythm', bpm: 112, pattern: [0.5, 0.5, 0.25, 0.25, 1] },
    baseRarity: 'common',
    habitat: 'Rhythm Valley · Rhythm Tap-Back.',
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
    look: { shape: 'wide', features: ['neck', 'beak', 'wings'], prop: 'slur' },
    behavior: { type: 'glide', period: 4.0, amp: 1.4 }, // smooth sine glide, never stops
    challenge: { type: 'singMatch', rounds: 4 },
    demo: { kind: 'legato', notes: [67, 69, 72, 71, 67], legato: true },
    baseRarity: 'uncommon',
    habitat: 'Pitch Grove · Sing It Back.',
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
    look: { shape: 'dome', features: ['shell'], prop: 'fermata', eyes: 'calm' },
    behavior: { type: 'hold', holdTime: 3.2, period: 5.0 }, // moves, then freezes mid-pose
    challenge: { type: 'singMemory', rounds: 4 },
    demo: { kind: 'hold', note: 69, seconds: 2.5 },
    baseRarity: 'rare',
    habitat: 'Pitch Grove · Memory Stone.',
  },
  {
    id: 'crescendo',
    name: 'Crescendo',
    emoji: '🦁',
    concept: 'Crescendo — gradually getting louder (and brighter)',
    epithet: 'The Glow-Mane',
    description:
      'Crescendo swells: each step grows a little louder and brighter until it blazes. ' +
      'In music, crescendo (cresc.) means gradually increase the volume. Follow its swell on the ' +
      'Dynamics Stage fader to befriend it.',
    colors: { body: 0xff9f43, belly: 0xffe0b3, wings: 0, accent: 0xffd166, mane: true },
    mesh: { body: 'sphere', size: 1.05, mane: true, legs: 'stub', eyes: 'fierce' },
    look: { shape: 'round', features: ['mane'], prop: 'hairpin' },
    behavior: { type: 'expand', period: 4.0, minScale: 0.8, maxScale: 1.5 },
    challenge: { type: 'game', mode: 'dyn-swell', rounds: 4 },
    demo: { kind: 'crescendo', note: 64, seconds: 3 },
    baseRarity: 'rare',
    habitat: 'Composition Kingdom · Dynamics Stage.',
  },
  {
    id: 'syncopation',
    name: 'Syncopation',
    emoji: '🐒',
    concept: 'Syncopation — emphasis on the off-beats, between the main pulses',
    epithet: 'The Off-Beat Imp',
    description:
      'Syncopation is mischievous: it lands between the main beats, where you least expect it. ' +
      'Rhythms that accent the "ands" instead of the counted beats feel playful and surprising. ' +
      'Hop on the "and" while the beat keeps going.',
    colors: { body: 0xf472b6, belly: 0xffd6ea, wings: 0, accent: 0xc026d3 },
    mesh: { body: 'sphere', size: 0.8, tail: 'curl', ears: 'pointy', eyes: 'mischief' },
    look: { shape: 'round', features: ['roundEars', 'curlTail'], prop: 'and' },
    behavior: { type: 'offbeat', period: 2.0, amp: 0.7 },
    challenge: { type: 'game', mode: 'offbeat-ands', rounds: 4 },
    demo: { kind: 'offbeat', bpm: 96 },
    baseRarity: 'epic',
    habitat: 'Rhythm Valley · Off-Beat Hop.',
  },
  {
    id: 'octave',
    name: 'Octave',
    emoji: '👯',
    concept: 'Octave — the same note name eight notes up the scale (12 half steps), vibrating twice as fast',
    epithet: 'The Twin Echoes',
    description:
      'Octave comes in two connected forms: a little one and a big one. They are the same note ' +
      'name in different registers — the high one vibrates exactly twice as fast as the low one. ' +
      'Catch the falling stars in Starfall Landing to meet them.',
    colors: { body: 0x38bdf8, belly: 0xcdefff, wings: 0, accent: 0x0ea5e9 },
    mesh: { body: 'sphere', size: 0.9, twin: true, eyes: 'wise' },
    look: { shape: 'round', features: ['twin'], prop: 'star' },
    behavior: { type: 'mirror', period: 3.0, amp: 0.8 },
    challenge: { type: 'game', mode: 'starfall-intervals', rounds: 5 },
    demo: { kind: 'octave', note: 60 },
    baseRarity: 'epic',
    habitat: 'Pitch Grove · Starfall Landing.',
  },
  {
    id: 'tonic',
    name: 'Tonic',
    emoji: '🛡️',
    concept: 'Tonic — the home note of a key; where music wants to return',
    epithet: 'The Home Guardian',
    description:
      'Tonic is the guardian of "home". Every melody feels finished when it lands on the tonic. ' +
      'No matter how far a tune wanders, the tonic is where it rests. Play the home note that ' +
      'finishes each tune in Homecoming.',
    colors: { body: 0xfbbf24, belly: 0xfef3c7, wings: 0, accent: 0xb45309, crest: true },
    mesh: { body: 'capsule', size: 1.2, crest: true, wings: 'royal', eyes: 'noble' },
    look: { shape: 'tall', features: ['crown', 'cape'], prop: 'house' },
    behavior: { type: 'home', period: 6.0, radius: 2.2 },
    challenge: { type: 'game', mode: 'home-tonic', rounds: 4 },
    demo: { kind: 'cadence', from: 67, to: 60 },
    baseRarity: 'legendary',
    habitat: 'Harmony Highlands · Homecoming.',
  },
  // ---- Retained concepts (named in the project brief) ----
  {
    id: 'syncopuff',
    name: 'Syncopuff',
    emoji: '☁️',
    concept: 'Syncopated rhythm — notes that start off the beat and push across it',
    epithet: 'The Tied Puffball',
    description:
      'Syncopuff takes a breath on the off-beat and stays puffed up right across the next beat, ' +
      'like a note tied over the beat. Its rhythms feel like a skip in your step. Read and tap back ' +
      'its puff patterns to befriend it.',
    colors: { body: 0xc4b5fd, belly: 0xf3efff, wings: 0, accent: 0x7c3aed },
    mesh: { body: 'sphere', size: 0.9 },
    look: { shape: 'cloud', features: ['puffs'], prop: 'tie' },
    behavior: { type: 'puff', period: 1.6 },
    challenge: { type: 'game', mode: 'offbeat-puff', rounds: 4 },
    demo: { kind: 'rhythm', bpm: 92, pattern: [0.5, 1, 0.5, 1, 1] },
    baseRarity: 'rare',
    habitat: 'Rhythm Valley · Off-Beat Hop.',
  },
  {
    id: 'dorian-grayfox',
    name: 'Dorian Grayfox',
    emoji: '🦊',
    concept: 'Dorian mode — a minor-sounding scale with a bright raised sixth',
    epithet: 'The Lantern Fox',
    description:
      'Dorian Grayfox carries a lantern into the Scale Caverns. Its scale sounds minor and moody, ' +
      'but one note — the sixth — is raised and glows warm. Raise and lower the lanterns to hear ' +
      'a scale change colour into each mode.',
    colors: { body: 0x9ca3af, belly: 0xf1f5f9, wings: 0, accent: 0xf59e0b },
    mesh: { body: 'capsule', size: 1.0 },
    look: { shape: 'pear', features: ['foxEars', 'bushyTail'], prop: 'lantern' },
    behavior: { type: 'sway', period: 3.2 },
    challenge: { type: 'game', mode: 'modes', rounds: 4 },
    demo: { kind: 'scale', root: 62, steps: [2, 1, 2, 2, 2, 1, 2] },
    baseRarity: 'epic',
    habitat: 'Scale Caverns · Mode Lanterns.',
  },
  {
    id: 'picardy-tortoise',
    name: 'Picardy Tortoise',
    emoji: '🌅',
    concept: 'Picardy third — a minor piece that ends on a bright major chord',
    epithet: 'The Sunrise Shell',
    description:
      'Picardy Tortoise walks through minor-key twilight all day, then lifts one note at the very ' +
      'end so the final chord turns major, like a sunrise on its shell. Raise the last chord’s ' +
      'third and hear the ending brighten.',
    colors: { body: 0x6d8bc4, belly: 0xe0e9ff, wings: 0, accent: 0xfacc15, shell: true },
    mesh: { body: 'dome', size: 1.0 },
    look: { shape: 'dome', features: ['sunShell'], prop: 'sun', eyes: 'calm' },
    behavior: { type: 'brighten', period: 5.0 },
    challenge: { type: 'game', mode: 'home-picardy', rounds: 4 },
    demo: { kind: 'picardy' },
    baseRarity: 'epic',
    habitat: 'Harmony Highlands · Homecoming.',
  },
  {
    id: 'anacrusis-ant',
    name: 'Anacrusis Ant',
    emoji: '🐜',
    concept: 'Anacrusis — pickup notes that come before the first strong beat',
    epithet: 'The Early Stepper',
    description:
      'Anacrusis Ant always takes a couple of little steps before the big ONE of the bar, the way ' +
      '"Happy birthday" starts with "Hap-py" before the strong beat. Tap exactly when the ONE ' +
      'arrives to walk the Pickup Path with it.',
    colors: { body: 0xef4444, belly: 0xfee2e2, wings: 0, accent: 0x991b1b },
    mesh: { body: 'sphere', size: 0.8 },
    look: { shape: 'ant', features: ['antennae'], prop: 'barline' },
    behavior: { type: 'pickup', period: 2.4 },
    challenge: { type: 'game', mode: 'pickup', rounds: 4 },
    demo: { kind: 'pickup' },
    baseRarity: 'uncommon',
    habitat: 'Rhythm Valley · Pickup Path.',
  },
  // ---- The concepts listed earlier as FUTURE_CONCEPTS, now playable ----
  {
    id: 'tempo',
    name: 'Tempo',
    emoji: '🐦',
    concept: 'Tempo — the speed of the beat, measured in beats per minute (BPM)',
    epithet: 'The Pendulum Bird',
    description:
      'Tempo’s tail swings like a metronome: tick, tock, always the same speed. Tempo is how fast ' +
      'the beat goes, counted in beats per minute. Keep its beat going after the clicks stop to ' +
      'show it you can hold a steady tempo.',
    colors: { body: 0x14b8a6, belly: 0xccfbf1, wings: 0x5eead4, accent: 0xf97316 },
    mesh: { body: 'sphere', size: 0.9 },
    look: { shape: 'round', features: ['beak', 'pendulum'], prop: 'metronome' },
    behavior: { type: 'pendulum', period: 1.0 },
    challenge: { type: 'game', mode: 'tempo-keep', rounds: 4 },
    demo: { kind: 'tempo', bpm: 90 },
    baseRarity: 'common',
    habitat: 'Rhythm Valley · Tempo Track.',
  },
  {
    id: 'allegro',
    name: 'Allegro',
    emoji: '🐇',
    concept: 'Allegro — a fast, lively tempo (about 120–168 BPM)',
    epithet: 'The Quick Hare',
    description:
      'Allegro can’t sit still: its feet patter at a fast, cheerful tempo. When a piece is marked ' +
      'allegro, the beat is quick and lively. Turn the tempo dial until the tune runs at Allegro’s ' +
      'speed.',
    colors: { body: 0xfde68a, belly: 0xfffbeb, wings: 0, accent: 0xea580c },
    mesh: { body: 'capsule', size: 0.9 },
    look: { shape: 'tall', features: ['longEars', 'speedLines'], prop: 'fast' },
    behavior: { type: 'dash', period: 0.45 },
    challenge: { type: 'game', mode: 'tempo-allegro', rounds: 3 },
    demo: { kind: 'tempo', bpm: 144 },
    baseRarity: 'uncommon',
    habitat: 'Rhythm Valley · Tempo Track.',
  },
  {
    id: 'adagio',
    name: 'Adagio',
    emoji: '🦥',
    concept: 'Adagio — a slow, gentle tempo (about 56–76 BPM)',
    epithet: 'The Slow Sloth',
    description:
      'Adagio moves at an easy, unhurried pace, one slow beat at a time. When a piece is marked ' +
      'adagio, the beat is slow and calm. Turn the tempo dial down until the tune breathes at ' +
      'Adagio’s speed.',
    colors: { body: 0xa78b6d, belly: 0xf3e8dc, wings: 0, accent: 0x65a30d },
    mesh: { body: 'capsule', size: 1.0 },
    look: { shape: 'pear', features: ['mask', 'leaf'], prop: 'slow', eyes: 'calm' },
    behavior: { type: 'slow', period: 4.0 },
    challenge: { type: 'game', mode: 'tempo-adagio', rounds: 3 },
    demo: { kind: 'tempo', bpm: 64 },
    baseRarity: 'uncommon',
    habitat: 'Rhythm Valley · Tempo Track.',
  },
  {
    id: 'triad',
    name: 'Triad',
    emoji: '⛄',
    concept: 'Triad — a three-note chord stacked in thirds (root, third, fifth)',
    epithet: 'The Three-Stack',
    description:
      'Triad is three round friends stacked one on top of another: a root at the bottom, a third ' +
      'in the middle and a fifth on top. Change the middle one and the whole triad changes mood. ' +
      'Complete three Chord Workshop transformations to befriend it.',
    colors: { body: 0xf9a8d4, belly: 0xfdf2f8, wings: 0, accent: 0x7c3aed },
    mesh: { body: 'sphere', size: 1.0 },
    look: { shape: 'stack', features: [], prop: 'chord' },
    behavior: { type: 'stack', period: 2.0 },
    challenge: { type: 'theory', goal: 'workshop-quests-3', rounds: 3 },
    demo: { kind: 'triad', root: 60 },
    baseRarity: 'uncommon',
    habitat: 'Harmony Highlands · Chord Workshop.',
  },
  {
    id: 'tritone',
    name: 'Tritone',
    emoji: '🌗',
    concept: 'Tritone — the restless interval of six semitones, exactly half an octave',
    epithet: 'The Half-Moon Imp',
    description:
      'Tritone splits the octave exactly in half, six semitones, and sounds restless, like it ' +
      'wants to go somewhere. Its two halves lean apart until they resolve. Build the jumps in ' +
      'Tritone Rift and hear each one settle.',
    colors: { body: 0x6366f1, belly: 0xe0e7ff, wings: 0, accent: 0xfacc15 },
    mesh: { body: 'sphere', size: 0.9 },
    look: { shape: 'round', features: ['halfMoon', 'horns'], prop: 'split' },
    behavior: { type: 'wobble', period: 1.4 },
    challenge: { type: 'game', mode: 'starfall-tritone', rounds: 4 },
    demo: { kind: 'tritone', root: 60 },
    baseRarity: 'rare',
    habitat: 'Pitch Grove · Starfall Landing.',
  },
  {
    id: 'harmony',
    name: 'Harmony',
    emoji: '🦉',
    concept: 'Harmony — different notes sounding together to make chords and progressions',
    epithet: 'The Choir Owl',
    description:
      'Harmony sings three notes at once from its three-coloured chest, and the notes blend into ' +
      'one chord. Moving from chord to chord makes a progression. Build and hear a progression in ' +
      'Harmony Hall to befriend it.',
    colors: { body: 0x8b5cf6, belly: 0xede9fe, wings: 0xa78bfa, accent: 0xfbbf24 },
    mesh: { body: 'sphere', size: 1.0 },
    look: { shape: 'round', features: ['owlTufts', 'stripes', 'wings'], prop: 'chord' },
    behavior: { type: 'blend', period: 3.0 },
    challenge: { type: 'theory', goal: 'hall-progression', rounds: 3 },
    demo: { kind: 'harmony', root: 60 },
    baseRarity: 'rare',
    habitat: 'Harmony Highlands · Harmony Hall.',
  },
  {
    id: 'chromatic',
    name: 'Chromatic',
    emoji: '🦎',
    concept: 'Chromatic — moving by the smallest steps, through all twelve notes',
    epithet: 'The Shade-Shifter',
    description:
      'Chromatic is a chameleon whose stripes slide through all twelve colours, one tiny step ' +
      'at a time, just as the chromatic scale slides through all twelve notes in half steps. Tune ' +
      'the flowers in the Tuning Garden to win it over.',
    colors: { body: 0x34d399, belly: 0xecfdf5, wings: 0, accent: 0xf472b6 },
    mesh: { body: 'capsule', size: 1.0 },
    look: { shape: 'wide', features: ['rainbowStripes', 'curlTail'], prop: 'flower' },
    behavior: { type: 'shift', period: 3.0 },
    challenge: { type: 'game', mode: 'tuning', rounds: 4 },
    demo: { kind: 'chromatic', root: 60 },
    baseRarity: 'uncommon',
    habitat: 'Pitch Grove · Tuning Garden.',
  },
  {
    id: 'pentatonic',
    name: 'Pentatonic',
    emoji: '⭐',
    concept: 'Pentatonic — a five-note scale where every note sounds good together',
    epithet: 'The Five-Point Star',
    description:
      'Pentatonic has five points and five bells: do, re, mi, sol and la. Any tune on those five ' +
      'notes sounds sweet, which is why songs around the world use them. Echo the bell chorus ' +
      'to befriend it.',
    colors: { body: 0xfacc15, belly: 0xfef9c3, wings: 0, accent: 0xea580c },
    mesh: { body: 'sphere', size: 0.9 },
    look: { shape: 'star', features: [], prop: 'bells' },
    behavior: { type: 'twinkle', period: 2.5 },
    challenge: { type: 'game', mode: 'chorus-echo', rounds: 4 },
    demo: { kind: 'scale', root: 60, steps: [2, 2, 3, 2, 3] },
    baseRarity: 'common',
    habitat: 'Pitch Grove · Chorus of Echoes.',
  },
  {
    id: 'modulation',
    name: 'Modulation',
    emoji: '🦋',
    concept: 'Modulation — changing to a new key in the middle of a piece',
    epithet: 'The Key-Change Butterfly',
    description:
      'Modulation flies in one key, then its wings flip colour and the whole tune lifts into a new ' +
      'key with a new home note. Catch the moment the key changes, then find the new home note.',
    colors: { body: 0x0ea5e9, belly: 0xe0f2fe, wings: 0x22d3ee, accent: 0xf472b6 },
    mesh: { body: 'capsule', size: 0.8 },
    look: { shape: 'round', features: ['butterflyWings', 'antennae'], prop: 'arrowUp' },
    behavior: { type: 'flutter', period: 1.2 },
    challenge: { type: 'game', mode: 'home-modulation', rounds: 4 },
    demo: { kind: 'modulation' },
    baseRarity: 'epic',
    habitat: 'Harmony Highlands · Homecoming.',
  },
  {
    id: 'counterpoint',
    name: 'Counterpoint',
    emoji: '🐍',
    concept: 'Counterpoint — two independent melodies woven together',
    epithet: 'The Braided Twins',
    description:
      'Counterpoint is two little serpents braided together. Each sings its own tune, but they ' +
      'move in different directions and still sound good together. Weave a second voice under ' +
      'the chorus to befriend them.',
    colors: { body: 0x22c55e, belly: 0xdcfce7, wings: 0, accent: 0x3b82f6 },
    mesh: { body: 'capsule', size: 0.9 },
    look: { shape: 'braid', features: [], prop: 'twoLines' },
    behavior: { type: 'weave', period: 3.0 },
    challenge: { type: 'game', mode: 'chorus-weave', rounds: 3 },
    demo: { kind: 'counterpoint' },
    baseRarity: 'legendary',
    habitat: 'Pitch Grove · Chorus of Echoes.',
  },
  {
    id: 'polyrhythm',
    name: 'Polyrhythm',
    emoji: '🐙',
    concept: 'Polyrhythm — two different rhythms played at the same time',
    epithet: 'The Two-Drum Octopus',
    description:
      'Polyrhythm drums two beats with its left arms while three beats go on its right arms, all in ' +
      'the same time. Two rhythms at once make a rolling pattern. Keep both drums going on ' +
      'Two-Hand Drums.',
    colors: { body: 0xfb7185, belly: 0xffe4e6, wings: 0, accent: 0x0891b2 },
    mesh: { body: 'dome', size: 1.0 },
    look: { shape: 'dome', features: ['tentacles'], prop: 'drums' },
    behavior: { type: 'drum', period: 1.5 },
    challenge: { type: 'game', mode: 'polyrhythm', rounds: 3 },
    demo: { kind: 'polyrhythm', bpm: 70 },
    baseRarity: 'epic',
    habitat: 'Rhythm Valley · Two-Hand Drums.',
  },
];

// The concepts once listed as "coming soon". Each is now a creature hosted by a
// playable park mode (kept as a list so older references keep working).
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
// Every creature can now be befriended through a working activity.
export const catchableCreatures = () => CREATURES.filter((c) => !c.future);
export const ORIGINAL_CREATURE_IDS = ['arpeggio', 'staccato', 'legato', 'fermata'];

export function validateCreatures() {
  const problems = [];
  const ids = new Set();
  for (const c of CREATURES) {
    if (ids.has(c.id)) problems.push(`duplicate id ${c.id}`);
    ids.add(c.id);
    for (const f of ['id', 'name', 'concept', 'description', 'colors', 'mesh', 'look', 'behavior', 'challenge', 'demo', 'baseRarity']) {
      if (!(f in c)) problems.push(`${c.id ?? '?'} missing field ${f}`);
    }
    if (!CHALLENGE_TYPES.includes(c.challenge?.type)) problems.push(`${c.id} invalid challenge type`);
    if (c.challenge?.type === 'game' && !c.challenge.mode) problems.push(`${c.id} game challenge needs a mode`);
    if (!c.behavior || !c.behavior.type) problems.push(`${c.id} missing behavior type`);
    if (c.future) problems.push(`${c.id} is still marked future`);
  }
  return problems;
}
