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
import { creatureById } from '../game/data/creatures.js';
import { chunkyCreature, propSvg } from '../art/chunky.js';
import { recordRun, recordPractice, modeStats, newRunId, isBefriended } from './progress.js';
import { zoneById } from './catalog.js';
import { GAMES } from './games/index.js';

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

export function openGame({ activity, modeId, ctx }) {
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

  // ---------------- mode screen ----------------
  function modeScreen(focusMode) {
    stopEverything();
    body.innerHTML = '';
    body.appendChild(el('p', 'game-teaches', esc(activity.teaches)));
    for (const mode of activity.modes) {
      const game = GAMES[mode.game];
      const def = mode.creature ? creatureById(mode.creature) : null;
      const st = modeStats(state, mode.id);
      const friend = def && isBefriended(state, def.id);
      const card = el('section', `mode-card${mode.id === focusMode ? ' focus' : ''}`);
      card.dataset.mode = mode.id;
      card.innerHTML = `
        <div class="mc-art">${def ? chunkyCreature(def, { mood: friend ? 'awake' : 'asleep' }) : `<svg viewBox="-30 -30 60 60" aria-hidden="true"><circle r="27" class="ck-badge"/>${propSvg('chord')}</svg>`}</div>
        <div class="mc-info">
          <h3>${esc(mode.title)}</h3>
          ${def ? `<p class="mc-friend">${friend ? `💚 ${esc(def.name)} is your friend` : `💤 Win the challenge to befriend <b>${esc(def.name)}</b>`}</p>` : ''}
          <p class="mc-how">${game?.how ? game.how(mode.variant) : ''}</p>
          <p class="mc-stats">${st.plays ? `Best ${Math.round(st.best * 100)}% · ${st.wins} win${st.wins === 1 ? '' : 's'}` : 'Not played yet'}${st.practiceRounds ? ` · ${st.practiceRounds} practice rounds` : ''}</p>
          <div class="mc-actions">
            <button type="button" class="ch-btn mc-practice">🧭 Practice</button>
            <button type="button" class="ch-btn primary mc-challenge">🏆 Challenge · ${game?.rounds ?? 4} rounds</button>
            ${def ? `<button type="button" class="ch-btn mc-hear" aria-label="Hear ${esc(def.name)}">🔊</button>` : ''}
          </div>
        </div>`;
      card.querySelector('.mc-practice').onclick = () => run(mode, true);
      card.querySelector('.mc-challenge').onclick = () => run(mode, false);
      const hear = card.querySelector('.mc-hear');
      if (hear) hear.onclick = () => { ctx.playCreatureDemo?.(def); card.classList.remove('demoing'); void card.offsetWidth; card.classList.add('demoing'); };
      body.appendChild(card);
    }
    const back = el('button', 'ch-btn back-to-zone', `‹ Back to ${esc(zone?.name ?? 'the park')}`);
    back.onclick = () => closeGame();
    body.appendChild(back);
    const target = body.querySelector(`[data-mode="${focusMode}"]`) ?? body.querySelector('.mode-card');
    const st = modeStats(state, target?.dataset.mode);
    const focusBtn = target?.querySelector(st.plays || st.practiceRounds ? '.mc-challenge' : '.mc-practice');
    focusBtn?.focus({ preventScroll: true });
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
      body.innerHTML = '';
      body.appendChild(header());
      const stage = el('div', `game-stage gs-${mode.game}`);
      const fb = el('div', 'ch-feedback');
      fb.setAttribute('aria-live', 'polite');
      body.append(stage, fb);
      let finished = false;
      const r = {
        engine, state, level, practice, variant: mode.variant, index, total, shared, scope,
        rng: ctx.rng ?? Math.random,
        settings: state.settings,
        feedback(text, cls = '') { fb.textContent = text; fb.className = `ch-feedback ${cls}`; },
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
          if (practice) recordPractice(state, mode.id);
          else results[index] = ok ? (assisted ? 'assist' : 'ok') : 'no';
          save();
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
            const stop = el('button', 'ch-btn', 'Done practising');
            stop.onclick = () => modeScreen(mode.id);
            v.appendChild(stop);
          }
          body.appendChild(v);
          // Update the round dots in place.
          const dotsEl = body.querySelector('.ch-rounds');
          if (dotsEl?.children[index]) { dotsEl.children[index].className = `dot ${results[index]}`; }
          next.focus({ preventScroll: true });
          v.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        },
      };
      try {
        game.round(stage, r);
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
      body.innerHTML = '';
      if (!award) { modeScreen(mode.id); return; }
      const def = award.creature ? creatureById(award.creature) : (mode.creature ? creatureById(mode.creature) : null);
      const line = assisted ? `${correct}/${total} correct — ${correct - assisted} on your own, ${assisted} with hints 🧭` : `${correct}/${total} correct`;
      const box = el('div', `results ${award.success ? 'win' : 'retry'}`);
      box.innerHTML = `
        ${award.creature ? `<div class="results-art">${chunkyCreature(def, { mood: 'awake', celebrate: true })}</div>
          <h3>${esc(def.name)} joined your friends! <span class="rarity rarity-${award.rarity}">${award.rarity}</span></h3>
          <p class="concept-tag">${esc(def.concept)}</p>`
        : award.success ? `<h3>🎉 Challenge won!</h3>${def ? `<p>${esc(def.name)} cheers you on.</p>` : ''}`
        : `<h3>Not this time — every musician retries 💪</h3><p>Try a few practice rounds, then go again.</p>`}
        <p class="results-line">${line}</p>
        <p class="results-award">+${award.shards} ⭐ &nbsp; +${award.notes} 🎵</p>`;
      body.appendChild(box);
      for (const a of award.achievements) ctx.toast?.(`🏆 Achievement: ${a}`, 'good');
      if (award.creature) ctx.toast?.(`${def.emoji} ${def.name} befriended!`, 'good');
      const actions = el('div', 'ch-actions');
      const again = el('button', 'ch-btn primary', award.success ? 'Play again' : 'Try again');
      again.onclick = () => run(mode, false);
      const prac = el('button', 'ch-btn', '🧭 Practice');
      prac.onclick = () => run(mode, true);
      const back = el('button', 'ch-btn', `‹ Back to ${esc(zone?.name ?? 'the park')}`);
      back.onclick = () => closeGame();
      actions.append(again, prac, back);
      body.appendChild(actions);
      if (def && award.creature) {
        const hear = el('button', 'ch-btn', `🔊 Hear ${esc(def.name)}`);
        hear.onclick = () => ctx.playCreatureDemo?.(def);
        actions.prepend(hear);
      }
      again.focus({ preventScroll: true });
    }

    nextRound();
  }

  const only = activity.modes.length === 1 ? activity.modes[0].id : null;
  modeScreen(modeId ?? only);
  return closeGame;
}
