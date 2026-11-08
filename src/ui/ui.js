// DOM UI: HUD, collection book / encyclopedia, microphone dialog (permission,
// calibration, live readout, piano-playground fallback), toasts, banners.
import { CREATURES, FUTURE_CONCEPTS, creatureById, catchableCreatures } from '../game/data/creatures.js';
import { midiToName, midiToFreq, analyzeFreq } from '../core/notes.js';
import { MicPitchTracker } from '../audio/pitchDetect.js';

const $ = (s) => document.querySelector(s);
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

export class UI {
  constructor(ctx) {
    this.ctx = ctx; // { engine, state, save, toast, playCreatureDemo, onRewards }
    this.micTracker = null;
    this.micStatus = 'off'; // off | starting | on | denied | unsupported
    this.pianoNotesPlayed = 0;

    $('#btn-collection').onclick = () => this.showCollection();
    $('#col-close').onclick = () => $('#collection-overlay').classList.add('hidden');
    $('#btn-build').onclick = () => ctx.toggleBuild();
    $('#btn-cam-reset').onclick = () => ctx.resetCamera();
    $('#btn-sound').onclick = () => ctx.toggleSound();
    $('#btn-mic').onclick = () => this.showMicDialog();
    $('#mic-overlay').addEventListener('click', (e) => { if (e.target.id === 'mic-overlay') e.currentTarget.classList.add('hidden'); });
    $('#modal-close').onclick = () => $('#modal-overlay').classList.add('hidden');
    $('#modal-overlay').addEventListener('click', (e) => { if (e.target.id === 'modal-overlay') e.currentTarget.classList.add('hidden'); });
  }

  show() { $('#hud').classList.remove('hidden'); }
  hide() { $('#hud').classList.add('hidden'); }

  updateResources() {
    $('#res-shards').textContent = this.ctx.state.resources.shards;
    $('#res-notes').textContent = this.ctx.state.resources.notes;
  }

  updateSoundBtn() {
    $('#btn-sound').textContent = this.ctx.state.settings.muted ? '🔇' : '🔊';
  }

  updateMicBtn() {
    const b = $('#btn-mic');
    b.classList.remove('hidden');
    b.textContent = this.micStatus === 'on' ? '🎙️✅' : this.micStatus === 'denied' ? '🎙️❌' : '🎙️';
    b.title = `Microphone: ${this.micStatus}`;
  }

