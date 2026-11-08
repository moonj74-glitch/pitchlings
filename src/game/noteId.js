// Pure note-identification game logic: answer evaluation, guided-practice
// hint narrowing, scoring and verdict text. No DOM — unit-testable in Node.
// Guided hints exist ONLY in guided practice; the unaided assessment path
// never calls narrowChoices and always offers the full 12 pitch classes.
import { BOTH_NAMES, midiToName } from '../core/notes.js';

export const NOTE_ID_MODES = { GUIDED: 'guided', UNAIDED: 'unaided' };
export const GUIDED_ATTEMPTS = 3;          // attempts per round in guided practice
export const HINT_SIZES = [4, 2];           // after miss 1 -> 4 choices, after miss 2 -> 2

export function normalizeMode(mode) {
  return mode === NOTE_ID_MODES.UNAIDED ? NOTE_ID_MODES.UNAIDED : NOTE_ID_MODES.GUIDED;
}

export function maxAttemptsFor(mode) {
  return normalizeMode(mode) === NOTE_ID_MODES.GUIDED ? GUIDED_ATTEMPTS : 1;
}

// Evaluate a submitted answer (pitch class + octave) against the target midi.
export function evaluateAnswer(midi, pc, octave) {
  const m = Math.round(midi);
  const actualPc = ((m % 12) + 12) % 12;
  const actualOctave = Math.floor(m / 12) - 1;
  const pcOk = pc === actualPc;
  const octOk = octave === actualOctave;
  return {
    correct: pcOk && octOk,
    pcOk,
    octOk,
    actualPc,
    actualOctave,
    targetName: midiToName(m),
    targetNameBoth: midiToName(m, 'both'),
  };
}

// Pick `count` pitch-class choices that always include the correct one.
// Pitch classes already answered wrongly (`exclude`) are never offered again
// as distractors, so "two choices left" really means two live choices.
// Returns them sorted ascending so the grid order stays stable.
export function narrowChoices(correctPc, count, rng = Math.random, exclude = []) {
  const n = Math.max(1, Math.min(12, Math.floor(count)));
  const ruledOut = new Set(exclude);
  const others = [];
  for (let pc = 0; pc < 12; pc++) if (pc !== correctPc && !ruledOut.has(pc)) others.push(pc);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const picks = others.slice(0, n - 1);
  picks.push(correctPc);
  return picks.sort((a, b) => a - b);
}

// Which hint size applies after `misses` wrong attempts (0 = no narrowing yet).
export function hintSizeAfterMisses(misses) {
  if (misses <= 0) return 12;
  return HINT_SIZES[Math.min(misses, HINT_SIZES.length) - 1];
}

const INTERVAL_NAMES = ['unison', 'minor 2nd', 'major 2nd', 'minor 3rd', 'major 3rd', 'perfect 4th',
  'tritone', 'perfect 5th', 'minor 6th', 'major 6th', 'minor 7th', 'major 7th'];

// Plain-language relationship between the picked note and the actual note.
export function relationText(targetMidi, pickedMidi) {
  if (!Number.isFinite(pickedMidi)) return '';
  const diff = Math.round(pickedMidi) - Math.round(targetMidi);
  if (diff === 0) return 'Same note — spot on.';
  const dir = diff > 0 ? 'higher' : 'lower';
  const dist = Math.abs(diff);
  const octaves = Math.floor(dist / 12);
  const rest = dist % 12;
  if (rest === 0) {
    return `Right note name, but ${octaves === 1 ? 'one octave' : `${octaves} octaves`} ${dir} than the answer.`;
  }
  const semis = `${dist} semitone${dist === 1 ? '' : 's'}`;
  const name = octaves > 0
    ? `${octaves === 1 ? 'an octave' : `${octaves} octaves`} + a ${INTERVAL_NAMES[rest]}`
    : `a ${INTERVAL_NAMES[rest]}`;
  return `Your pick was ${semis} ${dir} than the answer (${name}).`;
}

export const midiFor = (pc, octave) => (octave + 1) * 12 + pc;

// Round score: unaided correct = 1, assisted correct = 0.5, wrong = 0.
export function roundScore(correct, assisted) {
  if (!correct) return 0;
  return assisted ? 0.5 : 1;
}

// Human-readable verdict for the UI. `chosen` = { pc, octave } or null.
// On the final allowed attempt every wrong verdict reveals the target and
// compares it with the picked answer.
export function verdictInfo(result, chosen, { attempt = 1, maxAttempts = 1, assisted = false, guided = false } = {}) {
  const picked = chosen ? `${BOTH_NAMES[chosen.pc]}${chosen.octave}` : '—';
  const relation = chosen ? relationText(midiFor(result.actualPc, result.actualOctave), midiFor(chosen.pc, chosen.octave)) : '';
  if (result.correct) {
    return {
      icon: '✅', cls: 'good',
      title: assisted ? 'Correct — with a hint!' : 'Exactly right!',
      detail: `The note was ${result.targetNameBoth}.${assisted ? ` Found on try ${attempt} of ${maxAttempts}, with hints.` : ''} You picked ${picked}.`,
      relation,
      reveal: true,
      assisted,
    };
  }
  const more = guided && attempt < maxAttempts;
  const reveal = !more;
  const partial = result.pcOk !== result.octOk; // exactly one of name/octave right
  const what = partial
    ? (result.pcOk ? 'Right note name, wrong octave.' : 'Right octave, wrong note name.')
    : 'Not that note.';
  const title = reveal ? `Not this time — ${what[0].toLowerCase()}${what.slice(1)}` : `${what} Try ${attempt + 1} of ${maxAttempts}.`;
  const detail = reveal
    ? `The note was ${result.targetNameBoth}. You picked ${picked}.`
    : `You picked ${picked}. ${result.pcOk ? 'Keep the note name; choose a different octave.' : 'The choices are narrowed — the answer is still among them.'}`;
  return {
    icon: partial ? '🟡' : '❌',
    cls: reveal ? 'bad' : '',
    title, detail, relation: reveal ? relation : '', reveal, assisted,
  };
}
