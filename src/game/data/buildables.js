// Placeable building items. Each has a cost in Star Shards and a mesh builder
// drawing in src/art/items.js. Add new items here + a drawing there to extend.
export const BUILDABLES = [
  { id: 'note-tree', emoji: '🌳', name: 'Note Tree', cost: 10 },
  { id: 'mushroom-house', emoji: '🍄', name: 'Mushroom House', cost: 15 },
  { id: 'flower-patch', emoji: '🌷', name: 'Flower Patch', cost: 8 },
  { id: 'stone-arch', emoji: '⛩️', name: 'Stone Arch', cost: 20 },
  { id: 'harp-statue', emoji: '🪕', name: 'Harp Statue', cost: 30 },
  { id: 'crystal', emoji: '💎', name: 'Singing Crystal', cost: 12 },
  { id: 'rainbow-flag', emoji: '🚩', name: 'Rainbow Flag', cost: 6 },
  { id: 'drum-circle', emoji: '🥁', name: 'Drum Circle', cost: 25 },
  // Earned through music-theory work (`unlock` names the theory unlock id).
  { id: 'chord-chime', emoji: '🔔', name: 'Chord Chimes', cost: 5, unlock: 'chord-chime', how: 'Change a major chord into a minor one in the 🎹 Chord Workshop' },
  { id: 'seventh-tower', emoji: '🗼', name: 'Seventh Tower', cost: 15, unlock: 'seventh-tower', how: 'Build a seventh chord in the 🎹 Chord Workshop' },
  { id: 'cadence-bridge', emoji: '🌉', name: 'Cadence Bridge', cost: 15, unlock: 'cadence-bridge', how: 'Finish a progression with V – I in 🏛️ Harmony Hall' },
  { id: 'fifths-lantern', emoji: '🏮', name: 'Fifths Lantern', cost: 10, unlock: 'fifths-lantern', how: 'Explore six keys on the 🔭 Circle of Fifths' },
];

export const isUnlocked = (item, state) => !item.unlock || (state.theory?.unlocks ?? []).includes(item.unlock);

export const buildableById = (id) => BUILDABLES.find((b) => b.id === id) ?? null;