  toast(msg, cls = '') {
    const area = $('#toast-area');
    const t = el('div', `toast ${cls}`, msg);
    area.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 2600);
    setTimeout(() => t.remove(), 3100);
    while (area.children.length > 3) area.firstChild.remove();
  }

  banner(text, ms = 5000) {
    const b = $('#objective-banner');
    b.textContent = text;
    b.classList.remove('hidden');
    clearTimeout(this._bannerT);
    if (ms > 0) this._bannerT = setTimeout(() => b.classList.add('hidden'), ms);
  }

  setInteract(visible, label = '✨') {
    const b = $('#btn-interact');
    if (visible) { b.classList.remove('hidden'); b.textContent = label; }
    else b.classList.add('hidden');
  }

  // ---------------- Collection book / encyclopedia ----------------
  showCollection() {
    const overlay = $('#collection-overlay');
    const grid = $('#collection-grid');
    const detail = $('#creature-detail');
    overlay.classList.remove('hidden');
    detail.classList.add('hidden');
    grid.innerHTML = '';
    const caught = this.ctx.state.collection;
    const caughtBySpecies = {};
    for (const c of caught) (caughtBySpecies[c.speciesId] ??= []).push(c);
    $('#collection-count').textContent = `${new Set(caught.map((c) => c.speciesId)).size}/${CREATURES.length}`;

    for (const def of CREATURES) {
      const mine = caughtBySpecies[def.id] ?? [];
      const card = el('div', 'creature-card' + (mine.length ? '' : ' unknown'));
      const rarity = mine.length ? mine[mine.length - 1].rarity : null;
      card.innerHTML = mine.length
        ? `<div class="swatch" style="background:#${def.colors.body.toString(16).padStart(6, '0')}">${def.emoji}</div>
           <div class="cname">${def.name}</div>
           <div class="rarity rarity-${rarity}">${rarity}${mine.length > 1 ? ` ×${mine.length}` : ''}</div>`
        : `<div class="swatch">❓</div><div class="cname">???</div><div class="rarity">not found</div>`;
      if (mine.length) {
        card.onclick = () => this.showCreatureDetail(def, mine);
      } else if (!def.future) {
        card.onclick = () => this.showCreatureDetail(def, [], true);
      } else {
        card.onclick = () => this.showFutureDetail(def);
      }
      grid.appendChild(card);
    }
    // Future concepts section
    const futureTitle = el('div', '', `<h3 style="grid-column:1/-1;margin:10px 0 2px">🔮 Coming soon</h3>`);
    grid.appendChild(futureTitle);
    for (const f of FUTURE_CONCEPTS) {
      const card = el('div', 'creature-card unknown');
      card.innerHTML = `<div class="swatch">🌫️</div><div class="cname">${f.name}</div><div class="rarity">${f.concept}</div>`;
      grid.appendChild(card);
    }
    // Achievements footer
    const ach = this.ctx.state.achievements;
    const achDiv = el('div', '', `<h3 style="grid-column:1/-1;margin:10px 0 2px">🏆 Achievements ${ach.length ? `(${ach.length})` : ''}</h3>` +
      (ach.length ? ach.map((a) => `<span style="display:inline-block;margin:2px 6px 2px 0;background:rgba(255,209,102,.2);border:1px solid #ffd166;border-radius:999px;padding:3px 10px;font-size:12px">${a}</span>`).join('') : '<span style="opacity:.6;font-size:13px">Complete challenges to earn achievements!</span>'));
    grid.appendChild(achDiv);
  }

  showCreatureDetail(def, mine, hintOnly = false) {
    const d = $('#creature-detail');
    d.classList.remove('hidden');
    const rarityLine = mine.length
      ? mine.map((m) => `<span class="rarity rarity-${m.rarity}">${m.rarity}</span> caught ${new Date(m.caughtAt).toLocaleDateString()}`).join('<br/>')
      : (def.future ? 'Not yet discovered — a future region!' : 'Catch it at its glowing shrine in the world! ✨');
    d.innerHTML = `
      <h3>${def.emoji} ${def.name} <span style="font-size:13px;opacity:.7">— ${def.epithet}</span></h3>
      <span class="concept-tag">${def.concept}</span>
      <p>${def.description}</p>
      <p style="opacity:.75;font-size:13px">${def.habitat}</p>
      <p>${rarityLine}</p>
      <div class="kbd-row">
        <button class="ch-btn primary" id="cd-demo">🔊 Play sound example</button>
        ${!hintOnly && mine.length ? '' : ''}
      </div>`;
    d.querySelector('#cd-demo').onclick = () => this.ctx.playCreatureDemo(def);
    d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  showFutureDetail(def) {
    const d = $('#creature-detail');
    d.classList.remove('hidden');
    d.innerHTML = `<h3>${def.emoji} ${def.name}</h3><span class="concept-tag">${def.concept}</span>
      <p>${def.description}</p><p style="opacity:.75;font-size:13px">${def.habitat}</p>`;
  }

  // ---------------- Microphone dialog ----------------
  showMicDialog() {
    const overlay = $('#mic-overlay');
    const body = $('#mic-body');
    overlay.classList.remove('hidden');
    this.renderMicDialog(body);
  }

  renderMicDialog(body) {
    const { state } = this.ctx;
    const range = state.settings.vocalRange;
    body.innerHTML = `
      <p>🎙️ Singing challenges use your microphone to measure pitch in real time.</p>
      <p style="font-size:13px;opacity:.8">🔒 Privacy: your voice is analyzed locally on this device only.
      It is never recorded, stored, uploaded, or shared.</p>
      <p>Status: <b id="mic-status-text">${this.micStatus}</b></p>
      <p>Singing range: <b>${midiToName(range.low)} – ${midiToName(range.high)}</b>
        ${state.settings.micCalibrated ? '(calibrated ✅)' : '(default — calibrate for your voice!)'}</p>
      <div class="kbd-row">
        <button class="ch-btn primary" id="mic-enable">🎙️ Enable microphone</button>
        <button class="ch-btn" id="mic-calibrate">🎚️ Calibrate my singing range</button>
      </div>
      <div id="mic-live" style="margin-top:10px;font-size:20px;font-weight:bold;min-height:28px"></div>
      <hr style="border-color:rgba(255,255,255,.15)"/>
      <p style="font-size:14px">🎹 No microphone? Use the <b>Piano Playground</b> to practice notes (earns 🎵):</p>
      <div class="piano" id="piano"></div>`;
    body.querySelector('#mic-enable').onclick = () => this.enableMic(body);
    body.querySelector('#mic-calibrate').onclick = () => this.calibrate(body);
    this.renderPiano(body.querySelector('#piano'));
    if (this.micTracker) this.attachLiveReadout(body.querySelector('#mic-live'));
  }

  async enableMic(body) {
    const statusEl = body.querySelector('#mic-status-text');
    statusEl.textContent = 'requesting permission…';
    this.micStatus = 'starting';
    this.updateMicBtn();
    const tracker = new MicPitchTracker({
      onError: (err) => {
        this.micStatus = err?.name === 'NotAllowedError' ? 'denied' : 'unsupported';
        this.updateMicBtn();
        statusEl.textContent = this.micStatus === 'denied'
          ? 'permission denied — tap "Enable microphone" to try again, or use the Piano Playground below 👇'
          : `error: ${err?.message ?? err}`;
        this.ctx.toast('🎙️ Microphone unavailable — piano playground is ready!', 'bad');
      },
      onLevel: () => {},
    });
    const ok = await tracker.start();
    if (ok) {
      this.micTracker = tracker;
      this.micStatus = 'on';
      this.updateMicBtn();
      statusEl.textContent = 'on ✅ — sing any note!';
      this.ctx.onMicReady?.(tracker);
      this.attachLiveReadout(body.querySelector('#mic-live'));
      this.ctx.toast('🎙️ Microphone on!', 'good');
    }
  }

  attachLiveReadout(elm) {
    if (!elm || !this.micTracker) return;
    const prev = this.micTracker.onPitch;
    this.micTracker.onPitch = (p) => {
      prev?.(p);
      if (p) elm.innerHTML = `${p.nameBoth} &nbsp;<span style="font-size:14px;opacity:.8">${Math.round(p.cents)}¢ ${Math.abs(p.cents) < 25 ? '✅' : p.cents > 0 ? 'sharp' : 'flat'}</span>`;
      else elm.textContent = '♪ …';
    };
  }

  async calibrate(body) {
    const live = body.querySelector('#mic-live');
    const tracker = this.micTracker ?? (await this.ensureTracker());
    if (!tracker) { this.renderMicDialog(body); return; }
    const { state, save } = this.ctx;
    live.textContent = '🎶 Sing a comfortable LOW note…';
    const low = await this.#captureMedianNote(tracker, live);
    if (low == null) { live.textContent = '😕 No pitch heard — try again'; return; }
    live.textContent = '🎶 Now sing a comfortable HIGH note…';
    const high = await this.#captureMedianNote(tracker, live);
    if (high == null) { live.textContent = '😕 No pitch heard — try again'; return; }
    state.settings.vocalRange = {
      low: Math.max(45, Math.min(low, high - 7)),
      high: Math.min(100, Math.max(high, low + 7)),
    };
    state.settings.micCalibrated = true;
    save();
    live.textContent = `✅ Range set: ${midiToName(state.settings.vocalRange.low)} – ${midiToName(state.settings.vocalRange.high)}`;
    this.ctx.toast('🎚️ Singing range calibrated!', 'good');
    setTimeout(() => this.renderMicDialog(body), 1200);
  }

  async ensureTracker() {
    if (this.micTracker) return this.micTracker;
    const b = document.createElement('div');
    await this.enableMic(document.querySelector('#mic-body'));
    return this.micTracker;
  }

  #captureMedianNote(tracker, live) {
    return new Promise((resolve) => {
      const seen = [];
      const prev = tracker.onPitch;
      const t0 = performance.now();
      tracker.onPitch = (p) => {
        prev?.(p);
        if (p && p.midi) seen.push(p.midi);
        live.textContent = p ? `heard ${p.nameBoth}…` : '♪ sing…';
        if (performance.now() - t0 > 2600) {
          tracker.onPitch = prev;
          if (seen.length < 3) return resolve(null);
          seen.sort((a, b) => a - b);
          resolve(seen[Math.floor(seen.length / 2)]);
        }
      };
    });
  }

  // Piano playground: also the fallback activity when mic is denied.
  renderPiano(container, fromMidi = 60, count = 24) {
    if (!container) return;
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const midi = fromMidi + i;
      const pc = ((midi % 12) + 12) % 12;
      const isBlack = [1, 3, 6, 8, 10].includes(pc);
      const key = el('div', `piano-key${isBlack ? ' black' : ''}`, isBlack ? '' : SHARP_NAME(pc) + (Math.floor(midi / 12) - 1));
      key.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.ctx.engine.playNote(midi, { instrument: 'piano', dur: 0.8, gain: 0.5 });
        key.style.filter = 'brightness(0.75)';
        setTimeout(() => (key.style.filter = ''), 150);
        this.pianoNotesPlayed++;
        if (this.pianoNotesPlayed % 5 === 0) {
          this.ctx.state.resources.notes += 1;
          this.ctx.save();
          this.ctx.onRewards?.();
          this.ctx.toast('🎵 +1 Note Coin for practicing!', 'good');
        }
      });
      container.appendChild(key);
    }
  }

  modal(title, html) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#modal-overlay').classList.remove('hidden');
  }
}

function SHARP_NAME(pc) {
  return ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][pc];
}
