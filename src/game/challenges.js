// Challenge runner: runs the four original creature challenge types as DOM
// overlays over the music park. Every round records stats; success earns a creature
// (rarity rolled from performance) plus resources.
import { BOTH_NAMES, SHARP_NAMES, FLAT_NAMES, midiToName, midiToFreq, analyzeFreq, centsBetween, clampMidi } from '../core/notes.js';
import { sameComfort, comfortRange, centsAnyOctave, ANY_OCTAVE_NOTE } from '../core/comfort.js';
import { tapTime } from '../core/tapTime.js';
import { focusFresh } from '../core/heldKey.js';
import { INSTRUMENTS } from '../audio/engine.js';
import { difficultyLevel, recordRound, recordAttempt, getStats, accuracy, avgResponseMs } from './stats.js';
import { rollRarity, awardForPerformance, addCreature, checkAchievements, ACHIEVEMENTS, RARITY_MULTIPLIER } from './rewards.js';
import { patternForLevel, bpmForLevel, scoreTapBack, scoreSteadyBeat, gradeOf } from './rhythm.js';
import { buildNotation, renderNotationSvg, NOTATION_CAPTION } from './notation.js';
import { chunkyCreature } from '../art/chunky.js';
import { evaluateAnswer, narrowChoices, hintSizeAfterMisses, verdictInfo, maxAttemptsFor, normalizeMode, midiFor } from './noteId.js';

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
  let assistedCorrect = 0; // hinted successes: shown separately, half weight for rarity
  let responseMsTotal = 0;
  let responseCount = 0;
  let finished = false;
  let awaitingNext = false; // a finished round is waiting for the player's Next tap
  const roundResults = [];  // 'ok' | 'assist' | 'no' per finished round
  // Note-ID mode is fixed for a whole challenge once the first answer is given.
  let noteIdMode = normalizeMode(state.settings.noteIdMode);
  let noteIdModeLocked = false;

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
      if (i < roundIdx) dot.classList.add(roundResults[i] ?? 'ok');
      if (i === roundIdx && !awaitingNext) dot.classList.add('now');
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
      && stamp.context.currentTime > stamp.audioTime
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

    const resultLine = assistedCorrect > 0
      ? `Correct: ${correct}/${rounds} — ${correct - assistedCorrect} on your own, ${assistedCorrect} with hints 🧭`
      : `Accuracy: ${Math.round(acc * 100)}%`;
    body.innerHTML = '';
    body.appendChild(el('div', 'ch-instructions', success
      ? `<b>You befriended ${creature.name}!</b> 🎉<br/>${resultLine}`
      : `Not quite this time — but every musician retries. 💪<br/>${resultLine} — try again!`));
    ctx.speak?.(success ? `You befriended ${creature.name}!` : 'Not quite this time. Every musician retries.');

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
        <div class="results-art">${ctx.creatureArt ? ctx.creatureArt(creature, { mood: 'awake', celebrate: true }) : creature.look ? chunkyCreature(creature, { mood: 'awake', celebrate: true }) : creature.emoji}</div>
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
    const leave = el('button', 'ch-btn', '‹ Back to walking');
    leave.onclick = onClose;
    actions.append(again, leave);
    body.appendChild(actions);
  }

  // Read-aloud (when the player has switched it on) says the one thing to do.
  const say = (instr, text) => ctx.speak?.(text ?? instr.textContent);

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
    const assisted = !!(ok && opts.assisted);
    recordRound(state, creature.challenge.type, { correct: ok, responseMs, assisted });
    if (ok) { correct++; if (assisted) assistedCorrect++; }
    roundResults[roundIdx] = ok ? (assisted ? 'assist' : 'ok') : 'no';
    const dotsEl = body.querySelector('.ch-rounds');
    const dot = dotsEl?.children[roundIdx];
    if (dot) { dot.classList.remove('now'); dot.classList.add(roundResults[roundIdx]); }
    if (responseMs != null) { responseMsTotal += responseMs; responseCount++; }
    save();
    roundIdx++;
    if (opts.manualAdvance) { awaitingNext = true; return; } // the verdict's Next button advances
    scope.later(nextRound, ok ? 900 : 1600);
  }

  // The verdict panel's Next / See results button. Exactly one advance per round.
  function advanceNow() {
    if (!scope.active || finished || roundOpen || !awaitingNext) return;
    awaitingNext = false;
    engine.stopAll?.(); // silence any comparison playback
    nextRound();
  }

  // ================= NOTE IDENTIFICATION =================
  // Guided practice (default) allows 3 tries per round and narrows the
  // pitch-class choices 12 -> 4 -> 2. The answer is always among them and
  // pitch classes already answered wrongly are never offered again.
  // "Test myself" is a real assessment: one try, all choices, no hints.
  // The mode is chosen before the first answer and then stays fixed for the
  // whole challenge, so a test run is never partly assisted.
  // Every answer gets an immediate visible response. A finished round shows a
  // verdict (target, pick, relationship), lets the player listen to both, and
  // waits for an explicit Next round / See results tap — no timed auto-advance.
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
    let attempt = 0;
    let assisted = false;
    let chosenPc = null;
    let chosenOct = null;
    let answered = false;
    let checking = false;
    let noteQueued = false;
    let output = null;
    const ruledOutPcs = new Set();    // pitch classes answered wrongly (guided)
    const ruledOutOcts = new Set();   // octaves answered wrongly (guided)
    const hiddenPcs = new Set();      // pitch classes removed by a hint
    const maxAttempts = () => maxAttemptsFor(noteIdMode);

    const modeHint = () => (noteIdMode === 'guided'
      ? '🧭 Guided practice: up to 3 tries; each miss narrows the choices (12 → 4 → 2). Hinted wins are recorded separately.'
      : '🎯 Test myself: one try, all 12 choices, no hints.');
    // Short on purpose: the answer controls must stay on screen on a phone.
    instr.innerHTML = `<small class="ch-round">Round ${roundIdx + 1}/${rounds} · Level ${level}</small><b class="ch-do">Which note is it?</b><small>Pick a note name and an octave, then Check answer.</small>`;
    say(instr, 'Which note is it? Pick a note name and an octave, then tap Check answer.');

    const modeRow = el('div', 'mode-row');
    const guidedBtn = el('button', 'ch-btn', '🧭 Guided practice');
    const unaidedBtn = el('button', 'ch-btn', '🎯 Test myself');
    const modeNote = el('div', 'mode-note');
    const renderModeRow = () => {
      guidedBtn.classList.toggle('primary', noteIdMode === 'guided');
      unaidedBtn.classList.toggle('primary', noteIdMode === 'unaided');
      guidedBtn.disabled = noteIdModeLocked;
      unaidedBtn.disabled = noteIdModeLocked;
      guidedBtn.setAttribute?.('aria-pressed', String(noteIdMode === 'guided'));
      unaidedBtn.setAttribute?.('aria-pressed', String(noteIdMode === 'unaided'));
      modeNote.textContent = noteIdModeLocked ? `${modeHint()} (set for this challenge)` : modeHint();
    };
    const setMode = (m) => {
      if (noteIdModeLocked || attempt > 0 || answered || !lifetime.active) return;
      noteIdMode = normalizeMode(m);
      state.settings.noteIdMode = noteIdMode;
      save();
      renderModeRow();
    };
    guidedBtn.onclick = () => setMode('guided');
    unaidedBtn.onclick = () => setMode('unaided');
    modeRow.append(guidedBtn, unaidedBtn);
    renderModeRow();

    const playBtn = el('button', 'play-btn', '▶ Play the note');
    const nameLabel = el('div', 'answer-label', 'Note name');
    const grid = el('div', 'note-grid');
    const octLabel = el('div', 'answer-label', 'Octave');
    const octRow = el('div', 'octave-row');
    // The answer bar stays visible (sticky) under the choices: what is selected,
    // and the one button that checks it.
    const bar = el('div', 'answer-bar');
    const status = el('div', 'answer-status');
    status.setAttribute?.('role', 'status');
    status.setAttribute?.('aria-live', 'polite');
    const checkBtn = el('button', 'ch-btn primary check-btn', '✔ Check answer');
    bar.append(status, checkBtn);
    const pcButtons = [];
    const octButtons = [];

    const pcLive = (i) => !hiddenPcs.has(i) && !ruledOutPcs.has(i);
    const nameOf = (i) => BOTH_NAMES[i];
    const renderStatus = (extra = '') => {
      let text;
      if (answered) return;
      if (chosenPc != null && chosenOct != null) text = `Your answer: ${nameOf(chosenPc)}${chosenOct}. Tap Check answer.`;
      else if (chosenPc != null) text = `Selected ${nameOf(chosenPc)}. Choose an octave.`;
      else if (chosenOct != null) text = `Selected octave ${chosenOct}. Choose a note name.`;
      else text = noteQueued ? 'Your answer: — choose a note name and an octave.' : 'Tap ▶ Play the note first.';
      status.textContent = extra ? `${extra} ${text}` : text;
      pcButtons.forEach((b, i) => { b.classList.toggle('picked', i === chosenPc); b.setAttribute?.('aria-pressed', String(i === chosenPc)); });
      octButtons.forEach((b, i) => { b.classList.toggle('picked', lo + i === chosenOct); b.setAttribute?.('aria-pressed', String(lo + i === chosenOct)); });
    };
    const enableAnswers = (enabled) => {
      noteQueued = enabled;
      pcButtons.forEach((b, i) => { b.disabled = !enabled || !pcLive(i); });
      octButtons.forEach((b, i) => { b.disabled = !enabled || ruledOutOcts.has(lo + i); });
      checkBtn.disabled = !enabled;
      renderStatus();
    };
    const replayLabel = () => {
      if (!replaysAllowed) return '♪ Played once (no replays at this level)';
      const left = Math.max(0, 3 - playCount);
      return left > 0 ? `🔁 Hear it again (${left} replay${left === 1 ? '' : 's'} left)` : '🔁 No replays left — answer from memory';
    };
    const retryPlayback = () => {
      if (!lifetime.active) return;
      if (noteQueued) playCount = Math.max(0, playCount - 1);
      engine.stopAll?.();
      enableAnswers(false);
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
        if (!playedAt) playedAt = performance.now();
        enableAnswers(true);
        if (attempt === 0) fb.textContent = '';
        playBtn.disabled = !replaysAllowed || playCount >= 3;
        playBtn.textContent = replayLabel();
      }, retryPlayback, automatic);
    };
    const canAnswer = () => {
      if (!noteQueued) return false;
      if (!outputAdvanced(output)) { playedAt = null; retryPlayback(); return false; }
      return true;
    };
    playBtn.onclick = () => play();

    BOTH_NAMES.forEach((name, pcIdx) => {
      const b = el('button', 'note-btn', name);
      b.onclick = () => {
        if (!lifetime.active || answered || !pcLive(pcIdx) || !canAnswer()) return;
        chosenPc = pcIdx; // selection only: never submits
        renderStatus();
      };
      pcButtons.push(b);
      grid.appendChild(b);
    });
    for (let o = lo; o <= hi; o++) {
      const b = el('button', 'octave-btn', `Octave ${o}`);
      b.onclick = () => {
        if (!lifetime.active || answered || ruledOutOcts.has(o) || !canAnswer()) return;
        chosenOct = o; // selection only: never submits
        renderStatus();
      };
      octButtons.push(b);
      octRow.appendChild(b);
    }

    // Listening comparison after the round. Uses the challenge scope (the
    // round scope is already closed) and is silenced by Next/close.
    function listenButton(label, notes, holder) {
      const b = el('button', 'ch-btn', label);
      b.onclick = () => {
        if (!scope.active || !awaitingNext) return;
        withPlaybackReady(scope, b, () => {
          if (!scope.active || !awaitingNext) return;
          engine.stopAll?.();
          notes.forEach((m, i) => engine.playNote(m, { instrument, when: i * 1.3, dur: 1.1, gain: 0.55 }));
          b.textContent = label;
          b.disabled = false;
        }, () => { b.textContent = label; b.disabled = false; toast('Audio is not available right now.'); });
      };
      holder.appendChild(b);
      return b;
    }

    function showVerdict(res, pickedPc, pickedOct, resp) {
      const isLast = roundIdx + 1 >= rounds;
      const v = verdictInfo(res, { pc: pickedPc, octave: pickedOct }, {
        attempt, maxAttempts: maxAttempts(), guided: noteIdMode === 'guided', assisted,
      });
      const panel = el('div', `verdict ${v.cls}`);
      panel.setAttribute?.('role', 'status');
      panel.setAttribute?.('aria-live', 'polite');
      panel.innerHTML = `<div class="verdict-icon">${v.icon}</div>
        <div class="verdict-word">${res.correct ? 'Correct' : 'Incorrect'}</div>
        <div class="verdict-title">${v.title}</div>
        <div class="verdict-detail">${v.detail} <span class="verdict-time">(${(resp / 1000).toFixed(1)}s)</span></div>
        ${v.relation && !res.correct ? `<div class="verdict-detail">${v.relation}</div>` : ''}
        ${res.correct && assisted ? '<div class="verdict-badge">🧭 with hints — recorded separately</div>' : ''}`;
      ctx.speak?.(`${res.correct ? 'Correct' : 'Incorrect'}. ${v.title} ${v.detail} ${res.correct ? '' : v.relation}`);
      const listen = el('div', 'verdict-listen');
      const pickedMidi = midiFor(pickedPc, pickedOct);
      listenButton(`🔊 Hear ${res.targetName}`, [midi], listen);
      if (!res.correct) {
        listenButton(`🔊 Hear your answer (${BOTH_NAMES[pickedPc]}${pickedOct})`, [pickedMidi], listen);
        listenButton('🔊 Yours, then the answer', [pickedMidi, midi], listen);
      }
      panel.appendChild(listen);
      const next = el('button', 'ch-btn primary verdict-next', isLast ? 'See results 🎉' : 'Next round ▶');
      next.onclick = () => advanceNow();
      panel.appendChild(next);
      // The verdict replaces the answer bar, right where the player was looking.
      bar.replaceWith?.(panel);
      if (!panel.parentNode) body.appendChild(panel);
      status.textContent = `${res.correct ? '✅ Correct' : '❌ Incorrect'}: you answered ${BOTH_NAMES[pickedPc]}${pickedOct}; the note was ${res.targetNameBoth}.`;
      fb.textContent = '';
      fb.className = 'ch-feedback';
      // Mark the answer on the grid; leave the wrong pick marked.
      pcButtons.forEach((x, i) => {
        x.disabled = true;
        x.classList.remove('dimmed');
        if (i === res.actualPc) x.classList.add('correct');
      });
      octButtons.forEach((x, i) => {
        x.disabled = true;
        if (lo + i === res.actualOctave) x.classList.add('correct');
      });
      playBtn.disabled = true;
      playBtn.textContent = '♪ Round finished';
      focusFresh(next);
      panel.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    }

    function check() {
      if (!lifetime.active || answered || checking) return;
      if (!noteQueued) { status.textContent = 'Tap ▶ Play the note first — nothing was checked.'; playBtn.focus?.(); return; }
      if (!canAnswer()) return;
      if (chosenPc == null) {
        status.textContent = 'Choose a note name first — nothing was checked yet.';
        pcButtons.find((b) => !b.disabled)?.focus?.();
        return;
      }
      if (chosenOct == null) {
        status.textContent = `Selected ${nameOf(chosenPc)}. Choose an octave — nothing was checked yet.`;
        octButtons.find((b) => !b.disabled)?.focus?.();
        return;
      }
      checking = true; // one submit per tap, even on a double tap
      attempt++;
      noteIdModeLocked = true;
      renderModeRow();
      const resp = performance.now() - playedAt;
      const pickedPc = chosenPc;
      const pickedOct = chosenOct;
      const res = evaluateAnswer(midi, pickedPc, pickedOct);
      pcButtons.forEach((x) => x.classList.remove('correct', 'wrong'));
      octButtons.forEach((x) => x.classList.remove('correct'));
      pcButtons[pickedPc]?.classList.add(res.pcOk ? 'correct' : 'wrong');
      octButtons[pickedOct - lo]?.classList.add(res.octOk ? 'correct' : 'wrong');

      if (res.correct || attempt >= maxAttempts()) {
        answered = true;
        checkBtn.disabled = true;
        if (res.correct && attempt > 1) assisted = true;
        showVerdict(res, pickedPc, pickedOct, resp);
        finishRound(res.correct, resp, { assisted: res.correct && assisted, manualAdvance: true });
        return;
      }
      // Guided miss: rule out what was wrong and narrow the pitch classes.
      assisted = true;
      if (!res.pcOk) ruledOutPcs.add(pickedPc);
      if (!res.octOk) ruledOutOcts.add(pickedOct);
      const notLive = BOTH_NAMES.map((_, i) => i).filter((i) => !pcLive(i));
      const keep = new Set(narrowChoices(res.actualPc, hintSizeAfterMisses(attempt), Math.random, notLive));
      pcButtons.forEach((x, i) => {
        if (!keep.has(i)) hiddenPcs.add(i);
        x.classList.toggle('dimmed', !pcLive(i));
      });
      octButtons.forEach((x, i) => { x.classList.toggle('wrong', ruledOutOcts.has(lo + i)); });
      // Keep the parts that were right; clear the parts that were wrong.
      if (!res.pcOk) chosenPc = null;
      if (!res.octOk) chosenOct = null;
      enableAnswers(true);
      const v = verdictInfo(res, { pc: pickedPc, octave: pickedOct }, {
        attempt, maxAttempts: maxAttempts(), guided: true, assisted: true,
      });
      fb.textContent = `❌ Incorrect: ${BOTH_NAMES[pickedPc]}${pickedOct}. ${v.title} ${v.detail}`;
      fb.className = 'ch-feedback hint';
      renderStatus(`❌ ${BOTH_NAMES[pickedPc]}${pickedOct} was incorrect.`);
      ctx.speak?.(fb.textContent);
      checking = false;
    }
    checkBtn.onclick = () => check();

    body.append(modeRow, modeNote, playBtn, nameLabel, grid, octLabel, octRow, bar);
    body.appendChild(fb); // feedback under the answer bar
    renderStatus();
    play(true); // Auto-play only when output is already running; otherwise require a tap.
  }

  // ================= RHYTHM =================
  function runRhythm(instr, fb) {
    const lifetime = roundScope;
    const lvl = Math.max(1, level);
    const steadyMode = lvl >= 3 && roundIdx % 2 === 1; // alternate "keep the beat" rounds at higher levels
    const bpm = bpmForLevel(lvl);
    // The original tap-back patterns are kept exactly (same pools, tempo and
    // scoring). Each click's written value is its inter-onset interval, so the
    // notation shows precisely what is heard and scored.
    const pattern = steadyMode ? [] : patternForLevel(lvl, { pick: (arr) => arr[Math.floor(Math.random() * arr.length)] });
    const tokens = steadyMode
      ? Array.from({ length: 8 }, () => ({ beats: 1, note: true }))
      : pattern.map((beats) => ({ beats, note: true }));
    const noteEvents = [];
    tokens.forEach((t, i) => { if (t.note) noteEvents.push(i); });
    const beat = 60 / bpm;

    instr.innerHTML = steadyMode
      ? `<small class="ch-round">Round ${roundIdx + 1}/${rounds} · ${bpm} BPM</small><b class="ch-do">Tap in time with each tick.</b><small>8 taps on the pad.</small>`
      : `<small class="ch-round">Round ${roundIdx + 1}/${rounds} · ${bpm} BPM</small><b class="ch-do">Listen, then tap it back.</b><small>Four clicks count you in. The staff shows the same rhythm.</small>`;
    say(instr, steadyMode ? 'Tap in time with each tick.' : 'Listen, then tap it back.');

    const playBtn = el('button', 'play-btn', '▶ Play the rhythm');
    const pad = el('div', 'tap-pad hidden', steadyMode ? '🥁 Tap in time!' : '🥁 Tap it back!');
    pad.tabIndex = 0;
    pad.setAttribute?.('role', 'button');
    const dotsRow = el('div', 'beat-dots');
    const expectedTaps = noteEvents.length;
    for (let i = 0; i < expectedTaps; i++) dotsRow.appendChild(el('span', 'beat-dot'));
    // Synchronized standard notation (single-line rhythm staff) for the pattern.
    const notation = el('div', 'notation');
    const notationModel = buildNotation(tokens);
    notation.innerHTML = renderNotationSvg(notationModel)
      + `<div class="notation-caption">${NOTATION_CAPTION} · ${notationModel.timeSignature} · ${bpm} BPM</div>`;
    notation.litCount = 0;
    const lightNote = (eventIndex, cls = 'lit') => {
      const g = notation.querySelector(`#nev-${eventIndex}`);
      if (g) g.classList.add(cls);
      if (cls === 'lit') notation.litCount = (notation.litCount || 0) + 1;
    };
    const clearNotation = () => {
      notation.querySelectorAll('.nev').forEach((g) => g.classList.remove('lit', 'tapped'));
      notation.litCount = 0;
    };
    // Light a note when its click is actually heard: schedule from the audio
    // clock (plus reported output latency), not from when we queued it.
    const outputLatencyMs = () => 1000 * (Number(engine.ctx?.outputLatency) || Number(engine.ctx?.baseLatency) || 0);
    const lightAtAudioTime = (attempt, eventIndex, audioAt) => {
      const delay = Math.max(0, engine.perfTimeFor(audioAt) + outputLatencyMs() - performance.now());
      attempt.later(() => lightNote(eventIndex), delay);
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
      clearNotation();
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
        noteOnsets = [];
        clearNotation();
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
            lightAtAudioTime(attempt, i, at);
          }
          // Open half a beat before the first tick: a first tap a few hundredths of a second early is a tap, not a miss.
          attempt.later(() => {
            if (!outputAdvanced(output, start - beat / 2)) { retryPlayback(); return; }
            listening = true;
            pad.textContent = '🥁 Tap in time! (8 taps)';
            pad.focus?.({ preventScroll: true });
          }, (start - beat / 2) * 1000);
          attempt.later(evaluate, (start + 8 * beat + 2.5) * 1000);
        } else {
          for (let i = 0; i < tokens.length; i++) {
            const at = engine.playTick({ when: acc, high: i === 0, gain: 0.5 });
            refTimes.push(engine.perfTimeFor(at));
            noteOnsets.push({ eventIndex: i, at: acc });
            lightAtAudioTime(attempt, i, at); // highlight when the click is heard
            acc += tokens[i].beats * beat;
          }
          const totalMs = (acc - start) * 1000;
          attempt.later(() => { pad.textContent = '👂 Listen to the rhythm…'; }, start * 1000);
          attempt.later(() => {
            if (!outputAdvanced(output, acc)) { retryPlayback(); return; }
            listening = true;
            pad.textContent = `🥁 Your turn! (${expectedTaps} taps)`;
            pad.focus?.({ preventScroll: true });
            attempt.later(evaluate, totalMs * 1.6 + 3000);
          }, (acc + 0.35) * 1000); // Includes count-in AND the complete reference pattern.
        }
      }, retryPlayback);
    };

    const onTap = (e) => {
      e.preventDefault();
      if (!lifetime.active || !listening) return;
      if (steadyMode && !outputAdvanced(output, (performance.now() - output.wallTime) / 1000 - 0.1)) {
        retryPlayback();
        return;
      }
      const t = Math.max(tapTimes.at(-1) ?? -Infinity, tapTime(e) - (state.settings.inputLatencyMs || 0));
      tapTimes.push(t);
      pad.classList.add('hit');
      playback.later(() => pad.classList.remove('hit'), 90);
      // Light the corresponding beat dot and the notated note the tap answers.
      const idx = tapTimes.length - 1;
      if (dotsRow.children[idx]) dotsRow.children[idx].classList.add('lit');
      if (noteOnsets[idx]) lightNote(noteOnsets[idx].eventIndex, 'tapped');
      if (tapTimes.length >= expectedTaps) evaluate();
    };
    pad.addEventListener('pointerdown', onTap);
    pad.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) onTap(e); });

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
    // Starter notes (any octave counts) until the player chooses to set a personal range; never a refusal.
    const range = comfortRange(state.settings);
    const { low: lo, high: hi } = range;
    const target = lo + Math.floor(Math.random() * (hi - lo + 1));
    const levelHold = SING_HOLD_MS[level - 1] ?? 1000;

    instr.innerHTML = fromMemory
      ? `<small class="ch-round">Round ${roundIdx + 1}/${rounds} · Level ${level}</small>
         <b class="ch-do">Sing <span style="font-size:30px;color:#ffd166">${midiToName(target, 'both')}</span> from memory.</b>
         <small>No note is played first. Hold it steady.${range.personal ? '' : ` ${ANY_OCTAVE_NOTE}`}</small>`
      : `<small class="ch-round">Round ${roundIdx + 1}/${rounds} · Level ${level}</small>
         <b class="ch-do">Listen, then sing it back.</b><small>Hold the note steady.${range.personal ? '' : ` ${ANY_OCTAVE_NOTE}`}</small>`;
    const prompt = fromMemory ? `Sing ${midiToName(target, 'both')} from memory. Hold it steady.` : 'Listen, then sing it back. Hold the note steady.';
    say(instr, range.personal ? prompt : prompt + ' ' + ANY_OCTAVE_NOTE);
    const rangeChanged = () => !sameComfort(range, comfortRange(state.settings));
    const refreshRange = () => {
      if (!lifetime.active || !rangeChanged()) return false;
      nextRound();
      return true;
    };

    const hearBtn = el('button', 'play-btn', '▶ Hear the note');
    const singBtn = el('button', 'ch-btn primary hidden', '🎙️ Sing it now');
    const helpBtn = el('button', 'ch-btn hidden', '🎹 Microphone settings / piano');
    helpBtn.onclick = () => { if (lifetime.active) ctx.openMicDialog?.(refreshRange); };
    const meterWrap = el('div', 'meter-wrap hidden');
    const label = el('div', 'meter-label', '—');
    const meter = el('div', 'meter');
    const targetZone = el('div', 'meter-target');
    targetZone.style.width = SING_TOL_CENTS + '%';
    targetZone.style.left = (50 - SING_TOL_CENTS / 2) + '%';
    const needle = el('div', 'meter-needle');
    meter.append(targetZone, needle);
    const holdBar = el('div', 'hold-bar');
    const holdFill = el('div', 'hold-fill');
    holdBar.appendChild(holdFill);
    holdBar.setAttribute?.('role', 'progressbar');
    holdBar.setAttribute?.('aria-label', 'Hold it steady.');
    const updateHold = (ms) => {
      const percent = Math.min(100, ms / levelHold * 100);
      holdFill.style.width = percent + '%';
      holdBar.setAttribute?.('aria-valuenow', String(Math.round(percent)));
    };
    updateHold(0);
    const centsNote = el('div', 'meter-note', '¢ = cents. 100 cents is one piano key; within 50 cents of the target counts as in tune. Sharp = a little high, flat = a little low.');
    meterWrap.append(label, meter, holdBar, centsNote);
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
      if (!lifetime.active || singBtn.disabled || !referenceReady || refreshRange()) return;
      updateHold(0);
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

      const validCapture = () => {
        if (!attempt.active || !lifetime.active || refreshRange()) return false;
        if (tracker.onPitch === onPitch && tracker.isActive?.() !== false && tracker.isHealthy?.() !== false) return true;
        attempt.cancel();
        retry('Microphone capture was interrupted. Reconnect when ready.');
        return false;
      };
      const onPitch = (p) => {
        if (!validCapture()) return;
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
          updateHold(holdMs);
          return;
        }
        voicedFrames++;
        voicedMs += dt;
        const exact = centsBetween(targetFreq, p.rawFreq);
        const cents = range.personal ? exact : centsAnyOctave(exact);
        const clamped = Math.max(-100, Math.min(100, cents));
        needle.style.left = `${50 + clamped / 2}%`;
        const inTune = Math.abs(cents) <= SING_TOL_CENTS;
        const verdict = inTune ? '✅ in tune!' : cents > 0 ? '🔺 a bit sharp' : '🔻 a bit flat';
        label.textContent = `${p.nameBoth} (${Math.round(cents)}¢) ${verdict}`;
        label.style.color = inTune ? '#6ee7a0' : cents > 0 ? '#ffd166' : '#7ec8ff';
        if (inTune) {
          holdMs += dt;
          if (holdMs >= levelHold) {
            updateHold(holdMs);
            fb.textContent = `✨ Beautiful ${midiToName(target)} — held steady! (${((now - startedAt) / 1000).toFixed(1)}s)`;
            fb.className = 'ch-feedback good';
            attempt.cancel();
            finishRound(true, now - startedAt);
            return;
          }
        } else {
          holdMs = Math.max(0, holdMs - dt * 1.5);
        }
        updateHold(holdMs);
      };
      tracker.onPitch = onPitch;
      attempt.onCleanup(() => {
        if (tracker.onPitch === onPitch) tracker.onPitch = () => {};
        ctx.stopMic?.();
      });
      const checkCapture = () => {
        if (validCapture()) attempt.later(checkCapture, 500);
      };
      attempt.later(checkCapture, 500);
      // A real deadline, independent of pitch callbacks (including total silence).
      attempt.later(() => {
        if (!validCapture()) return;
        attempt.cancel();
        if (voicedFrames < 3 || voicedMs < 150) {
          retry('No clear sung note was measured. Check the microphone and try again.');
          return;
        }
        fb.textContent = `Aim for ${midiToName(target, 'both')} — try again when you are ready.`;
        fb.className = 'ch-feedback bad';
        finishRound(false, performance.now() - startedAt, { manualAdvance: true });
        ctx.speak?.(fb.textContent);
        const next = el('button', 'ch-btn primary verdict-next', roundIdx >= rounds ? 'See results 🎉' : 'Next round ▶');
        next.onclick = advanceNow;
        body.appendChild(next);
        focusFresh(next);
      }, 12000);
    };
  }

  nextRound();
  return onClose;
}
