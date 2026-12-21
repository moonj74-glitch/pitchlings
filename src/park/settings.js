// Settings sheet: sound, singing setup, note-ID mode, how cents work, and
// backup export / import. DOM only; rules are in backup.js and storage.js.
import { makeBackup, backupFileName, parseBackup, restoreBackup, summarize } from './backup.js';
import { tapPad, heardAt } from './games/kit.js';
import { calibrateLatency } from './games/logic.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function renderSettings(body, ctx) {
  const { state } = ctx;
  body.innerHTML = `
    <section class="set-group">
      <h3>Sound and singing</h3>
      <div class="set-row"><button type="button" class="ch-btn" id="set-sound">${state.settings.muted ? '🔇 Sound is off — turn on' : '🔊 Sound is on — turn off'}</button></div>
      <div class="set-row"><button type="button" class="ch-btn" id="set-mic">🎙️ Microphone and singing notes</button></div>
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
      <div id="set-restore" class="set-restore" aria-live="polite"></div>
    </section>`;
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
      ctx.toast('Backup file created. Keep it somewhere safe.', 'good');
    } catch {
      ctx.toast('This browser could not save a file. Use Copy backup text instead.', 'bad');
    }
  };
  body.querySelector('#set-copy').onclick = async () => {
    const text = makeBackup(state);
    try { await navigator.clipboard.writeText(text); ctx.toast('Backup text copied.', 'good'); } catch {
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
    out.querySelector('#set-cancel').onclick = () => { out.innerHTML = ''; };
    out.querySelector('#set-confirm').onclick = () => {
      let store = null;
      try { store = globalThis.localStorage; } catch { store = null; }
      ctx.freezeSaves?.(true);
      if (!store || !restoreBackup(store, res.state)) {
        ctx.freezeSaves?.(false);
        out.innerHTML = '<p class="bad">❌ This browser would not save the backup. Your current progress is unchanged.</p>';
        return;
      }
      out.innerHTML = '<p class="good">✅ Restored. Reloading…</p>';
      setTimeout(() => location.reload(), 400);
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

function latencyText(ms) {
  if (!ms) return 'no allowance';
  return ms > 0 ? `allowing ${ms} ms for late sound` : `allowing ${-ms} ms for early taps`;
}

// Ten seconds of tapping along with a steady click (100 beats a minute):
// four clicks to count in, then sixteen to tap with. Nothing here is scored.
// Leaving Settings, closing it or switching apps stops it and changes nothing.
const BPM = 100, COUNT_IN = 4, BEATS = 16;
async function tapCalibration(body, ctx) {
  const { engine, state } = ctx;
  const box = body.querySelector('#set-lat-box');
  const start = body.querySelector('#set-lat');
  box.classList.remove('hidden');
  start.disabled = true;
  let ok = false;
  try { ok = await engine.start(); } catch { ok = false; }
  if (!ok || engine.ctx?.state !== 'running') {
    box.innerHTML = '<p class="bad">Sound could not start, so nothing was measured. Turn the sound on and try again.</p>';
    start.disabled = false;
    return;
  }
  engine.stopAll?.();
  const beat = 60 / BPM;
  const heard = [];
  const taps = [];
  let live = true;
  const timers = [];
  const stop = (why) => {
    if (!live) return;
    live = false;
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
    engine.stopAll?.();
    document.removeEventListener('visibilitychange', onHide);
    if (why) { box.innerHTML = `<p>${why} Nothing was changed.</p>`; start.disabled = false; }
  };
  const onHide = () => { if (document.hidden) stop('Stopped when the app went to the background.'); };
  document.addEventListener('visibilitychange', onHide);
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
    const overlay = body.closest('.overlay');
    if (!body.isConnected || overlay?.classList.contains('hidden')) stop();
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
    if (!body.isConnected) { stop(); return; }
    live = false;
    clearInterval(watch);
    document.removeEventListener('visibilitychange', onHide);
    const res = calibrateLatency(heard, taps, beat * 1000);
    start.disabled = false;
    if (!res.ok) {
      box.innerHTML = `<p class="bad">${res.reason === 'few' ? `Only ${res.matched} taps landed near a click — tap once with every click.` : 'The taps were too uneven to trust.'} Nothing was changed. Try again when you are ready.</p>`;
      return;
    }
    state.settings.inputLatencyMs = res.latencyMs;
    ctx.save();
    ctx.toast(`Tap timing saved: ${latencyText(res.latencyMs)}.`, 'good');
    renderSettings(body, ctx);
    const again = body.querySelector('#set-lat-box');
    again.classList.remove('hidden');
    again.innerHTML = `<p class="good">✅ Done. Your taps came about <b>${Math.abs(res.latencyMs)} ms ${res.latencyMs >= 0 ? 'after' : 'before'}</b> each click (steady to within ${res.spread} ms). Rhythm games now allow for that.</p>`;
  }, Math.max(0, end - performance.now())));
}
