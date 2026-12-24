// The music park's finite catalogue: zones (groupings) → activities (big
// entrances) → modes (playable practice + challenge). Pure data, no DOM —
// unit-tested in Node and used to prove every advertised activity launches.
//
// engine:
//   'challenge' — one of the original creature challenges (src/game/challenges.js)
//   'theory'    — Chord Workshop / Harmony Hall / Circle of Fifths (src/ui/theory)
//   'game'      — a park game mode (src/park/games/*), run by the shared game kit
//   'compose'   — Composition Kingdom's creature composer
//   'garden'    — the Home Settlement garden
//   'bandstand' — the plaza bandstand, where your creatures perform your songs
//
// Internal identifiers that existed before the park (creature ids, theory kinds,
// 'settlement') are kept; old saved locations are mapped by zoneForLocation().
import { migrateLocation } from '../map/places.js';

export const ZONES = [
  { id: 'pitch-grove', name: 'Pitch Grove', icon: '🌳', color: '#3fb57a', deep: '#1f7f50', light: '#d9f5e4',
    tagline: 'High and low, notes, intervals and singing' },
  { id: 'rhythm-valley', name: 'Rhythm Valley', icon: '🥁', color: '#ff8a5c', deep: '#d4582c', light: '#ffe6dc',
    tagline: 'Beat, tempo, meter and off-beats' },
  { id: 'harmony-highlands', name: 'Harmony Highlands', icon: '🏔️', color: '#8b72e8', deep: '#5b42b8', light: '#ebe5ff',
    tagline: 'Chords, keys and finding home' },
  { id: 'scale-caverns', name: 'Scale Caverns', icon: '💎', color: '#2fb5d6', deep: '#16809b', light: '#d8f3fa',
    tagline: 'Scales and modes, step by step' },
  { id: 'composition-kingdom', name: 'Composition Kingdom', icon: '🏰', color: '#e8738f', deep: '#b8475f', light: '#fde3ea',
    tagline: 'Make music, shape it, hear it performed' },
  { id: 'settlement', name: 'Home Settlement', icon: '🏡', color: '#f0b73c', deep: '#b8821b', light: '#fff1d1',
    tagline: 'Your garden and your creature friends' },
];

const m = (id, title, opts = {}) => ({ id, title, ...opts });

