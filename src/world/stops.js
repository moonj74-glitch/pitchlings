// The places a player can travel to. Pure data: the trail bar, the stop card
// and the save's `location` all use these ids. Every music activity is one
// stop, reachable with one tap from anywhere.
export const HUB_STOP = 'plaza';

const CHALLENGE_BLURB = {
  noteId: 'Name the note you hear',
  rhythm: 'Hear a rhythm, tap it back',
  singMatch: 'Sing the note back',
  singMemory: 'Remember a note, then sing it',
};

export function buildStops(creatures) {
  return [
    { id: 'plaza', icon: '⛲', label: 'Tonic Plaza', kind: 'hub', blurb: 'Home base. Pick any place below and you will walk there along the trail.' },
    ...creatures.map((c, i) => ({
      id: `shrine-${i}`, icon: c.emoji, label: c.name, kind: 'challenge', creatureId: c.id,
      blurb: `${CHALLENGE_BLURB[c.challenge.type] ?? 'Musical challenge'} · befriend ${c.name}`,
      action: '▶ Start challenge',
    })),
    { id: 'workshop', icon: '🎹', label: 'Chord Workshop', kind: 'workshop', blurb: 'Change one note and hear one chord turn into another', action: '▶ Open the workshop' },
    { id: 'hall', icon: '🏛️', label: 'Harmony Hall', kind: 'hall', blurb: 'Roman numerals, progressions and inversions', action: '▶ Enter the hall' },
    { id: 'circle', icon: '🔭', label: 'Circle of Fifths', kind: 'circle', blurb: 'Keys, key signatures and how they connect', action: '▶ Open the circle' },
    { id: 'plot', icon: '🏠', label: 'Home Plot', kind: 'build', blurb: 'Build and decorate your musical settlement', action: '🔨 Build here' },
  ];
}

export const isStopId = (stops, id) => stops.some((s) => s.id === id);
