// Settings sheet: sound, singing setup, note-ID mode, how cents work, and
// backup export / import. DOM only; rules are in backup.js and storage.js.
import { makeBackup, backupFileName, parseBackup, restoreBackup, summarize, readBeforeRestore, undoRestore, startOver, startOverConfirmed } from './backup.js';
import { backupDue, homeScreenTipNeeded, lastBackupText } from './saveSafety.js';
import { tapPad, heardAt } from './games/kit.js';
import { calibrateLatency } from './games/logic.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

const browserStore = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

const trials = new WeakMap();
export function cancelTiming(body) { trials.get(body)?.(); }

export function renderSettings(body, ctx) {
  const previous = body.ownerDocument?.activeElement;
  const refocus = previous && body.contains(previous) ? previous : null;
  cancelTiming(body);
  const { state } = ctx;
  const replaceSave = (output, action, done) => {
    if (ctx.replaceLocked) {
      Promise.resolve(ctx.replaceLocked(() => applyReplacement(output, action))).then(done);
      return;
    }
    done(applyReplacement(output, action));
  };
  const applyReplacement = (output, action) => {
    if (ctx.isFrozen?.()) return 'uncertain';
    const store = browserStore();
    if (!store || (!ctx.replaceLocked && ctx.persist?.(true) === false)) return false;
    ctx.freezeSaves?.(true);
    const result = action(store);
    if (result === false) ctx.freezeSaves?.(false);
    if (result === 'uncertain') {
      output.innerHTML = '<p class="bad">Saving is unavailable in this browser. Keep this tab open; progress may not survive reload.</p>';
    }
    return result;
  };
  const due = backupDue(state);
  const homeTip = homeScreenTipNeeded();
  const undo = readBeforeRestore(browserStore());
  // Microphone state for small phones, where the top bar has no 🎙️ button (GREV v3, Vibe C7).
  const mic = ctx.micStatus?.();
  const micState = mic === 'on' ? ' — on ✅' : mic === 'denied' ? ' — blocked ❌' : '';
  body.innerHTML = `
    <section class="set-group">
      <h3>Sound and singing</h3>
      <div class="set-row"><button type="button" class="ch-btn" id="set-sound">${state.settings.muted ? '🔇 Sound is off — turn on' : '🔊 Sound is on — turn off'}</button></div>
      <div class="set-row"><button type="button" class="ch-btn" id="set-mic">🎙️ Microphone and singing notes${micState}</button></div>
      <p class="set-note"><b>Cents</b> measure how close a sung or tuned note is. 100 cents is one piano key (a half step).
        The singing meter counts you in tune within 50 cents. Sharp means a little too high, flat a little too low.
        You never have to set a singing range: the starter notes count in any octave. Your microphone is used only on this device; nothing is recorded or sent anywhere.</p>
    </section>
    <section class="set-group">
      <h3>Tap timing</h3>
      <p class="set-note">Headphones (Bluetooth especially) play sound a little late, which can make rhythm games feel unfair.
        Tap along with a steady click for ten seconds and the games will allow for it.
        Now: <b id="set-lat-now">${latencyText(state.settings.inputLatencyMs)}</b>.${state.settings.inputLatencyMs ? ' Your saved allowance still works. If drum games feel a little early or late, you can check again; you never have to.' : ''}</p>
      <div class="set-row">
        <button type="button" class="ch-btn" id="set-lat">🎧 Check my tap timing</button>
        ${state.settings.inputLatencyMs ? '<button type="button" class="ch-btn" id="set-lat-reset">Reset to none</button>' : ''}
      </div>
      <div id="set-lat-box" class="lat-box hidden" aria-live="polite"></div>
    </section>
    <section class="set-group">
      <h3>Note Names</h3>
      <div class="set-row seg" role="group" aria-label="Note Names mode">
        <button type="button" class="ch-btn${state.settings.noteIdMode !== 'unaided' ? ' primary' : ''}" data-mode="guided" aria-pressed="${state.settings.noteIdMode !== 'unaided'}">🧭 Guided practice</button>
        <button type="button" class="ch-btn${state.settings.noteIdMode === 'unaided' ? ' primary' : ''}" data-mode="unaided" aria-pressed="${state.settings.noteIdMode === 'unaided'}">🎯 Test myself</button>
      </div>
    </section>
    <section class="set-group">
      <h3>Backup</h3>
      ${ctx.otherTabSaved?.() ? `<div class="set-safe due" id="set-other-tab">
        <p><b>⚠️ This tab has stopped saving.</b> Pitchlings saved from another tab or window, so this one stopped to keep from mixing up your progress. Reload to carry on with the latest progress.</p>
        <div class="set-row"><button type="button" class="ch-btn primary" id="set-reload">🔄 Reload</button></div>
      </div>` : ''}
      <div class="set-safe${due ? ' due' : ''}" id="set-safe">
        <p><b>💾 Keep your progress safe.</b> Last backup: <b>${esc(lastBackupText(state))}</b>.${due ? ' Time to make a new backup.' : ''}</p>
        ${homeTip ? '<p>📱 On iPhone or iPad, Safari can clear a website’s saved progress after about a week without a visit. <b>Add Pitchlings to your Home Screen</b> (tap Share, then Add to Home Screen) to keep it.</p>' : ''}
      </div>
      <p class="set-note">Your progress lives in this browser: ${esc(summarize(state))}.
        Save a backup file to keep it safe or to move it to another device or address.</p>
      <div class="set-row">
        <button type="button" class="ch-btn primary" id="set-export">💾 Save a backup file</button>
        <button type="button" class="ch-btn" id="set-copy">📋 Copy backup text</button>
      </div>
      <h3>Restore</h3>
      <div class="set-row">
        <label class="ch-btn file-btn">📂 Choose a backup file<input type="file" id="set-file" accept=".json,application/json,text/plain"></label>
      </div>
      <label class="set-note" for="set-paste">…or paste backup text:</label>
      <textarea id="set-paste" rows="3" spellcheck="false" placeholder='{"app":"pitchlings", …}'></textarea>
      <div class="set-row"><button type="button" class="ch-btn" id="set-import">Check pasted backup</button></div>
      ${undo.ok ? `<div class="set-row"><button type="button" class="ch-btn" id="set-undo">↩️ Undo last restore</button></div>
      <p class="set-note">Puts back the progress from before your last restore: ${esc(undo.summary)}.</p>` : ''}
      <div id="set-restore" class="set-restore" aria-live="polite"></div>
    </section>
    <section class="set-group set-start-over">
      <h3>Start over</h3>
      <p class="set-note">Begin a brand-new game on this device: friends, ⭐, 🎵, garden, songs and the singing range start again from zero.
        Sound, tap timing, read-aloud and Note Names mode stay as they are.
        Your progress now is kept as a copy, and <b>↩️ Undo last restore</b> brings it back until you next restore a backup or start over. Save a backup file first to be extra safe.</p>
      <label class="set-note" for="set-over-text">To start over, type <b>start over</b> in the box:</label>
      <div class="set-row">
        <input type="text" id="set-over-text" autocomplete="off" autocapitalize="none" spellcheck="false">
        <button type="button" class="ch-btn" id="set-over" disabled>Start over</button>
      </div>
      <div id="set-over-out" class="set-restore" aria-live="polite"></div>
    </section>`;
  if (refocus?.dataset.mode) body.querySelector(`[data-mode="${refocus.dataset.mode}"]`)?.focus();
  else if (refocus?.id) (body.querySelector('#' + refocus.id) ??
    (refocus.id === 'set-lat-reset' ? body.querySelector('#set-lat') : null))?.focus();
  const reload = body.querySelector('#set-reload');
  if (reload) reload.onclick = () => location.reload();
  const overText = body.querySelector('#set-over-text');
  const overBtn = body.querySelector('#set-over');
  const overOut = body.querySelector('#set-over-out');
  overBtn.disabled = true; // until the words are typed
  overText.oninput = () => { overBtn.disabled = !startOverConfirmed(overText.value); };
  overBtn.onclick = () => {
    if (!startOverConfirmed(overText.value)) return;
    replaceSave(overOut, (store) => startOver(store, state), result => {
      if (result === 'uncertain') return;
      if (!result) {
        overOut.innerHTML = '<p class="bad">❌ This browser would not save. Your current progress is unchanged.</p>';
        return;
      }
      overOut.innerHTML = '<p class="good">✅ A new game is ready. Reloading…</p>';
      setTimeout(() => location.reload(), 400);
    });
  };
  body.querySelector('#set-sound').onclick = () => ctx.toggleSound();
  body.querySelector('#set-lat').onclick = () => tapCalibration(body, ctx);
  const latReset = body.querySelector('#set-lat-reset');
  if (latReset) latReset.onclick = () => { state.settings.inputLatencyMs = 0; ctx.save(); renderSettings(body, ctx); ctx.toast('Tap timing reset.', 'good'); };
  body.querySelector('#set-mic').onclick = () => ctx.openMic();
  body.querySelectorAll('[data-mode]').forEach((b) => {
    b.onclick = () => { state.settings.noteIdMode = b.dataset.mode; ctx.save(); renderSettings(body, ctx); };
  });
  body.querySelector('#set-export').onclick = () => {
    ctx.persist?.();
    const text = makeBackup(state);
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      markBackedUp(body, ctx);
      ctx.toast('Your backup is ready — save it when asked.', 'good');
    } catch {
      ctx.toast('This browser could not save a file. Use Copy backup text instead.', 'bad');
    }
  };
  body.querySelector('#set-copy').onclick = async () => {
    const text = makeBackup(state);
    try { await navigator.clipboard.writeText(text); markBackedUp(body, ctx); ctx.toast('Backup text copied. Paste it somewhere safe.', 'good'); } catch {
      const ta = body.querySelector('#set-paste');
      ta.value = text;
      ta.select();
      ctx.toast('Copy was blocked. The backup text is in the box — select and copy it.', 'bad');
    }
  };
  const out = body.querySelector('#set-restore');
  const offer = (text) => {
    const res = parseBackup(text);
    if (!res.ok) {
      out.innerHTML = `<p class="bad">❌ ${esc(res.error)} Your current progress is unchanged.</p>`;
      return;
    }
    out.innerHTML = `<p>This backup${res.exportedAt ? ` from ${esc(new Date(res.exportedAt).toLocaleString())}` : ''} has: ${esc(res.summary)}.</p>
      <p>Restoring replaces the progress in this browser (a copy of the current progress is kept).</p>
      <div class="set-row"><button type="button" class="ch-btn primary" id="set-confirm">Restore this backup</button>
      <button type="button" class="ch-btn" id="set-cancel">Cancel</button></div>`;
    out.querySelector('#set-cancel').onclick = () => {
      out.innerHTML = '';
      body.querySelector('#set-import')?.focus();
    };
    out.querySelector('#set-confirm').onclick = () => {
      replaceSave(out, (store) => restoreBackup(store, res.state), result => {
        if (result === 'uncertain') return;
        if (!result) {
          out.innerHTML = '<p class="bad">❌ This browser would not save the backup. Your current progress is unchanged.</p>';
          return;
        }
        out.innerHTML = '<p class="good">✅ Restored. Reloading…</p>';
        setTimeout(() => location.reload(), 400);
      });
    };
  };
  const undoBtn = body.querySelector('#set-undo');
  if (undoBtn) undoBtn.onclick = () => {
    out.innerHTML = `<p>Undo the last restore? This browser goes back to: ${esc(undo.summary)} (the progress you have now is kept as a copy).</p>
      <div class="set-row"><button type="button" class="ch-btn primary" id="set-undo-yes">Undo the restore</button>
      <button type="button" class="ch-btn" id="set-cancel">Cancel</button></div>`;
    out.querySelector('#set-cancel').onclick = () => {
      out.innerHTML = '';
      undoBtn.focus();
    };
    out.querySelector('#set-undo-yes').onclick = () => {
      replaceSave(out, (store) => undoRestore(store), result => {
        if (result === 'uncertain') return;
        if (!result) {
          out.innerHTML = '<p class="bad">❌ This browser would not save it. Your current progress is unchanged.</p>';
          return;
        }
        out.innerHTML = '<p class="good">✅ Done. Reloading…</p>';
        setTimeout(() => location.reload(), 400);
      });
    };
  };
  body.querySelector('#set-import').onclick = () => offer(body.querySelector('#set-paste').value);
  body.querySelector('#set-file').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) { out.innerHTML = '<p class="bad">❌ That file is too large to be a Pitchlings backup. Your current progress is unchanged.</p>'; return; }
    try { offer(await file.text()); } catch { out.innerHTML = '<p class="bad">❌ The file could not be read. Your current progress is unchanged.</p>'; }
    e.target.value = '';
  };
}

