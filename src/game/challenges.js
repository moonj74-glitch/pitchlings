// Challenge runner: runs the four milestone challenge types as DOM overlays
// on top of the 3D world. Every round records stats; success earns a creature
// (rarity rolled from performance) plus resources.
import { BOTH_NAMES, SHARP_NAMES, FLAT_NAMES, midiToName, midiToFreq, analyzeFreq, centsBetween, clampMidi } from '../core/notes.js';
import { INSTRUMENTS } from '../audio/engine.js';
import { difficultyLevel, recordRound, recordAttempt, getStats, accuracy, avgResponseMs } from './stats.js';
import { rollRarity, awardForPerformance, addCreature, checkAchievements, ACHIEVEMENTS, RARITY_MULTIPLIER } from './rewards.js';
import { patternForLevel, patternTokensForLevel, bpmForLevel, scoreTapBack, scoreSteadyBeat, gradeOf } from './rhythm.js';
import { buildNotation, renderNotationSvg, NOTATION_CAPTION } from './notation.js';
import { evaluateAnswer, narrowChoices, hintSizeAfterMisses, verdictInfo, maxAttemptsFor, normalizeMode } from './noteId.js';

const $ = (sel) => document.querySelector(sel);
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const NOTE_POOL_BY_LEVEL = [
  ['piano', 'flute'],
  ['piano', 'flute', 'bell'],
  ['piano', 'flute', 'bell', 'pluck'],
  ['piano', 'flute', 'bell', 'pluck', 'voice'],
  INSTRUMENTS.filter((i) => i !== 'click'),
];
const OCTAVES_BY_LEVEL = [[4, 5], [3, 5], [3, 6], [2, 6], [2, 7]];
const PAR_MS = [7000, 6000, 4500, 3200, 2400];
const SING_TOL_CENTS = 50;
const SING_HOLD_MS = [900, 900, 1000, 1100, 1200];

// A closed challenge must not advance a round, keep the microphone, or award
// something from a delayed callback. Each round/attempt owns its own scope.
export function createChallengeScope() {
  let active = true;
  const timers = new Set();
  const disposers = new Set();
  return {
    get active() { return active; },
    later(fn, ms) {
      if (!active) return null;
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (active) fn();
      }, ms);
      timers.add(timer);
      return timer;
    },
    onCleanup(fn) {
      if (active) disposers.add(fn);
      else fn();
    },
    cancel() {
      if (!active) return;
      active = false;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const dispose of disposers) dispose();
      disposers.clear();
    },
  };
}

let activeChallenge = null;

