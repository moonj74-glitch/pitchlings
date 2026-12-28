// Shared host for the park games. Owns the game overlay, the mode screen
// (Practice first, then an optional Challenge), round lifecycle, verdicts,
// results and once-only awards. Each game module supplies only its rounds.
//
// Lifetime rules (same as the original challenges):
// - Every round runs in its own scope; closing, backgrounding or moving on
//   cancels its timers and stops all sound, so nothing can score or award late.
// - A round is scored only after the player acts; failed playback is never
//   scored (games call r.audio() and offer a retry instead).
// - A challenge run is recorded once, when the player opens the results.
import { createChallengeScope } from '../game/challenges.js';
import { comfortRange, sameComfort, ANY_OCTAVE_NOTE } from '../core/comfort.js';

import { focusFresh } from '../core/heldKey.js';
import { creatureById } from '../game/data/creatures.js';
import { chunkyCreature, propSvg } from '../art/chunky.js';
import { recordRun, recordPractice, modeStats, newRunId, isBefriended, modeStars, starText, MAX_STARS, recordJam } from './progress.js';
import { zoneById } from './catalog.js';
import { GAMES } from './games/index.js';

function speakRound(ctx, stage) {
  const instruction = stage.querySelector('.game-instr')?.textContent ?? '';
  const starter = stage.querySelector('.game-note')?.textContent.includes(ANY_OCTAVE_NOTE);
  ctx.speak?.(starter ? instruction + ' ' + ANY_OCTAVE_NOTE : instruction);
}

function rangeDialog(ctx, scope, restart) {
  const before = comfortRange(ctx.state.settings);
  ctx.openMicDialog?.(() => {
    if (scope.active && !sameComfort(before, comfortRange(ctx.state.settings))) restart();
  });
}


const $ = (s) => document.querySelector(s);
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

let active = null;

export function closeGame() {
  if (!active) return;
  const a = active;
  active = null;
  a.cleanup();
}
export const activeGame = () => active?.activity.id ?? null;

