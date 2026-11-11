// Settings sheet: sound, singing setup, note-ID mode, how cents work, and
// backup export / import. DOM only; rules are in backup.js and storage.js.
import { makeBackup, backupFileName, parseBackup, restoreBackup, summarize } from './backup.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function renderSettings(body, ctx) {
  const { state } = ctx;
  body.innerHTML = `
    <section class="set-group">
      <h3>Sound and singing</h3>
      <div class="set-row"><button type="button" class="ch-btn" id="set-sound">${state.settings.muted ? '🔇 Sound is off — turn on' : '🔊 Sound is on — turn off'}</button></div>
      <div class="set-row"><button type="button" class="ch-btn" id="set-mic">🎙️ Microphone and comfortable singing range</button></div>
      <p class="set-note"><b>Cents</b> measure how close a sung or tuned note is. 100 cents is one piano key (a half step).
        The singing meter counts you in tune within 50 cents. Sharp means a little too high, flat a little too low.
        Your microphone is used only on this device; nothing is recorded or sent anywhere.</p>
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