export function startChallenge(creature, ctx) {
  activeChallenge?.cancel();
  const { engine, state, save, toast } = ctx;
  const scope = createChallengeScope();
  let roundScope = null;
  let roundOpen = false;
  const overlay = $('#challenge-overlay');
  const body = $('#ch-body');
  const title = $('#ch-title');
  title.textContent = `${creature.emoji} ${creature.name}`;
  overlay.classList.remove('hidden');
  ctx.setFrozen(true);

  const level = difficultyLevel(state, creature.challenge.type);
  const rounds = creature.challenge.rounds;
  let roundIdx = 0;
  let correct = 0;
  let assistedCorrect = 0; // hinted successes, shown separately and worth half
  let responseMsTotal = 0;
  let responseCount = 0;
  let finished = false;
  let advanceTimer = null;

  const closeBtn = $('#ch-close');
  const onClose = () => {
    if (!scope.active) return;
    cleanup();
    overlay.classList.add('hidden');
    ctx.setFrozen(false);
    ctx.onChallengeEnd?.();
    if (activeChallenge === controller) activeChallenge = null;
  };
  const controller = { cancel: onClose };
  activeChallenge = controller;
  closeBtn.onclick = onClose;
  ctx.onChallengeStart?.(onClose);

  const onVisibility = () => {
    if (!document.hidden || !scope.active) return;
    onClose();
    toast('Challenge paused. Any unfinished round was not scored. Try again when ready.');
  };
  document.addEventListener('visibilitychange', onVisibility);
  scope.onCleanup(() => document.removeEventListener('visibilitychange', onVisibility));

  function cleanup() {
    roundOpen = false;
    roundScope?.cancel();
    scope.cancel();
    ctx.stopMic?.();
    engine.stopAll?.();
    closeBtn.onclick = null;
  }

  function dots() {
    const d = el('div', 'ch-rounds');
    for (let i = 0; i < rounds; i++) {
      const dot = el('span', 'dot');
      if (i < roundIdx) dot.classList.add('ok');
      if (i === roundIdx) dot.classList.add('now');
      d.appendChild(dot);
    }
    return d;
  }

  function feedback(text, cls = '') {
    const f = body.querySelector('.ch-feedback');
    if (f) { f.textContent = text; f.className = `ch-feedback ${cls}`; }
  }

  function outputIsRunning() {
    // Pure test engines have neither a context nor start(). Real playback must
    // be running; queuing a note into a suspended context is not hearing it.
    return engine.ctx ? engine.ctx.state === 'running' : typeof engine.start !== 'function';
  }

  function playbackStamp() {
    return { context: engine.ctx, audioTime: engine.ctx?.currentTime ?? engine.now(), wallTime: performance.now() };
  }

  function outputAdvanced(stamp, seconds = 0) {
    if (!stamp.context) return outputIsRunning();
    return engine.ctx === stamp.context && outputIsRunning()
      && stamp.context.currentTime - stamp.audioTime >= Math.max(0, seconds - 0.05);
  }

  function withPlaybackReady(lifetime, button, ready, unavailable, automatic = false) {
    if (!lifetime.active) return;
    if (outputIsRunning()) return ready();
    if (automatic || typeof engine.start !== 'function') { unavailable(); return; }
    button.disabled = true;
    button.textContent = 'Starting audio…';
    let start;
    try { start = engine.start(); } catch { unavailable(); return; }
    return Promise.resolve(start).then((ok) => {
      if (!lifetime.active) return;
      if (ok && outputIsRunning()) ready();
      else unavailable();
    }, () => { if (lifetime.active) unavailable(); });
  }

  function endChallenge() {
    if (!scope.active || finished) return;
    finished = true;
    const type = creature.challenge.type;
    const acc = rounds > 0 ? correct / rounds : 0;
    const avg = responseCount > 0 ? responseMsTotal / responseCount : null;
    const speedFactor = avg == null ? 0.5 : (avg <= PAR_MS[level - 1] ? 1 : Math.max(0, 1 - (avg - PAR_MS[level - 1]) / (PAR_MS[level - 1] * 2)));
    const effAcc = rounds > 0 ? Math.max(0, (correct - assistedCorrect * 0.5)) / rounds : 0;
    const performance = Math.min(1, 0.65 * effAcc + 0.35 * speedFactor);
    const success = acc >= 0.6;
    recordAttempt(state, type, success);
    ctx.stopMic?.();
    engine.stopAll?.();

    body.innerHTML = '';
    body.appendChild(el('div', 'ch-instructions', success
      ? `<b>You befriended ${creature.name}!</b> 🎉<br/>Accuracy: ${Math.round(acc * 100)}%${assistedCorrect ? ` (${assistedCorrect} assisted 🧭)` : ''}`
      : `Not quite this time — but every musician retries. 💪<br/>Accuracy: ${Math.round(acc * 100)}%${assistedCorrect ? ` (${assistedCorrect} assisted 🧭)` : ''} — try again!`));

    if (success) {
      const rng = ctx.rng ?? Math.random;
      const rarity = rollRarity({ next: () => (typeof rng === 'function' ? rng() : rng.next()), weighted: (entries) => {
        const total = entries.reduce((s, [, w]) => s + w, 0);
        let r = (typeof rng === 'function' ? rng() : rng.next()) * total;
        for (const [v, w] of entries) { r -= w; if (r <= 0) return v; }
        return entries[entries.length - 1][0];
      } }, performance);
      const creatureEntry = addCreature(state.collection, {
        speciesId: creature.id, rarity, caughtAt: Date.now(), source: type, performance: Math.round(performance * 100) / 100,
      });
      const award = awardForPerformance(performance);
      const bonus = Math.round((RARITY_MULTIPLIER[rarity] - 1) * 3);
      state.resources.shards += award.shards + bonus;
      state.resources.notes += award.notes;
      const newAch = checkAchievements(state, new Set(state.collection.map((c) => c.speciesId)).size, ctx.allSpeciesCount());
      save();
      ctx.onRewards?.();
      const card = el('div', 'ch-instructions');
      card.innerHTML = `
        <div style="font-size:44px">${creature.emoji}</div>
        <div style="font-size:20px;font-weight:bold">${creature.name} joined your collection!</div>
        <div class="rarity-${rarity}" style="font-weight:bold;text-transform:capitalize">${rarity}</div>
        <div style="margin-top:6px">+${award.shards + bonus} ⭐ &nbsp; +${award.notes} 🎵</div>`;
      body.appendChild(card);
      const demoBtn = el('button', 'ch-btn', `🔊 Hear ${creature.name}'s sound`);
      demoBtn.onclick = () => ctx.playCreatureDemo(creature);
      body.appendChild(demoBtn);
      for (const a of newAch) toast(`🏆 Achievement: ${a}`, 'good');
      toast(`${creature.emoji} ${creature.name} (${rarity}) caught!`, 'good');
    } else {
      state.resources.shards += 2;
      state.resources.notes += 1;
      save();
      ctx.onRewards?.();
      body.appendChild(el('div', 'ch-instructions', '+2 ⭐ +1 🎵 for practicing'));
    }

    const actions = el('div', 'ch-actions');
    const again = el('button', 'ch-btn primary', success ? 'Play again' : 'Try again');
    again.onclick = () => { if (scope.active) { onClose(); startChallenge(creature, ctx); } };
    const leave = el('button', 'ch-btn', 'Keep exploring');
    leave.onclick = onClose;
    actions.append(again, leave);
    body.appendChild(actions);
  }

  function nextRound() {
    if (!scope.active || finished) return;
    roundScope?.cancel();
    if (roundIdx >= rounds) { endChallenge(); return; }
    roundScope = createChallengeScope();
    roundOpen = true;
    body.innerHTML = '';
    body.appendChild(dots());
    const instr = el('div', 'ch-instructions');
    body.appendChild(instr);
    const fb = el('div', 'ch-feedback');
    body.appendChild(fb);
    const type = creature.challenge.type;
    if (type === 'noteId') runNoteId(instr, fb);
    else if (type === 'rhythm') runRhythm(instr, fb);
    else if (type === 'singMatch') runSing(instr, fb, false);
    else if (type === 'singMemory') runSing(instr, fb, true);
  }

  function finishRound(ok, responseMs = null, opts = {}) {
    if (!scope.active || finished || !roundOpen) return;
    roundOpen = false;
    roundScope?.cancel();
    ctx.stopMic?.();
    engine.stopAll?.();
    recordRound(state, creature.challenge.type, { correct: ok, responseMs, assisted: !!opts.assisted });
    if (ok) { correct++; if (opts.assisted) assistedCorrect++; }
    if (responseMs != null) { responseMsTotal += responseMs; responseCount++; }
    save();
    roundIdx++;
    // Longer, readable pauses for verdict panels; the Next button can skip ahead.
    advanceTimer = scope.later(() => { advanceTimer = null; nextRound(); }, opts.advanceMs ?? (ok ? 900 : 1600));
  }

  // The verdict panel's Next button: advance immediately instead of waiting.
  function advanceNow() {
    if (!scope.active || roundOpen || !advanceTimer) return;
    clearTimeout(advanceTimer);
    advanceTimer = null;
    nextRound();
  }

  // ================= NOTE IDENTIFICATION =================
  // Guided practice (default) allows 3 attempts per round and narrows the
  // pitch-class choices 12 -> 4 -> 2, always containing the correct answer.
  // Unaided mode ("Test myself") is a real assessment: one attempt, full grid,
  // no hints ever. Every answer gets an immediate visible response, and every
  // finished round shows a verdict panel that reveals the target note and
  // compares it with the picked answer, plus an explicit Next button.
  function runNoteId(instr, fb) {
    const lifetime = roundScope;
    const [lo, hi] = OCTAVES_BY_LEVEL[level - 1];
    const octave = lo + Math.floor(Math.random() * (hi - lo + 1));
    const pc = Math.floor(Math.random() * 12);
    const midi = octave * 12 + pc + 12; // midi = (octave+1)*12 + pc
    const instrument = NOTE_POOL_BY_LEVEL[level - 1][Math.floor(Math.random() * NOTE_POOL_BY_LEVEL[level - 1].length)];
    const replaysAllowed = level < 4;
    let playCount = 0;
    let playedAt = 0;
    let mode = normalizeMode(state.settings.noteIdMode);
    let maxAttempts = maxAttemptsFor(mode);
    let attempt = 0;
    let assisted = false;
    let chosenPc = null;
    let answered = false;
    let noteQueued = false;
    let output = null;

    const modeHint = () => (mode === 'guided'
      ? '<small>🧭 Guided practice: up to 3 tries; wrong answers narrow the choices (12→4→2). Assisted wins count as half.</small>'
      : '<small>🎯 Unaided test: one try, all 12 choices, no hints. This is the real assessment.</small>');
    instr.innerHTML = `Round ${roundIdx + 1}/${rounds} · Level ${level}<br/>
      🔊 Listen to the note, then choose its <b>name</b> and <b>octave</b>.<br/>
      <small>No reference note is played — trust your ears! 👂</small><br/>${modeHint()}`;

    const modeRow = el('div', 'mode-row');
    const guidedBtn = el('button', 'ch-btn', '🧭 Guided practice');
    const unaidedBtn = el('button', 'ch-btn', '🎯 Test myself (no hints)');
    const renderModeRow = () => {
      guidedBtn.classList.toggle('primary', mode === 'guided');
      unaidedBtn.classList.toggle('primary', mode === 'unaided');
    };
    const setMode = (m) => {
      if (attempt > 0 || answered) return; // lock once answering has started
      mode = normalizeMode(m);
      maxAttempts = maxAttemptsFor(mode);
      state.settings.noteIdMode = mode;
      save();
      renderModeRow();
      instr.innerHTML = instr.innerHTML.replace(/<small>🧭[\s\S]*$/, modeHint()).replace(/<small>🎯[\s\S]*$/, modeHint());
      fb.textContent = mode === 'guided'
        ? 'Guided practice: hints will narrow the choices after a miss.'
        : 'Unaided test: one attempt per round, no hints. Good luck! 🎯';
      fb.className = 'ch-feedback';
    };
    guidedBtn.onclick = () => setMode('guided');
    unaidedBtn.onclick = () => setMode('unaided');
    renderModeRow();
    modeRow.append(guidedBtn, unaidedBtn);

    const playBtn = el('button', 'play-btn', '▶ Play the note');
    const grid = el('div', 'note-grid');
    const octRow = el('div', 'octave-row hidden');

    const enableAnswers = (enabled) => {
      noteQueued = enabled;
      grid.querySelectorAll('button').forEach((b) => {
        b.disabled = !enabled || b.classList.contains('dimmed') || b.classList.contains('wrong');
      });
      octRow.querySelectorAll('button').forEach((b) => {
        b.disabled = !enabled || b.classList.contains('wrong');
      });
    };
    const replayLabel = () => {
      if (!replaysAllowed) return '♪ Played once (no replays at this level)';
      const left = Math.max(0, 3 - playCount);
      return left > 0 ? `🔁 Replay the note (${left} replay${left === 1 ? '' : 's'} left)` : '🔁 Replays used — answer from what you heard';
    };
    const retryPlayback = () => {
      if (!lifetime.active) return;
      if (noteQueued) playCount = Math.max(0, playCount - 1);
      engine.stopAll?.();
      enableAnswers(false);
      chosenPc = null;
      octRow.classList.add('hidden');
      playBtn.disabled = false;
      playBtn.textContent = '▶ Play / retry the note';
      fb.textContent = 'Audio is not ready. Tap Play to hear the note before answering. No round was scored.';
      fb.className = 'ch-feedback';
    };
    const play = (automatic = false) => {
      if (!lifetime.active) return;
      enableAnswers(false);
      return withPlaybackReady(lifetime, playBtn, () => {
        engine.stopAll?.();
        output = playbackStamp();
        engine.playNote(midi, { instrument, dur: 1.4, gain: 0.6 });
        playCount++;
        playedAt = performance.now();
        enableAnswers(true);
        fb.textContent = '';
        playBtn.disabled = !replaysAllowed || playCount >= 3;
        playBtn.textContent = replayLabel();
      }, retryPlayback, automatic);
    };
    const canAnswer = () => {
      if (!noteQueued) return false;
      if (!outputAdvanced(output)) { retryPlayback(); return false; }
      return true;
    };
    playBtn.onclick = () => play();

    BOTH_NAMES.forEach((name, pcIdx) => {
      const b = el('button', 'note-btn', name);
      b.onclick = () => {
        if (!lifetime.active || answered || !canAnswer()) return;
        chosenPc = pcIdx;
        grid.querySelectorAll('.note-btn').forEach((x) => x.classList.remove('picked'));
        b.classList.add('picked');
        octRow.classList.remove('hidden');
      };
      grid.appendChild(b);
    });

    function showVerdict(res, pickedPc, pickedOct, resp) {
      const isLast = roundIdx + 1 >= rounds;
      const v = verdictInfo(res, { pc: pickedPc, octave: pickedOct }, {
        attempt, maxAttempts, guided: mode === 'guided', assisted,
      });
      const panel = el('div', `verdict ${v.cls}`);
      panel.innerHTML = `<div class="verdict-icon">${v.icon}</div>
        <div class="verdict-title">${v.title}</div>
        <div class="verdict-detail">${v.detail} <span style="opacity:.75">(${(resp / 1000).toFixed(1)}s)</span></div>
        ${res.correct && assisted ? '<div class="verdict-badge">🧭 assisted — counts as half</div>' : ''}`;
      const next = el('button', 'ch-btn primary', isLast ? 'See results 🎉' : 'Next round ▶');
      next.onclick = () => advanceNow();
      panel.appendChild(next);
      body.appendChild(panel);
      fb.textContent = '';
      // Reveal the correct answer visually on the grid.
      grid.querySelectorAll('.note-btn').forEach((x, i) => {
        x.disabled = true;
        if (i === res.actualPc) x.classList.add('correct');
      });
      octRow.querySelectorAll('button').forEach((x, i) => {
        x.disabled = true;
        if (lo + i === res.actualOctave) x.classList.add('correct');
      });
      playBtn.disabled = true;
      const dotsEl = body.querySelector('.ch-rounds');
      if (dotsEl?.children[roundIdx]) dotsEl.children[roundIdx].classList.add(res.correct ? 'ok' : 'no');
    }

    function submit(octavePicked) {
      if (!lifetime.active || answered || !canAnswer()) return;
      if (chosenPc == null) {
        fb.textContent = '👆 Pick a note name first, then an octave.';
        fb.className = 'ch-feedback';
        return;
      }
      attempt++;
      const resp = performance.now() - playedAt;
      const pickedPc = chosenPc;
      const res = evaluateAnswer(midi, pickedPc, octavePicked);
      // Immediate visible response on both picked buttons.
      const pcBtn = grid.querySelectorAll('.note-btn')[pickedPc];
      pcBtn?.classList.add(res.pcOk ? 'correct' : 'wrong');
      const ob = octRow.querySelectorAll('button')[octavePicked - lo];
      ob?.classList.add(res.octOk ? 'correct' : 'wrong');

      if (res.correct || attempt >= maxAttempts) {
        answered = true;
        if (res.correct && attempt > 1) assisted = true;
        showVerdict(res, pickedPc, octavePicked, resp);
        finishRound(res.correct, resp, { assisted: res.correct && assisted, advanceMs: res.correct ? 4200 : 5200 });
        return;
      }
      // Guided hint: narrow the remaining pitch-class choices (always
      // including the correct one) and keep the round open for another try.
      assisted = true;
      const keep = new Set(narrowChoices(res.actualPc, hintSizeAfterMisses(attempt)));
      grid.querySelectorAll('.note-btn').forEach((x, i) => {
        if (!keep.has(i)) { x.classList.add('dimmed'); x.disabled = true; }
        x.classList.remove('picked');
      });
      octRow.querySelectorAll('button').forEach((x, i) => {
        if (lo + i !== octavePicked && !x.classList.contains('wrong')) x.disabled = false;
      });
      chosenPc = null;
      octRow.classList.add('hidden');
      const v = verdictInfo(res, { pc: pickedPc, octave: octavePicked }, {
        attempt, maxAttempts, guided: true, assisted: true,
      });
      fb.textContent = `${v.icon} ${v.title} ${v.detail} (attempt ${attempt}/${maxAttempts})`;
      fb.className = 'ch-feedback';
    }

    for (let o = lo; o <= hi; o++) {
      const b = el('button', 'octave-btn', `Octave ${o}`);
      b.onclick = () => submit(o);
      octRow.appendChild(b);
    }

    body.append(modeRow, playBtn, grid, octRow);
    play(true); // Auto-play only when output is already running; otherwise require a tap.
  }
  // ================= RHYTHM =================
  function runRhythm(instr, fb) {
    const lifetime = roundScope;
    const lvl = Math.max(1, level);
    const steadyMode = lvl >= 3 && roundIdx % 2 === 1; // alternate "keep the beat" rounds at higher levels
    const bpm = bpmForLevel(lvl);
    const rngPick = { pick: (arr) => arr[Math.floor(Math.random() * arr.length)] };
    // Tokens can include rests, so the notation view shows real rests/measures.
    const tokens = steadyMode
      ? Array.from({ length: 8 }, () => ({ beats: 1, note: true }))
      : patternTokensForLevel(lvl, rngPick);
    const noteEvents = [];
    tokens.forEach((t, i) => { if (t.note) noteEvents.push(i); });
    const pattern = noteEvents.map((i) => tokens[i].beats); // played note durations (for scoring text)
    const beat = 60 / bpm;

    instr.innerHTML = steadyMode
      ? `Round ${roundIdx + 1}/${rounds} · ${bpm} BPM<br/>▶ Follow the steady beat — tap the pad <b>in time</b> with each tick (8 taps).<br/><small>🥁 This round measures <b>rhythm (timing)</b> only — pitch is not tested.</small>`
      : `Round ${roundIdx + 1}/${rounds} · ${bpm} BPM<br/>▶ Listen to the rhythm (with a 4-beat count-in), then <b>tap it back</b>. The notation below shows the same rhythm.<br/><small>🥁 This round measures <b>rhythm (timing)</b> only — pitch is not tested.</small>`;

    const playBtn = el('button', 'play-btn', '▶ Play the rhythm');
    const pad = el('div', 'tap-pad hidden', steadyMode ? '🥁 Tap in time!' : '🥁 Tap it back!');
    const dotsRow = el('div', 'beat-dots');
    const expectedTaps = noteEvents.length;
    for (let i = 0; i < expectedTaps; i++) dotsRow.appendChild(el('span', 'beat-dot'));
    // Synchronized standard notation (single-line rhythm staff) for the pattern.
    const notation = el('div', 'notation');
    notation.innerHTML = renderNotationSvg(buildNotation(tokens))
      + `<div class="notation-caption">${NOTATION_CAPTION} · ${bpm} BPM · ${buildNotation(tokens).timeSignature}</div>`;
    notation.litCount = 0;
    const lightNote = (eventIndex, cls = 'lit') => {
      const g = notation.querySelector(`#nev-${eventIndex}`);
      if (g) g.classList.add(cls);
      if (cls === 'lit') notation.litCount = (notation.litCount || 0) + 1;
    };
    body.append(playBtn, notation, dotsRow, pad);

    let refTimes = null;
    let noteOnsets = []; // [{ eventIndex, at }] in seconds from play start
    let tapTimes = [];
    let listening = false;
    let playback = null;
    let output = null;

    function retryPlayback() {
      if (!lifetime.active) return;
      playback?.cancel();
      engine.stopAll?.();
      listening = false;
      tapTimes = [];
      pad.classList.add('hidden');
      dotsRow.children && [...dotsRow.children].forEach((dot) => dot.classList.remove('lit'));
      notation.querySelectorAll('.nev').forEach((g) => { g.classList.remove('lit'); g.classList.remove('tapped'); });
      notation.litCount = 0;
      playBtn.disabled = false;
      playBtn.textContent = '▶ Play / retry the rhythm';
      fb.textContent = 'Audio was unavailable or interrupted. Replay the rhythm when ready; no round was scored.';
      fb.className = 'ch-feedback';
    }

    playBtn.onclick = () => {
      if (!lifetime.active || playBtn.disabled) return;
      playBtn.disabled = true;
      return withPlaybackReady(lifetime, playBtn, () => {
        const attempt = createChallengeScope();
        playback = attempt;
        lifetime.onCleanup(() => attempt.cancel());
        output = playbackStamp();
        fb.textContent = '';
        tapTimes = [];
        pad.classList.remove('hidden');
        pad.textContent = '👂 Count-in…';
        // 4-beat count-in, then the pattern.
        for (let i = 0; i < 4; i++) engine.playTick({ when: 0.4 + i * beat, high: i === 0, gain: 0.35 });
        const start = 0.4 + 4 * beat;
        let acc = start;
        refTimes = [];
        if (steadyMode) {
          for (let i = 0; i < 8; i++) {
            const at = engine.playTick({ when: acc + i * beat, high: i % 4 === 0, gain: 0.5 });
            refTimes.push(engine.perfTimeFor(at));
            noteOnsets.push({ eventIndex: i, at: acc + i * beat });
            attempt.later(() => lightNote(i), (acc + i * beat) * 1000);
          }
          attempt.later(() => {
            if (!outputAdvanced(output, start)) { retryPlayback(); return; }
            listening = true;
            pad.textContent = '🥁 Tap in time! (8 taps)';
          }, start * 1000);
          attempt.later(evaluate, (start + 8 * beat + 2.5) * 1000);
        } else {
          noteOnsets = [];
          for (let i = 0; i < tokens.length; i++) {
            if (tokens[i].note) {
              const at = engine.playTick({ when: acc, high: noteOnsets.length === 0, gain: 0.5 });
              refTimes.push(engine.perfTimeFor(at));
              noteOnsets.push({ eventIndex: i, at: acc });
              attempt.later(() => lightNote(i), acc * 1000); // highlight in sync with playback
            }
            acc += tokens[i].beats * beat;
          }
          const totalMs = (acc - start) * 1000;
          attempt.later(() => { pad.textContent = '👂 Listen to the rhythm…'; }, start * 1000);
          attempt.later(() => {
            if (!outputAdvanced(output, acc)) { retryPlayback(); return; }
            listening = true;
            pad.textContent = `🥁 Your turn! (${pattern.length} taps)`;
            attempt.later(evaluate, totalMs * 1.6 + 3000);
          }, (acc + 0.35) * 1000); // Includes count-in AND the complete reference pattern.
        }
      }, retryPlayback);
    };

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!lifetime.active || !listening) return;
      if (steadyMode && !outputAdvanced(output, (performance.now() - output.wallTime) / 1000 - 0.1)) {
        retryPlayback();
        return;
      }
      const t = performance.now() - (state.settings.inputLatencyMs || 0);
      tapTimes.push(t);
      pad.classList.add('hit');
      playback.later(() => pad.classList.remove('hit'), 90);
      // Light the corresponding beat dot and the notated note the tap answers.
      const idx = tapTimes.length - 1;
      if (dotsRow.children[idx]) dotsRow.children[idx].classList.add('lit');
      if (noteOnsets[idx]) lightNote(noteOnsets[idx].eventIndex, 'tapped');
      if (tapTimes.length >= expectedTaps) evaluate();
    });

    function evaluate() {
      if (!lifetime.active || !listening) return;
      if (steadyMode && !outputAdvanced(output, (performance.now() - output.wallTime) / 1000 - 0.1)) {
        retryPlayback();
        return;
      }
      listening = false;
      if (tapTimes.length < 2) {
        fb.textContent = 'Tap along with the pad! Try again.';
        fb.className = 'ch-feedback bad';
        finishRound(false);
        return;
      }
      let res;
      if (steadyMode) res = scoreSteadyBeat(tapTimes, bpm, { inputLatencyMs: state.settings.inputLatencyMs });
      else res = scoreTapBack(refTimes, tapTimes, { inputLatencyMs: state.settings.inputLatencyMs });
      const g = gradeOf(res.score);
      const complete = tapTimes.length === expectedTaps;
      fb.textContent = complete ? `${g.label} (score ${Math.round(res.score * 100)}%)`
        : `Recorded ${tapTimes.length}/${expectedTaps} taps — try the complete pattern again.`;
      fb.className = `ch-feedback ${g.cls}`;
      finishRound(complete && res.score >= 0.6, null);
    }
  }

  // ================= SINGING (mic) =================
  async function runSing(instr, fb, fromMemory) {
    const lifetime = roundScope;
    const range = state.settings.vocalRange;
    const lo = Math.max(45, range?.low), hi = Math.min(96, range?.high);
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) {
      instr.textContent = 'Your singing range needs to be set before this challenge. No round has been scored.';
      const settings = el('button', 'ch-btn primary', '🎙️ Set a comfortable singing range');
      settings.onclick = () => {
        if (!lifetime.active) return;
        onClose();
        ctx.openMicDialog?.();
      };
      body.appendChild(settings);
      return;
    }
    const target = lo + Math.floor(Math.random() * (hi - lo + 1));
    const levelHold = SING_HOLD_MS[level - 1] ?? 1000;

    instr.innerHTML = fromMemory
      ? `Round ${roundIdx + 1}/${rounds} · Level ${level}<br/>
         🎼 The note is <b style="font-size:30px;color:#ffd166">${midiToName(target, 'both')}</b><br/>
         <small>Sing it <b>from memory</b> — no reference is played — and hold it steady. No peeking at a piano! 😉</small>`
      : `Round ${roundIdx + 1}/${rounds} · Level ${level}<br/>
         🔊 First <b>listen</b> to the note, then <b>sing it back</b> and hold it steady.`;

    const hearBtn = el('button', 'play-btn', '▶ Hear the note');
    const singBtn = el('button', 'ch-btn primary hidden', '🎙️ Sing it now');
    const helpBtn = el('button', 'ch-btn hidden', '🎹 Microphone settings / piano');
    helpBtn.onclick = () => { if (lifetime.active) ctx.openMicDialog?.(); };
    const meterWrap = el('div', 'meter-wrap hidden');
    const label = el('div', 'meter-label', '—');
    const meter = el('div', 'meter');
    const targetZone = el('div', 'meter-target');
    const needle = el('div', 'meter-needle');
    meter.append(targetZone, needle);
    const holdBar = el('div', 'hold-bar');
    const holdFill = el('div', 'hold-fill');
    holdBar.appendChild(holdFill);
    meterWrap.append(label, meter, holdBar);
    body.append(hearBtn, singBtn, meterWrap, helpBtn);
    let referenceReady = fromMemory;

    if (fromMemory) {
      hearBtn.classList.add('hidden');
      singBtn.classList.remove('hidden');
    } else {
      const retryReference = () => {
        if (!lifetime.active) return;
        engine.stopAll?.();
        referenceReady = false;
        hearBtn.disabled = false;
        hearBtn.textContent = '▶ Play / retry the note';
        singBtn.disabled = true;
        fb.textContent = 'Audio was unavailable or interrupted. Tap Play to hear the whole note first. No round was scored.';
        fb.className = 'ch-feedback';
      };
      const playReference = (automatic = false) => {
        if (!lifetime.active) return;
        referenceReady = false;
        singBtn.disabled = true;
        singBtn.classList.remove('hidden');
        return withPlaybackReady(lifetime, hearBtn, () => {
          engine.stopAll?.();
          const reference = playbackStamp();
          engine.playNote(target, { instrument: 'flute', dur: 1.6, gain: 0.6 });
          fb.textContent = '';
          hearBtn.disabled = true;
          hearBtn.textContent = '👂 Listen…';
          // Wait for the note and its release tail before accepting microphone input.
          lifetime.later(() => {
            if (!outputAdvanced(reference, 2)) { retryReference(); return; }
            referenceReady = true;
            hearBtn.disabled = false;
            hearBtn.textContent = '▶ Hear it again';
            singBtn.disabled = false;
          }, 2200);
        }, retryReference, automatic);
      };
      hearBtn.onclick = () => playReference();
      playReference(true);
    }

    singBtn.onclick = async () => {
      if (!lifetime.active || singBtn.disabled || !referenceReady) return;
      singBtn.disabled = true;
      hearBtn.disabled = true;
      helpBtn.classList.add('hidden');
      engine.stopAll?.();
      fb.textContent = 'Connecting the microphone…';
      fb.className = 'ch-feedback';
      let tracker = null;
      try { tracker = await ctx.ensureMic(); } catch { /* Offer a retry without scoring device failure. */ }
      if (!lifetime.active) return;

      const retry = (message) => {
        if (!lifetime.active) return;
        fb.textContent = `${message} This round was not scored.`;
        fb.className = 'ch-feedback';
        singBtn.disabled = false;
        singBtn.textContent = '🎙️ Try microphone again';
        singBtn.classList.remove('hidden');
        hearBtn.disabled = false;
        helpBtn.classList.remove('hidden');
        meterWrap.classList.add('hidden');
      };
      if (!tracker) {
        retry('Microphone unavailable. Retry, or open the piano playground.');
        return;
      }
      const attempt = createChallengeScope();
      lifetime.onCleanup(() => attempt.cancel());
      meterWrap.classList.remove('hidden');
      singBtn.classList.add('hidden');
      fb.textContent = 'Sing a comfortable note. You can stop or close this challenge at any time.';
      const targetFreq = midiToFreq(target);
      let holdMs = 0;
      let lastT = null;
      let voicedMs = 0;
      let voicedFrames = 0;
      const startedAt = performance.now();

      const onPitch = (p) => {
        if (!attempt.active || !lifetime.active) return;
        const now = performance.now();
        const gap = lastT == null ? 0 : now - lastT;
        // A stalled callback stream is not a sustained note. Never count startup
        // latency or a background-tab gap as time spent singing in tune.
        if (gap > 250) holdMs = 0;
        const dt = Math.max(0, Math.min(100, gap));
        lastT = now;
        if (!p || !Number.isFinite(p.rawFreq) || p.rawFreq <= 0) {
          label.textContent = '🎙️ sing…';
          needle.style.left = '50%';
          holdMs = Math.max(0, holdMs - dt * 0.5);
          holdFill.style.width = `${(holdMs / levelHold) * 100}%`;
          return;
        }
        voicedFrames++;
        voicedMs += dt;
        const cents = centsBetween(targetFreq, p.rawFreq);
        const clamped = Math.max(-100, Math.min(100, cents));
        needle.style.left = `${50 + clamped / 2}%`;
        const inTune = Math.abs(cents) <= SING_TOL_CENTS;
        const verdict = inTune ? '✅ in tune!' : cents > 0 ? '🔺 a bit sharp' : '🔻 a bit flat';
        label.textContent = `${p.nameBoth} (${Math.round(cents)}¢) ${verdict}`;
        label.style.color = inTune ? '#6ee7a0' : cents > 0 ? '#ffd166' : '#7ec8ff';
        if (inTune) {
          holdMs += dt;
          if (holdMs >= levelHold) {
            fb.textContent = `✨ Beautiful ${midiToName(target)} — held steady! (${((now - startedAt) / 1000).toFixed(1)}s)`;
            fb.className = 'ch-feedback good';
            attempt.cancel();
            finishRound(true, now - startedAt);
            return;
          }
        } else {
          holdMs = Math.max(0, holdMs - dt * 1.5);
        }
        holdFill.style.width = `${Math.min(100, (holdMs / levelHold) * 100)}%`;
      };
      tracker.onPitch = onPitch;
      attempt.onCleanup(() => {
        if (tracker.onPitch === onPitch) tracker.onPitch = () => {};
        ctx.stopMic?.();
      });
      const checkCapture = () => {
        if ((tracker.isActive && !tracker.isActive()) || (tracker.isHealthy && !tracker.isHealthy())) {
          attempt.cancel();
          retry('Microphone capture was interrupted. Reconnect when ready.');
          return;
        }
        attempt.later(checkCapture, 500);
      };
      attempt.later(checkCapture, 500);
      // A real deadline, independent of pitch callbacks (including total silence).
      attempt.later(() => {
        attempt.cancel();
        if (voicedFrames < 3 || voicedMs < 150) {
          retry('No clear sung note was measured. Check the microphone and try again.');
          return;
        }
        fb.textContent = `Aim for ${midiToName(target, 'both')} — try again when you are ready.`;
        fb.className = 'ch-feedback bad';
        finishRound(false, performance.now() - startedAt);
      }, 12000);
    };
  }

  nextRound();
  return onClose;
}