export function openGame({ activity, modeId, ctx, start }) {
  closeGame();
  const overlay = $('#game-overlay');
  const body = $('#game-body');
  const title = $('#game-title');
  const zone = zoneById(activity.zone);
  const sessionScope = createChallengeScope();
  let roundScope = null;
  const { engine, state, save } = ctx;

  overlay.classList.remove('hidden');
  overlay.style.setProperty('--zc', zone?.color ?? '#1fa38a');
  title.textContent = `${activity.icon} ${activity.title}`;

  const stopEverything = () => {
    roundScope?.cancel();
    roundScope = null;
    engine.stopAll?.();
    ctx.stopMic?.();
  };
  const cleanup = () => {
    stopEverything();
    sessionScope.cancel();
    overlay.classList.add('hidden');
    $('#game-close').onclick = null;
    save();
    ctx.onClose?.(activity);
  };
  active = { activity, cleanup };
  $('#game-close').onclick = () => closeGame();
  const onVisibility = () => {
    if (!document.hidden || active?.activity !== activity) return;
    closeGame();
    ctx.toast?.('Game paused. Any unfinished round was not scored.');
  };
  document.addEventListener('visibilitychange', onVisibility);
  sessionScope.onCleanup(() => document.removeEventListener('visibilitychange', onVisibility));

  const levelFor = (mode) => 1 + Math.min(2, modeStats(state, mode.id).wins);
  // The creature as the player met it in the world (3D), or the flat drawing as a fallback.
  const art = (def, opts) => (ctx.creatureArt ? ctx.creatureArt(def, opts) : chunkyCreature(def, opts));
  const plainText = (html) => String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  // ---------------- mode screen ----------------
  // One card per mode: who you befriend, one line on what you do, and two
  // buttons. Practice leads until the mode has been tried once.
  function modeScreen(focusMode) {
    stopEverything();
    body.innerHTML = ''; body.scrollTop = 0;
    for (const mode of activity.modes) {
      const game = GAMES[mode.game];
      const def = mode.creature ? creatureById(mode.creature) : null;
      const st = modeStats(state, mode.id);
      const friend = def && isBefriended(state, def.id);
      const fresh = !st.plays && !st.practiceRounds;
      const card = el('section', `mode-card${mode.id === focusMode ? ' focus' : ''}`);
      card.dataset.mode = mode.id;
      card.innerHTML = `
        <div class="mc-art">${def ? art(def, { mood: friend ? 'awake' : 'asleep' }) : `<svg viewBox="-30 -30 60 60" aria-hidden="true"><circle r="27" class="ck-badge"/>${propSvg('chord')}</svg>`}</div>
        <div class="mc-info">
          <h3>${esc(mode.title)}</h3>
          ${def ? `<p class="mc-friend">${friend ? `💚 ${esc(def.name)} is your friend` : `💤 Win the 🏆 to befriend <b>${esc(def.name)}</b>`}</p>` : ''}
          <p class="mc-how">${game?.how ? game.how(mode.variant) : ''}</p>
          <p class="mc-stats"><span class="mc-stars" aria-label="${modeStars(state, mode)} of ${MAX_STARS} stars">${starText(modeStars(state, mode))}</span>${st.plays ? ` · best ${Math.round(st.best * 100)}%` : ''}${modeStars(state, mode) && modeStars(state, mode) < MAX_STARS ? ' · win again for the next star' : ''}</p>
          <div class="mc-actions">
            <button type="button" class="ch-btn mc-practice${fresh ? ' primary' : ''}">🧭 ${fresh ? 'Try it' : 'Practice'}</button>
            <button type="button" class="ch-btn mc-challenge${fresh ? '' : ' primary'}">🏆 Challenge</button>
          </div>
        </div>`;
      card.querySelector('.mc-practice').onclick = () => run(mode, true);
      card.querySelector('.mc-challenge').onclick = () => run(mode, false);
      body.appendChild(card);
    }
    const back = el('button', 'ch-btn back-to-zone', '‹ Back to walking');
    back.onclick = () => closeGame();
    body.appendChild(back);
    const target = body.querySelector(`[data-mode="${focusMode}"]`) ?? body.querySelector('.mode-card');
    target?.querySelector('.ch-btn.primary')?.focus({ preventScroll: true });
    if (focusMode && activity.modes.length > 1) target?.scrollIntoView?.({ block: 'nearest' });
  }

  // ---------------- a run (practice or challenge) ----------------
  function run(mode, practice) {
    const game = GAMES[mode.game];
    if (!game) return;
    stopEverything();
    const total = practice ? Infinity : game.rounds;
    const runId = newRunId();
    const level = levelFor(mode);
    const results = []; // 'ok' | 'assist' | 'no'
    let index = 0;
    const shared = {}; // games may keep state across rounds (e.g. no repeats)
    const st0 = modeStats(state, mode.id);
    const firstEver = practice && !st0.plays && !st0.practiceRounds; // never tried this mode before

    function header() {
      const h = el('div', 'run-head');
      const dots = practice ? '<span class="practice-tag">🧭 Practice · not scored</span>'
        : `<span class="ch-rounds">${Array.from({ length: total }, (_, i) => `<span class="dot ${results[i] ?? (i === index ? 'now' : '')}"></span>`).join('')}</span>`;
      h.innerHTML = `<b>${esc(mode.title)}</b>${dots}`;
      return h;
    }

    function nextRound() {
      if (!sessionScope.active) return;
      stopEverything();
      if (!practice && index >= total) { showResults(); return; }
      roundScope = createChallengeScope();
      const scope = roundScope;
      body.innerHTML = ''; body.scrollTop = 0;
      body.appendChild(header());
      const stage = el('div', `game-stage gs-${mode.game}`);
      const fb = el('div', 'ch-feedback');
      fb.setAttribute('aria-live', 'polite');
      body.append(stage, fb);
      let finished = false;
      const r = {
        engine, state, level, practice, variant: mode.variant, index, total, shared, scope,
        firstTime: firstEver && index === 0,
        say: (text) => ctx.speak?.(text),
        // Singing modes (directive M) request the mic through the same verified
        // path as the Sing It Back challenge; stopEverything() releases it.
        ensureMic: () => ctx.ensureMic?.(),
        releaseMic: (tracker) => ctx.releaseMic?.(tracker),
        openMicDialog: () => rangeDialog(ctx, scope, nextRound),
        rng: ctx.rng ?? Math.random,
        settings: state.settings,
        feedback(text, cls = '') { fb.textContent = text; fb.className = `ch-feedback ${cls}`; if (text) fb.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); },
        // Automated acceptance tests read the round's answer here (no-op for players).
        probe(data) { try { globalThis.__pitchlingsProbe?.({ mode: mode.id, round: index, practice, ...data }); } catch { /* test hook only */ } },
        // Resolves true only when sound is really running; never score otherwise.
        async audio(button) {
          if (engine.ctx ? engine.ctx.state === 'running' : typeof engine.start !== 'function') return scope.active;
          if (button) { button.disabled = true; }
          let ok = false;
          try { ok = await engine.start(); } catch { ok = false; }
          if (button) button.disabled = false;
          if (!scope.active) return false;
          if (!ok) r.feedback('Sound could not start. Tap the play button again. Nothing was scored.', '');
          return ok && scope.active;
        },
        done({ ok, assisted = false, title, detail = '', listen = [] }) {
          if (finished || !scope.active) return;
          finished = true;
          stopEverything();
          if (practice) { recordPractice(state, mode.id); ctx.onPracticeRound?.(mode.id, ok); }
          else results[index] = ok ? (assisted ? 'assist' : 'ok') : 'no';
          save();
          ctx.speak?.(`${ok ? 'Correct.' : 'Not quite.'} ${title ?? ''}. ${plainText(detail)}`);
          const v = el('div', `verdict ${ok ? (assisted ? 'assist' : 'good') : 'bad'}`);
          v.setAttribute('role', 'status');
          v.innerHTML = `<div class="verdict-icon">${ok ? (assisted ? '🧭' : '✅') : '❌'}</div>
            <div class="verdict-title">${esc(title ?? (ok ? 'Yes!' : 'Not quite'))}</div>
            ${detail ? `<div class="verdict-detail">${detail}</div>` : ''}
            ${ok && assisted && !practice ? '<div class="verdict-badge">🧭 with hints — recorded separately</div>' : ''}`;
          const lrow = el('div', 'verdict-listen');
          for (const item of listen) {
            const b = el('button', 'ch-btn', esc(item.label));
            b.onclick = () => { if (sessionScope.active) { engine.stopAll?.(); item.play(); } };
            lrow.appendChild(b);
          }
          if (listen.length) v.appendChild(lrow);
          const next = el('button', 'ch-btn primary verdict-next',
            practice ? 'Another one ▶' : index + 1 >= total ? 'See results 🎉' : 'Next round ▶');
          next.onclick = () => { if (!sessionScope.active) return; index++; nextRound(); };
          v.appendChild(next);
          if (practice) {
            // Practice first, then the challenge is one tap away.
            const more = el('div', 'ch-actions');
            const go = el('button', 'ch-btn', `🏆 Challenge · ${game.rounds} rounds`);
            go.onclick = () => run(mode, false);
            const stop = el('button', 'ch-btn', 'Done');
            stop.onclick = () => (activity.modes.length > 1 ? modeScreen(mode.id) : closeGame());
            more.append(go, stop);
            v.appendChild(more);
          }
          body.appendChild(v);
          // Update the round dots in place.
          const dotsEl = body.querySelector('.ch-rounds');
          if (dotsEl?.children[index]) { dotsEl.children[index].className = `dot ${results[index]}`; }
          focusFresh(next, { preventScroll: true });
          v.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        },
      };
      try {
        game.round(stage, r);
        speakRound(ctx, stage);
      } catch (err) {
        console.error(err);
        r.feedback('Something went wrong in this round. It was not scored.', 'bad');
      }
    }

    function showResults() {
      stopEverything();
      const correct = results.filter((x) => x === 'ok' || x === 'assist').length;
      const assisted = results.filter((x) => x === 'assist').length;
      const award = recordRun(state, { modeId: mode.id, creatureId: mode.creature ?? null, runId, rounds: total, correct, assisted }, ctx.rng ?? Math.random);
      save();
      ctx.onRewards?.();
      body.innerHTML = ''; body.scrollTop = 0;
      if (!award) { modeScreen(mode.id); return; }
      if (award.success) ctx.onRunWon?.(mode.id);
      const def = award.creature ? creatureById(award.creature) : (mode.creature ? creatureById(mode.creature) : null);
      const line = assisted ? `${correct}/${total} correct — ${correct - assisted} on your own, ${assisted} with hints 🧭` : `${correct}/${total} correct`;
      const box = el('div', `results ${award.success ? 'win' : 'retry'}`);
      box.innerHTML = `
        ${award.creature ? `<div class="results-art">${art(def, { mood: 'awake', celebrate: true })}</div>
          <h3>${esc(def.name)} joined your friends! <span class="rarity rarity-${award.rarity}">${award.rarity}</span></h3>
          <p class="concept-tag">${esc(def.concept)}</p>`
        : award.success ? `<h3>🎉 Challenge won!</h3>${def ? `<p>${esc(def.name)} cheers you on.</p>` : ''}`
        : `<h3>Not this time — every musician retries 💪</h3><p>Try a few practice rounds, then go again.</p>`}
        <p class="results-line">${line}</p>
        <p class="results-award">+${award.shards} ⭐ &nbsp; +${award.notes} 🎵</p>
        ${award.success ? `<p class="results-stars" aria-label="${modeStars(state, mode)} of ${MAX_STARS} stars for this game">${starText(modeStars(state, mode))}${modeStars(state, mode) < MAX_STARS ? ' · next time is a little harder' : ' · every star!'}</p>` : ''}`;
      body.appendChild(box);
      for (const a of award.achievements) ctx.toast?.(`🏆 Achievement: ${a}`, 'good');
      if (award.creature) ctx.toast?.(`${def.emoji} ${def.name} befriended!`, 'good');
      const actions = el('div', 'ch-actions');
      const again = el('button', 'ch-btn primary', award.success ? 'Play again' : 'Try again');
      again.onclick = () => run(mode, false);
      const prac = el('button', 'ch-btn', '🧭 Practice');
      prac.onclick = () => run(mode, true);
      const back = el('button', 'ch-btn', '‹ Back to walking');
      back.onclick = () => closeGame();
      actions.append(again, prac, back);
      ctx.speak?.(award.creature ? `${def.name} joined your friends! ${correct} of ${total} correct.` : award.success ? `Challenge won! ${correct} of ${total} correct.` : `Not this time. ${correct} of ${total} correct. Try a few practice rounds, then go again.`);
      body.appendChild(actions);
      if (def && award.creature) {
        const hear = el('button', 'ch-btn', `🔊 Hear ${esc(def.name)}`);
        hear.onclick = () => ctx.playCreatureDemo?.(def);
        actions.prepend(hear);
      }
      focusFresh(again, { preventScroll: true });
    }

    nextRound();
  }

  // Fastest route to playing: the guide (or a first visit to a one-mode game)
  // starts a practice round straight away; otherwise show the modes.
  const only = activity.modes.length === 1 ? activity.modes[0] : null;
  const asked = modeId ? activity.modes.find((m) => m.id === modeId) : null;
  const fresh = (m) => { const st = modeStats(state, m.id); return !st.plays && !st.practiceRounds; };
  if ((start === 'practice' || start === 'challenge') && (asked ?? only)) run(asked ?? only, start === 'practice');
  else if (only && fresh(only)) run(only, true);
  else modeScreen(modeId ?? only?.id);
  return closeGame;
}