// A backup was handed to the player (file offered or text copied): remember
// when, so the reminder in Settings and Places can wait a week.
function markBackedUp(body, ctx) {
  ctx.state.settings.lastBackupAt = Date.now();
  ctx.persist?.() ?? ctx.save?.();
  const safe = body.querySelector('#set-safe');
  if (safe) {
    safe.classList.remove('due');
    const first = safe.querySelector('p');
    if (first) first.innerHTML = '<b>💾 Keep your progress safe.</b> Last backup: <b>today</b>.';
  }
}

function latencyText(ms) {
  if (!ms) return 'no allowance';
  return ms > 0 ? `allowing ${ms} ms for late sound` : `allowing ${-ms} ms for early taps`;
}

// Ten seconds of tapping along with a steady click (100 beats a minute):
// four clicks to count in, then sixteen to tap with. Nothing here is scored.
// Leaving Settings, closing it or switching apps stops it and changes nothing.
const BPM = 100, COUNT_IN = 4, BEATS = 16;
async function tapCalibration(body, ctx) {
  cancelTiming(body);
  const { engine, state } = ctx;
  const box = body.querySelector('#set-lat-box');
  const start = body.querySelector('#set-lat');
  box.classList.remove('hidden');
  start.disabled = true;
  const current = () => trials.get(body) === stop && box.isConnected &&
    !body.closest('.overlay')?.classList.contains('hidden') && !document.hidden;
  let ok = false;
  const timers = [];
  let live = true;
  const stop = (why) => {
    if (!live) return;
    live = false;
    if (trials.get(body) === stop) trials.delete(body);
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
    engine.stopAll?.();
    document.removeEventListener('visibilitychange', onHide);
    start.disabled = false;
    if (box.contains(document.activeElement) && !document.hidden &&
        !body.closest('.overlay')?.classList.contains('hidden')) start.focus();
    if (why) box.innerHTML = `<p>${why} Nothing was changed.</p>`;
  };
  const onHide = () => { if (document.hidden) stop('Stopped when the app went to the background.'); };
  trials.set(body, stop);
  document.addEventListener('visibilitychange', onHide);
  try { ok = !engine.muted && await engine.start(); } catch { ok = false; }
  if (!current()) { stop(); return; }
  if (!ok || engine.muted || engine.ctx?.state !== 'running') {
    stop();
    box.innerHTML = '<p class="bad">Sound could not start, so nothing was measured. Turn the sound on and try again.</p>';
    start.disabled = false;
    return;
  }
  engine.stopAll?.();
  const beat = 60 / BPM;
  const heard = [];
  const taps = [];
  box.innerHTML = '<p class="lat-say">Listen to four clicks, then <b>tap the pad with every click</b>.</p>';
  const pad = tapPad('🥁 Tap with the click', { latencyMs: 0, onDown: (t) => { if (live) taps.push(t); } });
  pad.classList.add('lat-pad');
  const dots = document.createElement('div');
  dots.className = 'lat-dots';
  dots.innerHTML = Array.from({ length: BEATS }, () => '<i></i>').join('');
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'ch-btn'; cancel.textContent = 'Stop';
  cancel.onclick = () => stop('Stopped.');
  box.append(pad, dots, cancel);
  pad.focus({ preventScroll: true });
  // Closing Settings (or leaving it) stops the clicks at once.
  const watch = setInterval(() => {
    if (!current() || !pad.isConnected || engine.muted || engine.ctx?.state !== 'running') stop('Stopped.');
  }, 150);
  timers.push(watch);
  for (let i = 0; i < COUNT_IN + BEATS; i++) {
    const at = engine.playTick({ when: 0.4 + i * beat, high: i % 4 === 0, gain: 0.55 });
    if (i >= COUNT_IN) {
      const h = heardAt(engine, at);
      heard.push(h);
      const k = i - COUNT_IN;
      timers.push(setTimeout(() => { if (live) dots.children[k]?.classList.add('on'); }, Math.max(0, h - performance.now())));
    }
  }
  const end = heard[heard.length - 1] + beat * 1000;
  timers.push(setTimeout(() => {
    if (!live) return;
    if (!current() || !pad.isConnected || engine.muted || engine.ctx?.state !== 'running') { stop('Stopped.'); return; }
    stop();
    const res = calibrateLatency(heard, taps, beat * 1000);
    start.disabled = false;
    if (!res.ok) {
      box.innerHTML = `<p class="bad">${res.reason === 'few' ? `Only ${res.matched} taps landed near a click — tap once with every click.` : 'The taps were too uneven to trust.'} Nothing was changed. Try again when you are ready.</p>`;
      return;
    }
    state.settings.inputLatencyMs = res.latencyMs;
    const saved = (ctx.persist ?? ctx.save)();
    const finish = ok => {
      if (!box.isConnected || trials.has(body) || body.closest('.overlay')?.classList.contains('hidden')) return;
      if (ok === false) {
        box.textContent = 'Saving is unavailable in this browser. Keep this tab open; progress may not survive reload.';
        return;
      }
      ctx.toast(`Tap timing saved: ${latencyText(res.latencyMs)}.`, 'good');
      renderSettings(body, ctx);
      const again = body.querySelector('#set-lat-box');
      again.classList.remove('hidden');
      again.innerHTML = `<p class="good">✅ Done. Your taps came about <b>${Math.abs(res.latencyMs)} ms ${res.latencyMs >= 0 ? 'after' : 'before'}</b> each click (steady to within ${res.spread} ms). Rhythm games now allow for that.</p>`;
    };
    if (saved?.then) saved.then(finish); else finish(saved);
  }, Math.max(0, end - performance.now())));
}