// teaches: one plain sentence a first-time player can act on.
export const ACTIVITIES = [
  // ---------------- Pitch Grove ----------------
  { id: 'note-names', zone: 'pitch-grove', title: 'Note Names', icon: '🎵', engine: 'challenge',
    teaches: 'Hear a note and name it. Guided practice narrows the choices; Test myself has no hints.',
    modes: [m('arpeggio', 'Name the note', { creature: 'arpeggio' })] },
  { id: 'starfall', zone: 'pitch-grove', title: 'Starfall Landing', icon: '🌠', engine: 'game',
    teaches: 'A star jumps from one note to another. Tap the step where it lands, or build the jump yourself.',
    modes: [
      m('starfall-intervals', 'Where did it land?', { creature: 'octave', game: 'starfall', variant: 'listen' }),
      m('starfall-tritone', 'Tritone Rift', { creature: 'tritone', game: 'starfall', variant: 'build' }),
    ] },
  { id: 'tuning-garden', zone: 'pitch-grove', title: 'Tuning Garden', icon: '🌷', engine: 'game',
    teaches: 'Slide a flower’s pitch until it matches. The wobble fades as you get in tune.',
    modes: [m('tuning', 'Tune the flowers', { creature: 'chromatic', game: 'tuning' })] },
  { id: 'chorus', zone: 'pitch-grove', title: 'Chorus of Echoes', icon: '🔔', engine: 'game',
    teaches: 'The bell chorus sings a short tune. Play it back, then weave your own second line.',
    modes: [
      m('chorus-echo', 'Echo the call', { creature: 'pentatonic', game: 'chorus', variant: 'echo' }),
      m('chorus-weave', 'Weave a second voice', { creature: 'counterpoint', game: 'chorus', variant: 'weave' }),
    ] },
  { id: 'sing-back', zone: 'pitch-grove', title: 'Sing It Back', icon: '🎤', engine: 'challenge', mic: true,
    teaches: 'Hear a note, then sing it and hold it steady. The meter shows sharp or flat in cents.',
    modes: [m('legato', 'Sing it back', { creature: 'legato' })] },
  { id: 'sing-memory', zone: 'pitch-grove', title: 'Memory Stone', icon: '🪨', engine: 'challenge', mic: true,
    teaches: 'See a note name and sing it from memory, with no reference played.',
    modes: [m('fermata', 'Sing from memory', { creature: 'fermata' })] },
  // Directive M (interval ladder + vocal technique). DRAFT — awaiting Jason's
  // confirmation: player-facing wording in these modes carries the repo's DRAFT
  // marker convention (see src/core/practice.js); VOICE_RANGES stays DRAFT.
  { id: 'interval-ladder', zone: 'pitch-grove', title: 'Interval Ladder', icon: '📶', engine: 'game', mic: true,
    teaches: 'Climb from unison upward. Hear an interval, name it, then sing its upper note.',
    modes: [
      m('ladder-listen', 'Name the interval', { game: 'ladder', variant: 'listen' }),
      m('ladder-sing', 'Sing the upper note', { game: 'ladder', variant: 'sing' }),
    ] },
  { id: 'vocal-technique', zone: 'pitch-grove', title: 'Vocal Technique', icon: '🗣️', engine: 'game', mic: true,
    teaches: 'Practice sustained pitch, slides and breath timing with your voice.',
    modes: [
      m('tech-sustain', 'Hold it steady', { game: 'technique', variant: 'sustain' }),
      m('tech-slide', 'Slide between notes', { game: 'technique', variant: 'slide' }),
      m('tech-breath', 'One breath timing', { game: 'technique', variant: 'breath' }),
    ] },

  // ---------------- Rhythm Valley ----------------
  { id: 'tap-back', zone: 'rhythm-valley', title: 'Rhythm Tap-Back', icon: '🪘', engine: 'challenge',
    teaches: 'Hear a rhythm while the staff lights up, then tap it back.',
    modes: [m('staccato', 'Tap it back', { creature: 'staccato' })] },
  { id: 'tempo', zone: 'rhythm-valley', title: 'Tempo Track', icon: '⏱️', engine: 'game',
    teaches: 'Keep a beat going on your own, and turn the tempo dial to match fast and slow.',
    modes: [
      m('tempo-keep', 'Keep the beat going', { creature: 'tempo', game: 'tempo', variant: 'keep' }),
      m('tempo-allegro', 'Allegro dial', { creature: 'allegro', game: 'tempo', variant: 'allegro' }),
      m('tempo-adagio', 'Adagio dial', { creature: 'adagio', game: 'tempo', variant: 'adagio' }),
    ] },
  { id: 'meter', zone: 'rhythm-valley', title: 'Meter March', icon: '🥁', engine: 'game',
    teaches: 'Find the strong beats that make 2, 3 or 4 time, and split each beat into 2, 3 or 4.',
    modes: [
      m('meter-accents', 'Strong beats', { game: 'meter', variant: 'accents' }),
      m('meter-subdivide', 'Split the beat', { game: 'meter', variant: 'subdivide' }),
    ] },
  { id: 'offbeat', zone: 'rhythm-valley', title: 'Off-Beat Hop', icon: '🐒', engine: 'game',
    teaches: 'Tap between the beats, then tap back rhythms that push across them.',
    modes: [
      m('offbeat-ands', 'Hop on the “and”', { creature: 'syncopation', game: 'offbeat', variant: 'ands' }),
      m('offbeat-puff', 'Puff patterns', { creature: 'syncopuff', game: 'offbeat', variant: 'puff' }),
    ] },
  { id: 'pickup', zone: 'rhythm-valley', title: 'Pickup Path', icon: '🐜', engine: 'game',
    teaches: 'Some tunes start before beat one. Tap exactly when the big ONE arrives.',
    modes: [m('pickup', 'Find the ONE', { creature: 'anacrusis-ant', game: 'pickup' })] },
  { id: 'polyrhythm', zone: 'rhythm-valley', title: 'Two-Hand Drums', icon: '🪇', engine: 'game',
    teaches: 'Two drums, two rhythms at once: keep 2 against 3 together.',
    modes: [m('polyrhythm', 'Two against three', { creature: 'polyrhythm', game: 'polyrhythm' })] },

  // ---------------- Harmony Highlands ----------------
  { id: 'workshop', zone: 'harmony-highlands', title: 'Chord Workshop', icon: '🎹', engine: 'theory', kind: 'workshop',
    teaches: 'Change one note of a chord and hear it become another chord.',
    modes: [m('workshop', 'Build and change chords', { creature: 'triad' })] },
  { id: 'homecoming', zone: 'harmony-highlands', title: 'Homecoming', icon: '🏠', engine: 'game',
    teaches: 'Every key has a home note. Find it, hear chords change, and catch a key change.',
    modes: [
      m('home-tonic', 'Find home', { creature: 'tonic', game: 'homecoming', variant: 'tonic' }),
      m('home-changes', 'Catch the chord change', { game: 'homecoming', variant: 'changes' }),
      m('home-modulation', 'Catch the key change', { creature: 'modulation', game: 'homecoming', variant: 'modulation' }),
      m('home-picardy', 'The bright ending', { creature: 'picardy-tortoise', game: 'homecoming', variant: 'picardy' }),
    ] },
  { id: 'hall', zone: 'harmony-highlands', title: 'Harmony Hall', icon: '🏛️', engine: 'theory', kind: 'hall',
    teaches: 'Roman numerals, chord positions and progressions with named cadences.',
    modes: [m('hall', 'Build progressions', { creature: 'harmony' })] },
  { id: 'circle', zone: 'harmony-highlands', title: 'Circle of Fifths', icon: '🔭', engine: 'theory', kind: 'circle',
    teaches: 'Keys, key signatures, relative minors and neighbouring keys.',
    modes: [m('circle', 'Explore keys')] },

  // ---------------- Scale Caverns ----------------
  { id: 'crystal-stairs', zone: 'scale-caverns', title: 'Crystal Stairs', icon: '🪜', engine: 'game',
    teaches: 'Build major, minor and pentatonic scales from whole and half steps.',
    modes: [m('scales', 'Build a scale', { game: 'scales' })] },
  { id: 'mode-lanterns', zone: 'scale-caverns', title: 'Mode Lanterns', icon: '🏮', engine: 'game',
    teaches: 'Raise or lower lanterns a half step and hear a scale change colour into a new mode.',
    modes: [m('modes', 'Light the mode', { creature: 'dorian-grayfox', game: 'modes' })] },

  // ---------------- Composition Kingdom ----------------
  { id: 'composer', zone: 'composition-kingdom', title: 'Creature Composer', icon: '🎼', engine: 'compose',
    teaches: 'Write a tune and a chord pattern. Your creatures perform it, and you can save and edit it.',
    modes: [m('composer', 'Compose')] },
  { id: 'dynamics', zone: 'composition-kingdom', title: 'Dynamics Stage', icon: '🎚️', engine: 'game',
    teaches: 'Shape loud and soft with a fader, and play notes short or smooth.',
    modes: [
      m('dyn-swell', 'Follow the swell', { creature: 'crescendo', game: 'dynamics', variant: 'swell' }),
      m('dyn-articulate', 'Short or smooth', { game: 'dynamics', variant: 'articulate' }),
    ] },

  // ---------------- Home Settlement ----------------
  { id: 'bandstand', zone: 'settlement', title: 'Bandstand', icon: '🎪', engine: 'bandstand',
    teaches: 'Your creature friends perform the songs you write in the Creature Composer.',
    modes: [m('bandstand', 'Perform')] },
  { id: 'garden', zone: 'settlement', title: 'My Garden', icon: '🌻', engine: 'garden',
    teaches: 'Decorate your garden with what you earn. Theory work unlocks musical decorations.',
    modes: [m('garden', 'Decorate')] },
];