// ---------------- the mixed jam ----------------
// Five rounds, one from each of several games you have already won (see
// progress.js). Same lifetime rules as a challenge: each round in its own scope,
// closing or backgrounding stops everything, failed playback is never scored,
// and the jam is recorded once, when its results open.
export function openJam({ rounds, ctx }) {
  closeGame();
  const overlay = $('#game-overlay');
  const body = $('#game-body');
  const title = $('#game-title');
  const sessionScope = createChallengeScope();
  let roundScope = null;
  const { engine, state, save } = ctx;
  const runId = newRunId();
  const results = [];
  const shared = {};
  let index = 0;
  overlay.classList.remove('hidden');
  overlay.style.setProperty('--zc', '#8b72e8');
  title.textContent = '🎶 Mixed jam';
  const stopEverything = () => { roundScope?.cancel(); roundScope = null; engine.stopAll?.(); ctx.stopMic?.(); };
  const cleanup = () => {
    stopEverything();
    sessionScope.cancel();
    overlay.classList.add('hidden');
    $('#game-close').onclick = null;
    save();
    ctx.onClose?.(null);
  };
  active = { activity: { id: 'jam' }, cleanup };
  $('#game-close').onclick = () => closeGame();
  const onVisibility = () => {
    if (!document.hidden || active?.activity.id !== 'jam') return;
    closeGame();
    ctx.toast?.('Jam paused. Any unfinished round was not scored.');
  };
  document.addEventListener('visibilitychange', onVisibility);
  sessionScope.onCleanup(() => document.removeEventListener('visibilitychange', onVisibility));
  const plainText = (html) => String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  function nextRound() {
    if (!sessionScope.active) return;
    stopEverything();
    if (index >= rounds.length) { showResults(); return; }
    const mode = rounds[index];
    const game = GAMES[mode.game];
    const level = 1 + Math.min(2, modeStats(state, mode.id).wins);
    roundScope = createChallengeScope();
    const scope = roundScope;
    body.innerHTML = ''; body.scrollTop = 0;
    const head = el('div', 'run-head');
    head.innerHTML = `<b>${esc(mode.activityIcon ?? '')} ${esc(mode.title)}</b><span class="ch-rounds">${rounds.map((_, i) => `<span class="dot ${results[i] ?? (i === index ? 'now' : '')}"></span>`).join('')}</span>`;
    const stage = el('div', `game-stage gs-${mode.game}`);
    const fb = el('div', 'ch-feedback');
    fb.setAttribute('aria-live', 'polite');
    body.append(head, stage, fb);
    let finished = false;
    const r = {
      engine, state, level, practice: false, variant: mode.variant, index, total: rounds.length, shared, scope,
      firstTime: false, say: (text) => ctx.speak?.(text),
      ensureMic: () => ctx.ensureMic?.(),
      releaseMic: (tracker) => ctx.releaseMic?.(tracker),
      openMicDialog: () => rangeDialog(ctx, scope, nextRound),
      rng: ctx.rng ?? Math.random,
      settings: state.settings,
      feedback(text, cls = '') { fb.textContent = text; fb.className = `ch-feedback ${cls}`; if (text) fb.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); },
      probe(data) { try { globalThis.__pitchlingsProbe?.({ mode: mode.id, round: index, practice: false, jam: true, ...data }); } catch { /* test hook only */ } },
      async audio(button) {
        if (engine.ctx ? engine.ctx.state === 'running' : typeof engine.start !== 'function') return scope.active;
        if (button) button.disabled = true;
        let ok = false;
        try { ok = await engine.start(); } catch { ok = false; }
        if (button) button.disabled = false;
        if (!scope.active) return false;
        if (!ok) r.feedback('Sound could not start. Tap the play button again. Nothing was scored.', '');
        return ok && scope.active;
      },
      done({ ok, assisted = false, title: vt, detail = '', listen = [] }) {
        if (finished || !scope.active) return;
        finished = true;
        stopEverything();
        results[index] = ok ? (assisted ? 'assist' : 'ok') : 'no';
        ctx.speak?.(`${ok ? 'Correct.' : 'Not quite.'} ${vt ?? ''}. ${plainText(detail)}`);
        const v = el('div', `verdict ${ok ? (assisted ? 'assist' : 'good') : 'bad'}`);
        v.setAttribute('role', 'status');
        v.innerHTML = `<div class="verdict-icon">${ok ? (assisted ? '🧭' : '✅') : '❌'}</div>
          <div class="verdict-title">${esc(vt ?? (ok ? 'Yes!' : 'Not quite'))}</div>
          ${detail ? `<div class="verdict-detail">${detail}</div>` : ''}`;
        const lrow = el('div', 'verdict-listen');
        for (const item of listen) {
          const b = el('button', 'ch-btn', esc(item.label));
          b.onclick = () => { if (sessionScope.active) { engine.stopAll?.(); item.play(); } };
          lrow.appendChild(b);
        }
        if (listen.length) v.appendChild(lrow);
        const next = el('button', 'ch-btn primary verdict-next', index + 1 >= rounds.length ? 'See results 🎉' : 'Next round ▶');
        next.onclick = () => { if (!sessionScope.active) return; index++; nextRound(); };
        v.appendChild(next);
        body.appendChild(v);
        const dot = body.querySelector('.ch-rounds')?.children[index];
        if (dot) dot.className = `dot ${results[index]}`;
        focusFresh(next, { preventScroll: true });
        v.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      },
    };
    try {
      game.round(stage, r);
      speakRound(ctx, stage);
    } catch (err) {
      console.error(err);
      r.feedback('Something went wrong in this round. It was not scored.', 'bad');
    }
  }

  function showResults() {
    stopEverything();
    const correct = results.filter((x) => x === 'ok' || x === 'assist').length;
    const assisted = results.filter((x) => x === 'assist').length;
    const award = recordJam(state, { runId, rounds: rounds.length, correct, assisted });
    save();
    ctx.onRewards?.();
    body.innerHTML = ''; body.scrollTop = 0;
    const box = el('div', `results ${correct >= Math.ceil(rounds.length * 0.6) ? 'win' : 'retry'}`);
    box.innerHTML = `<h3>${correct === rounds.length ? '🎶 A perfect jam!' : correct >= 3 ? '🎶 Nice jamming!' : '🎶 Good practice'}</h3>
      <p class="results-line">${correct}/${rounds.length} correct${assisted ? ` — ${correct - assisted} on your own, ${assisted} with hints 🧭` : ''}</p>
      ${award ? `<p class="results-award">+${award.shards} ⭐ &nbsp; +${award.notes} 🎵</p><p class="results-line">Best jam: ${award.best}/${rounds.length}</p>` : ''}`;
    body.appendChild(box);
    const actions = el('div', 'ch-actions');
    const again = el('button', 'ch-btn primary', '🎶 Another jam');
    again.onclick = () => ctx.onJamAgain?.();
    const back = el('button', 'ch-btn', '‹ Back to walking');
    back.onclick = () => closeGame();
    actions.append(again, back);
    body.appendChild(actions);
    ctx.speak?.(`${correct} of ${rounds.length} correct.`);
    focusFresh(again, { preventScroll: true });
  }
  nextRound();
  return closeGame;
}
