// Rhythm scoring. Pure module — unit-testable in Node.
// Scoring compares inter-onset intervals (IOIs) rather than absolute times,
// which cancels any constant input latency of the device/touchscreen.

// Convert onset times (ms) to inter-onset intervals.
export function iois(onsetsMs) {
  const out = [];
  for (let i = 1; i < onsetsMs.length; i++) out.push(onsetsMs[i] - onsetsMs[i - 1]);
  return out;
}

// Score a tap-back: reference IOIs vs tapped IOIs.
// Returns { score 0..1, perTap: [{errMs, grade}], matched, expected }.
// Tolerance grows with tempo: tol = max(70ms, 0.22 * refIOI).
export function scoreTapBack(refOnsetsMs, tapOnsetsMs, { inputLatencyMs = 0 } = {}) {
  const ref = iois(refOnsetsMs).map((v) => v); // latency cancels in IOIs; param kept for future absolute modes
  const tap = iois(tapOnsetsMs);
  const expected = ref.length;
  const matched = Math.min(ref.length, tap.length);
  if (expected === 0) return { score: tap.length === 0 ? 1 : 0, perTap: [], matched, expected };

  const perTap = [];
  let total = 0;
  for (let i = 0; i < matched; i++) {
    const err = Math.abs(tap[i] - ref[i]);
    const tol = Math.max(70, ref[i] * 0.22);
    const s = Math.max(0, 1 - err / (tol * 2.2));
    perTap.push({ errMs: Math.round(err), grade: err <= tol * 0.5 ? 'perfect' : err <= tol ? 'good' : s > 0.35 ? 'ok' : 'miss', score: s });
    total += s;
  }
  // Penalty for missing/extra taps.
  const countPenalty = Math.abs(tap.length - ref.length) / (expected + 1);
  let score = total / expected;
  score = Math.max(0, score * (1 - countPenalty * 0.6));
  return { score, perTap, matched, expected, extraTaps: Math.max(0, tap.length - ref.length) };
}

// Steady-beat mode: player taps along with a metronome at bpm for `beats` beats.
// Score = how consistently the tapped IOIs match 60000/bpm.
export function scoreSteadyBeat(tapOnsetsMs, bpm, { inputLatencyMs = 0 } = {}) {
  const tap = iois(tapOnsetsMs);
  if (tap.length < 2) return { score: 0, cv: 1, meanIoi: 0, targetIoi: 60000 / bpm };
  const target = 60000 / bpm;
  const mean = tap.reduce((a, b) => a + b, 0) / tap.length;
  const variance = tap.reduce((a, b) => a + (b - mean) ** 2, 0) / tap.length;
  const cv = Math.sqrt(variance) / mean; // coefficient of variation
  const meanErr = Math.abs(mean - target) / target;
  // Consistency dominates; tempo accuracy contributes.
  const score = Math.max(0, (1 - cv * 2.2) * 0.7 + (1 - Math.min(1, meanErr * 2)) * 0.3);
  return { score: Math.min(1, score), cv, meanIoi: mean, targetIoi: target };
}

// Map a 0..1 score to a grade label.
export function gradeOf(score) {
  if (score >= 0.92) return { label: 'Perfect! ✨', cls: 'good' };
  if (score >= 0.75) return { label: 'Great! 🎵', cls: 'good' };
  if (score >= 0.5) return { label: 'Good try — again? 💪', cls: '' };
  return { label: 'Tricky! Listen once more 👂', cls: 'bad' };
}

// Generate a rhythm pattern (in beats) for a difficulty level.
// Level 1: straight quarters. Higher levels add eighths and syncopation.
export function patternForLevel(level, rng) {
  const lvl = Math.max(1, Math.min(5, level));
  const pool = {
    1: [[1], [1, 1]],
    2: [[1], [0.5, 0.5], [1, 1]],
    3: [[0.5, 0.5], [1], [0.5, 0.5, 1], [1, 0.5, 0.5]],
    4: [[0.5, 0.5, 1], [0.5, 1, 0.5], [1, 0.5, 0.5], [0.25, 0.25, 0.5, 1]],
    5: [[0.5, 0.5, 0.5, 0.5], [0.25, 0.75, 0.5, 0.5], [1, 0.25, 0.25, 0.5], [0.75, 0.25, 0.5, 0.5]],
  }[lvl];
  // Build exactly 4 beats from pool cells.
  const cells = [];
  let beats = 0;
  while (beats < 4) {
    const remaining = 4 - beats;
    const options = pool.filter((c) => c.reduce((a, b) => a + b, 0) <= remaining);
    const cell = options.length > 0 ? rng.pick(options) : [1];
    cells.push(...cell);
    beats += cell.reduce((a, b) => a + b, 0);
  }
  return cells;
}

export function bpmForLevel(level) {
  return [92, 100, 108, 120, 132][Math.max(1, Math.min(5, level)) - 1];
}
