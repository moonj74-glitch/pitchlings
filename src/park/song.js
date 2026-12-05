// A Creature Composer song as notes to play. Pure (no DOM, no audio) so the
// composer and the bandstand play a song the same way, and Node can test it.
//
// A song is 16 steps, one per beat, four beats to a bar (the composer shows
// "Bars 1–2" and "Bars 3–4" of four steps each) and one chord per bar.
import { romanTriad } from './games/logic.js';

export const STEPS = 16;
export const BAR = 4;
export const TONIC = 60;
export const ROWS = [0, 2, 4, 5, 7, 9, 11, 12]; // C major, do..do
export const ROW_NAMES = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti', 'do'];
// The sound each musical creature makes when it plays the tune.
export const MELODY_VOICES = { arpeggio: 'flute', legato: 'flute', pentatonic: 'bell', octave: 'bell', fermata: 'voice', staccato: 'pluck', tonic: 'piano', chromatic: 'pluck', harmony: 'flute', counterpoint: 'flute' };
// Who plays before you have befriended a musical creature.
export const GUESTS = ['arpeggio', 'harmony'];

// The bandstand's own tune, for a player who has not written one yet.
export const STARTER_SONG = Object.freeze({
  id: 'starter', name: 'Plaza Welcome', starter: true, bpm: 112,
  melody: [0, 2, 4, 2, 3, 5, 4, null, 2, 4, 3, 1, 0, 4, 0, null],
  chords: ['I', 'IV', 'V', 'I'],
  voices: GUESTS,
});

export const secondsPerStep = (bpm) => 60 / Math.max(40, Math.min(200, Number(bpm) || 100));

// Every note of a song, in order of time. `transpose` moves the whole song
// (the bandstand plays in a different key each time, like every tune in the world).
export function songNotes(song, { transpose = 0, start = 0.1 } = {}) {
  const step = secondsPerStep(song.bpm);
  const voice = MELODY_VOICES[song.voices?.[0]] ?? 'flute';
  const notes = [];
  (song.melody ?? []).slice(0, STEPS).forEach((row, i) => {
    if (!Number.isInteger(row) || row < 0 || row >= ROWS.length) return;
    notes.push({ part: 'tune', step: i, midi: TONIC + ROWS[row] + transpose, instrument: voice, when: start + i * step, dur: step * 0.95, gain: 0.45 });
  });
  (song.chords ?? []).slice(0, STEPS / BAR).forEach((roman, bar) => {
    for (const m of romanTriad(TONIC - 12 + transpose, roman)) {
      notes.push({ part: 'chords', step: bar * BAR, midi: m, instrument: 'piano', when: start + bar * BAR * step, dur: BAR * step * 0.95, gain: 0.18 });
    }
  });
  return notes.sort((a, b) => a.when - b.when);
}

// How long the whole song lasts, in seconds (from its first beat).
export const songLength = (song, { start = 0.1 } = {}) => start + STEPS * secondsPerStep(song.bpm);

// A saved song is only played if it still makes sense (saves are sanitised on
// load, but a bandstand must never throw on an odd one).
export function playableSong(song) {
  return !!song && Array.isArray(song.melody) && song.melody.some((x) => Number.isInteger(x) && x >= 0 && x < ROWS.length);
}

// The bandstand's own tune is played by two of your musical friends (guests until then).
export function starterSong(isBefriended) {
  const friends = Object.keys(MELODY_VOICES).filter((id) => isBefriended(id));
  const voices = friends.length ? [friends[0], friends[1] ?? friends[0]] : [...GUESTS];
  return { ...STARTER_SONG, voices };
}

// Songs the bandstand can play: its own tune, then every saved song that has notes.
export function bandstandSongs(state, isBefriended) {
  return [starterSong(isBefriended), ...(state.compositions ?? []).filter(playableSong)];
}