export const zoneById = (id) => ZONES.find((z) => z.id === id) ?? null;
export const activityById = (id) => ACTIVITIES.find((a) => a.id === id) ?? null;
export const activitiesInZone = (zoneId) => ACTIVITIES.filter((a) => a.zone === zoneId);
export const allModes = () => ACTIVITIES.flatMap((a) => a.modes.map((mode) => ({ ...mode, activity: a.id, zone: a.zone, engine: a.engine })));
export const modeById = (id) => allModes().find((x) => x.id === id) ?? null;
export const activityForCreature = (creatureId) => {
  const mode = allModes().find((x) => x.creature === creatureId);
  return mode ? { activity: activityById(mode.activity), mode } : null;
};

// Older saves stored a map place (or a 3D trail stop). Map them to a zone.
const PLACE_ZONE = {
  settlement: 'settlement',
  arpeggio: 'pitch-grove', fermata: 'pitch-grove', legato: 'pitch-grove',
  staccato: 'rhythm-valley',
  workshop: 'harmony-highlands', hall: 'harmony-highlands', observatory: 'harmony-highlands',
};
export function zoneForLocation(location) {
  if (typeof location === 'string' && zoneById(location)) return location;
  const place = migrateLocation(location);
  return PLACE_ZONE[place] ?? 'settlement';
}

export function validateCatalog(creatureIds) {
  const problems = [];
  const ids = new Set();
  const modeIds = new Set();
  for (const a of ACTIVITIES) {
    if (ids.has(a.id)) problems.push(`duplicate activity ${a.id}`);
    ids.add(a.id);
    if (!zoneById(a.zone)) problems.push(`${a.id} unknown zone`);
    if (!a.teaches || a.teaches.length < 30) problems.push(`${a.id} needs a teaching line`);
    if (!a.modes.length) problems.push(`${a.id} has no modes`);
    for (const mode of a.modes) {
      if (modeIds.has(mode.id)) problems.push(`duplicate mode ${mode.id}`);
      modeIds.add(mode.id);
      if (mode.creature && creatureIds && !creatureIds.includes(mode.creature)) problems.push(`${mode.id} unknown creature ${mode.creature}`);
      if (a.engine === 'game' && !mode.game) problems.push(`${mode.id} missing game`);
    }
  }
  for (const z of ZONES) if (!activitiesInZone(z.id).length) problems.push(`zone ${z.id} empty`);
  return problems;
}
