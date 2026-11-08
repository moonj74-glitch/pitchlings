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
// Returns them sorted ascending so the grid order stays stable.
export function narrowChoices(correctPc, count, rng = Math.random) {
  const n = Math.max(1, Math.min(12, Math.floor(count)));
  const others = [];
  for (let pc = 0; pc < 12; pc++) if (pc !== correctPc) others.push(pc);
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
  if (result.correct) {
    return {
      icon: '✅', cls: 'good',
      title: assisted ? 'Correct — with a hint!' : 'Exactly right!',
      detail: `The note was ${result.targetNameBoth}.${assisted ? ` (found on attempt ${attempt}/${maxAttempts} — assisted)` : ''} You picked ${picked}.`,
      reveal: true,
      assisted,
    };
  }
  const more = guided && attempt < maxAttempts;
  const reveal = !more;
  const partial = result.pcOk !== result.octOk; // exactly one of name/octave right
  const title = reveal
    ? 'The answer was…'
    : partial
      ? (result.pcOk ? 'Right letter, wrong octave!' : 'Right octave, wrong note name!')
      : `Not quite — try again (attempt ${attempt}/${maxAttempts})`;
  const detail = reveal
    ? `The note was ${result.targetNameBoth}. You picked ${picked}.`
    : `You picked ${picked}. The choices are narrowed — the answer is among them!`;
  return {
    icon: reveal ? (partial ? '🟡' : '❌') : '❌',
    cls: reveal ? 'bad' : '',
    title, detail, reveal, assisted,
  };
}
