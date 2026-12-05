// The player's songs (written in the Creature Composer), as plain data. Pure
// module (no DOM, no audio): shared by the Composer and the Bandstand in the
// world, and unit-tested in Node.
import { romanTriad } from './games/logic.js';

export const ROWS = [0, 2, 4, 5, 7, 9, 11, 12]; // C major, do..do
export const ROW_NAMES = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti', 'do'];
export const ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
export const STEPS = 16;
export const PAGE = 8;
export const TONIC = 60;
// Who can perform: befriended creatures; until then two guest performers.
export const MELODY_VOICES = { arpeggio: 'flute', legato: 'flute', pentatonic: 'bell', octave: 'bell', fermata: 'voice', staccato: 'pluck', tonic: 'piano', chromatic: 'pluck', harmony: 'flute', counterpoint: 'flute' };
export const GUESTS = ['arpeggio', 'harmony'];

export const instrumentFor = (creatureId) => MELODY_VOICES[creatureId] ?? 'flute';
export const stepSeconds = (bpm) => 60 / Math.max(40, Math.min(200, Number(bpm) || 100)) / 2; // eighth notes

// Every sound in one performance of a song, in time order, `transpose`
// half steps from the written key. Times are seconds from the start.
//   { t, kind: 'note', step, midi, dur, instrument }
//   { t, kind: 'chord', bar, midis, dur }
//   { t, kind: 'beat', beat }           (a quarter-note pulse, for dancers)
export function songEvents(song, { transpose = 0 } = {}) {
  const beat = stepSeconds(song?.bpm);
  const melody = Array.isArray(song?.melody) ? song.melody.slice(0, STEPS) : [];
  const chords = Array.isArray(song?.chords) ? song.chords.slice(0, 4) : [];
  const lead = instrumentFor(song?.voices?.[0]);
  const out = [];
  melody.forEach((row, i) => {
    if (row == null || !Number.isInteger(row) || row < 0 || row >= ROWS.length) return;
    out.push({ t: i * beat, kind: 'note', step: i, midi: TONIC + ROWS[row] + transpose, dur: beat * 0.95, instrument: lead });
  });
  chords.forEach((roman, bar) => {
    if (!ROMANS.includes(roman)) return;
    out.push({ t: bar * 8 * beat, kind: 'chord', bar, midis: romanTriad(TONIC - 12 + transpose, roman), dur: 8 * beat * 0.95 });
  });
  for (let k = 0; k < STEPS / 2; k++) out.push({ t: k * 2 * beat, kind: 'beat', beat: k });
  const order = { chord: 0, note: 1, beat: 2 };
  return out.sort((a, b) => a.t - b.t || order[a.kind] - order[b.kind]);
}

export const songLength = (song) => STEPS * stepSeconds(song?.bpm);
export const noteCount = (song) => (Array.isArray(song?.melody) ? song.melody.filter((x) => x != null).length : 0);

// Who plays at the bandstand: the song's own tune and chord creatures, then up
// to `extra` more friends (newest first) who dance along. Guests from the
// Composer (before any friends) still play their parts.
export function bandFor(song, collection = [], { extra = 2 } = {}) {
  const voices = Array.isArray(song?.voices) ? song.voices.filter((v) => typeof v === 'string') : [];
  const lead = voices[0] ?? GUESTS[0];
  const chords = voices[1] ?? lead;
  const band = [{ id: lead, part: 'tune' }];
  if (chords !== lead) band.push({ id: chords, part: 'chords' });
  else band[0].part = 'tune and chords';
  const friends = (collection ?? []).filter((c) => c && typeof c.speciesId === 'string')
    .sort((a, b) => (b.caughtAt ?? 0) - (a.caughtAt ?? 0)).map((c) => c.speciesId);
  for (const id of friends) {
    if (band.length >= 2 + extra) break;
    if (!band.some((b) => b.id === id)) band.push({ id, part: 'dance' });
  }
  return band;
}

// Songs in the order the Bandstand offers them: most recently saved first.
export const songsForStage = (compositions) => [...(compositions ?? [])]
  .filter((s) => s && noteCount(s) > 0)
  .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
