// DOM UI: HUD, collection book / encyclopedia, microphone dialog (permission,
// calibration, live readout, piano-playground fallback), toasts, banners.
import { comfortRange } from '../core/comfort.js';
import { CREATURES, FUTURE_CONCEPTS, creatureById, catchableCreatures } from '../game/data/creatures.js';
import { chunkyCreature } from '../art/chunky.js';
import { midiToName, midiToFreq, analyzeFreq } from '../core/notes.js';
import { MicPitchTracker } from '../audio/pitchDetect.js';
import { keyLabel } from './piano.js';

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
    this._micRequest = 0;
    this._micStart = null;
    this._pendingTracker = null;
    this._micMessage = '';
    this._micDialogGeneration = 0;
    this._calibrating = false;
    this._cancelCalibration = null;

    $('#btn-collection').onclick = () => this.showCollection();
    $('#col-close').onclick = () => this.setOverlayVisible('collection-overlay', false);
    $('#btn-build').onclick = () => ctx.toggleBuild();
    $('#btn-sound').onclick = () => ctx.toggleSound();
    $('#btn-mic').onclick = () => this.showMicDialog();
    $('#mic-overlay').addEventListener('click', (e) => { if (e.target.id === 'mic-overlay') this.closeMicDialog(); });
    // ✖ in the dialog's header: the same close as Done, and the one Escape presses (overlays.js).
    const micX = $('#mic-dialog-close');
    if (micX) micX.onclick = () => this.closeMicDialog();
    $('#modal-close').onclick = () => this.setOverlayVisible('modal-overlay', false);
    $('#modal-overlay').addEventListener('click', (e) => { if (e.target.id === 'modal-overlay') this.setOverlayVisible('modal-overlay', false); });
  }

  show() { $('#hud').classList.remove('hidden'); }
  hide() { $('#hud').classList.add('hidden'); }

  setOverlayVisible(id, visible) {
    if (id === 'settings-overlay' && !visible) this.ctx.onSettingsClose?.();
    document.getElementById(id).classList.toggle('hidden', !visible);
    const blocked = ['collection-overlay', 'mic-overlay', 'modal-overlay']
      .some((name) => !document.getElementById(name).classList.contains('hidden'));
    this.ctx.setUIBlocked?.(blocked);
  }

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
    // Plain text only: no toast uses markup, and a name or number in one can
    // never become HTML (GREV v3, Vibe C5).
    const t = el('div', `toast ${cls}`);
    t.textContent = String(msg);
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

  // ---------------- Collection book / encyclopedia ----------------
  showCollection() {
    const overlay = $('#collection-overlay');
    const grid = $('#collection-grid');
    const detail = $('#creature-detail');
    this.setOverlayVisible('collection-overlay', true);
    detail.classList.add('hidden');
    grid.innerHTML = '';
    const caught = this.ctx.state.collection;
    const caughtBySpecies = {};
    for (const c of caught) (caughtBySpecies[c.speciesId] ??= []).push(c);
    $('#collection-count').textContent = `${new Set(caught.map((c) => c.speciesId)).size}/${CREATURES.length}`;

    // The creature as it looks in the world (3D) when that is available.
    const art = (def, opts) => (this.ctx.creatureArt ? this.ctx.creatureArt(def, opts) : chunkyCreature(def, opts));
    const walking = this.ctx.companion?.();
    for (const def of CREATURES) {
      const mine = caughtBySpecies[def.id] ?? [];
      const card = el('div', 'creature-card' + (mine.length ? '' : ' unknown'));
      const rarity = mine.length ? mine[mine.length - 1].rarity : null;
      card.innerHTML = mine.length
        ? `<div class="swatch portrait" style="--tint:#${def.colors.accent.toString(16).padStart(6, '0')}">${art(def, { mood: 'awake', prop: false })}</div>
           <div class="cname">${def.name}${walking === def.id ? ' <span title="Walking with you" aria-label="walking with you">🚶</span>' : ''}</div>
           <div class="rarity rarity-${rarity}">${rarity}${mine.length > 1 ? ` ×${mine.length}` : ''}</div>`
        : `<div class="swatch silhouette">${art(def, { mood: 'asleep', prop: false })}</div><div class="cname">${def.name}</div><div class="rarity">not met yet</div>`;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.onclick = () => this.showCreatureDetail(def, mine, !mine.length);
      card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.onclick(); } };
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
      : `Not met yet — win its challenge to befriend it. ✨`;
    d.innerHTML = `
      <h3>${def.emoji} ${def.name} <span style="font-size:13px;opacity:.7">— ${def.epithet}</span></h3>
      <span class="concept-tag">${def.concept}</span>
      <p>${def.description}</p>
      <p style="opacity:.75;font-size:13px">${def.habitat}</p>
      <p>${rarityLine}</p>
      <div class="kbd-row">
        <button class="ch-btn primary" id="cd-demo">🔊 Play sound example</button>
        ${this.ctx.launchCreature ? `<button class="ch-btn" id="cd-go">▶ ${mine.length ? 'Play its game' : 'Go befriend it'}</button>` : ''}
        ${mine.length && this.ctx.setCompanion && this.ctx.companion?.() !== undefined
    ? (this.ctx.companion() === def.id ? '<button class="ch-btn" id="cd-walk" disabled>💚 Walking with you</button>' : '<button class="ch-btn" id="cd-walk">🚶 Walk with me</button>') : ''}
      </div>`;
    const walk = d.querySelector('#cd-walk');
    if (walk && !walk.disabled) walk.onclick = () => { this.ctx.setCompanion(def); this.showCollection(); this.showCreatureDetail(def, mine, hintOnly); };
    d.querySelector('#cd-demo').onclick = () => this.ctx.playCreatureDemo(def);
    const go = d.querySelector('#cd-go');
    if (go) go.onclick = () => this.ctx.launchCreature(def);
    d.querySelector('#cd-demo')?.focus();
    d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  showFutureDetail(def) {
    const d = $('#creature-detail');
    d.classList.remove('hidden');
    d.innerHTML = `<h3>${def.emoji} ${def.name}</h3><span class="concept-tag">${def.concept}</span>
      <p>${def.description}</p><p style="opacity:.75;font-size:13px">${def.habitat}</p>`;
  }

  // ---------------- Microphone dialog ----------------
  showMicDialog(afterClose) {
    this._afterMicClose = afterClose;
    this._cancelCalibration?.();
    this._calibrating = false;
    this._micDialogGeneration++;
    const body = $('#mic-body');
    this.setOverlayVisible('mic-overlay', true);
    this.renderMicDialog(body);
  }

  closeMicDialog() {
    this._micDialogGeneration++;
    this.stopMic();
    this.setOverlayVisible('mic-overlay', false);
    const after = this._afterMicClose;
    this._afterMicClose = null;
    after?.();
  }

  renderMicDialog(body) {
    const { state } = this.ctx;
    const range = comfortRange(state.settings);
    body.innerHTML = `
      <div class="kbd-row"><button class="ch-btn" id="mic-close" data-escape>Done</button></div>
      <p>🎙️ Singing challenges use your microphone to measure pitch in real time.</p>
      <p style="font-size:13px;opacity:.8">🔒 Privacy: your voice is analyzed locally on this device only.
      It is never recorded, stored, uploaded, or shared.</p>
      <p>Status: <b id="mic-status-text">${this.micStatus}</b></p>
      <p>Singing notes: <b id="mic-range">${midiToName(range.low)} – ${midiToName(range.high)}</b>
        <span id="mic-range-kind">${range.personal ? '(your own range ✅)' : '(starter notes — sing them in any octave you like)'}</span></p>
      <div class="kbd-row">
        <button class="ch-btn primary" id="mic-enable">🎙️ Enable microphone</button>
        <button class="ch-btn" id="mic-stop">Stop microphone</button>
        <button class="ch-btn" id="mic-calibrate">🎚️ Set my own range (optional)</button>
        <button class="ch-btn${range.personal ? '' : ' hidden'}" id="mic-starter">↩ Go back to the starter notes</button>
      </div>
      <p id="mic-calibration-feedback" role="status" style="min-height:24px">You can play without this. If you do set a range, choose comfortable notes only. Never strain.</p>
      <div id="mic-live" style="margin-top:10px;font-size:20px;font-weight:bold;min-height:28px"></div>
      <hr style="border-color:rgba(255,255,255,.15)"/>
      <p style="font-size:14px">🎹 No microphone? Use the <b>Piano Playground</b> to practice notes (earns 🎵):</p>
      <div class="piano" id="piano"></div>`;
    body.querySelector('#mic-enable').onclick = () => this.enableMic(body);
    body.querySelector('#mic-stop').onclick = () => this.stopMic();
    body.querySelector('#mic-close').onclick = () => this.closeMicDialog();
    body.querySelector('#mic-calibrate').onclick = () => this.calibrate(body);
    body.querySelector('#mic-starter').onclick = () => {
      if (this._calibrating) return;
      this.stopMic();
      state.settings.micCalibrated = false;
      this.ctx.save();
      this.renderMicDialog(body);
      body.querySelector('#mic-calibrate')?.focus?.();
      this.ctx.toast('Back to the starter notes. Any octave counts.', 'good');
    };
    this.renderPiano(body.querySelector('#piano'));
    this.refreshMicStatus();
    if (this.micTracker) this.attachLiveReadout(body.querySelector('#mic-live'));
  }

  async enableMic(body) {
    const generation = this._micDialogGeneration;
    const tracker = await this.ensureTracker();
    if (tracker && generation === this._micDialogGeneration && !$('#mic-overlay').classList.contains('hidden')) {
      this.attachLiveReadout(body.querySelector('#mic-live'));
    }
    return tracker;
  }

  refreshMicStatus() {
    this.updateMicBtn();
    const body = $('#mic-body');
    const status = body.querySelector('#mic-status-text');
    if (status) status.textContent = this._micMessage || this.micStatus;
    const enable = body.querySelector('#mic-enable');
    const calibrate = body.querySelector('#mic-calibrate');
    const starter = body.querySelector('#mic-starter');
    if (starter) starter.disabled = this._calibrating;
    const stop = body.querySelector('#mic-stop');
    if (enable) enable.disabled = this.micStatus === 'starting' || this._calibrating;
    if (calibrate) calibrate.disabled = this.micStatus === 'starting' || this._calibrating;
    if (stop) stop.disabled = this.micStatus !== 'starting' && this.micStatus !== 'on';
  }

  stopMic() {
    const body = $('#mic-body');
    const live = body?.querySelector('#mic-live');
    if (live) live.textContent = '';
    const prompt = body?.querySelector('#mic-calibration-feedback');
    if (this._calibrating && prompt) prompt.textContent = '';
    this._micRequest++;
    this._micDialogGeneration++;
    this._cancelCalibration?.();
    this._calibrating = false;
    const trackers = new Set([this.micTracker, this._pendingTracker]);
    this.micTracker = null;
    this._pendingTracker = null;
    this._micStart = null;
    for (const tracker of trackers) {
      if (!tracker) continue;
      tracker.onPitch = () => {};
      tracker.stop();
    }
    this.micStatus = 'off';
    this._micMessage = 'off — enable it when you are ready';
    this.refreshMicStatus();
  }

  attachLiveReadout(elm) {
    if (!elm || !this.micTracker) return;
    // A readout is one consumer, not a chain of stale dialog/challenge callbacks.
    this.micTracker.onPitch = (p) => {
      if (p) elm.innerHTML = `${p.nameBoth} &nbsp;<span style="font-size:14px;opacity:.8">${Math.round(p.cents)}¢ ${Math.abs(p.cents) < 25 ? '✅' : p.cents > 0 ? 'sharp' : 'flat'}</span>`;
      else elm.textContent = '♪ …';
    };
  }

  async calibrate(body) {
    if (this._calibrating) return;
    this._calibrating = true;
    const generation = this._micDialogGeneration;
    const live = body.querySelector('#mic-live');
    const result = body.querySelector('#mic-calibration-feedback');
    const trigger = body.querySelector('#mic-calibrate');
    if (trigger && trigger === document.activeElement) {
      result.tabIndex = -1;
      result.focus?.();
    }
    this.refreshMicStatus();
    const tracker = await this.ensureTracker();
    if (!tracker || generation !== this._micDialogGeneration) {
      this._calibrating = false;
      this.refreshMicStatus();
      if (document.activeElement === result) trigger?.focus?.();
      return;
    }
    const { state, save } = this.ctx;
    result.textContent = '🎶 Hum an easy note. Stay comfortable.';
    const low = await this.#captureMedianNote(tracker, live);
    if (generation !== this._micDialogGeneration) return;
    if (low == null) {
      result.textContent = 'No clear note was measured — your range was not changed. Try again when ready.';
      this.finishCalibration(body);
      return;
    }
    result.textContent = '🎶 Try a slightly higher note if it feels easy. The same note is fine.';
    const high = await this.#captureMedianNote(tracker, live);
    if (generation !== this._micDialogGeneration) return;
    if (high == null) {
      result.textContent = 'No clear note was measured — your range was not changed. Try again when ready.';
      this.finishCalibration(body);
      return;
    }
    // Do not invent an extra seventh of range beyond the notes actually supplied.
    const rangeLow = Math.max(45, Math.min(low, high));
    const rangeHigh = Math.min(96, Math.max(low, high));
    if (rangeLow > rangeHigh) {
      result.textContent = 'Those notes are outside this version’s supported singing range. Your saved range was not changed; you can use the piano instead.';
      this.finishCalibration(body);
      return;
    }
    state.settings.vocalRange = { low: rangeLow, high: rangeHigh };
    state.settings.micCalibrated = true;
    const saved = await (this.ctx.persist ?? save)();
    if (generation !== this._micDialogGeneration) return;
    const rangeText = `${midiToName(state.settings.vocalRange.low)} – ${midiToName(state.settings.vocalRange.high)}`;
    body.querySelector('#mic-range').textContent = rangeText;
    const kind = body.querySelector('#mic-range-kind');
    if (kind) kind.textContent = '(your own range ✅)';
    body.querySelector('#mic-starter')?.classList.remove('hidden');
    if (saved === false) {
      result.textContent = 'Saving is unavailable in this browser. Keep this tab open; progress may not survive reload.';
      this.finishCalibration(body);
      return;
    }
    result.textContent = `✅ Comfortable range saved: ${rangeText}. You can change it or go back to the starter notes any time.`;
    this.ctx.toast('🎚️ Your notes are saved!', 'good');
    this.finishCalibration(body);
  }

  finishCalibration(body) {
    this._calibrating = false;
    this.refreshMicStatus();
    if (document.activeElement === body.querySelector('#mic-calibration-feedback')) {
      body.querySelector('#mic-calibrate')?.focus?.();
    }
    this.attachLiveReadout(body.querySelector('#mic-live'));
  }

  async ensureTracker({ forChallenge = false } = {}) {
    if (forChallenge) {
      this._micDialogGeneration++;
      this._cancelCalibration?.();
      this._calibrating = false;
      this.setOverlayVisible('mic-overlay', false);
    }
    if (this.micTracker?.isHealthy()) {
      this.micTracker.onPitch = () => {};
      return this.micTracker;
    }
    if (this._micStart) return this._micStart;
    this.micTracker?.stop();
    this.micTracker = null;
    const request = ++this._micRequest;
    this.micStatus = 'starting';
    this._micMessage = 'requesting microphone access…';
    this.refreshMicStatus();
    const createTracker = this.ctx.createMicTracker ?? ((options) => new MicPitchTracker(options));
    const tracker = createTracker({
      onError: (err) => {
        if (request !== this._micRequest) return;
        this._cancelCalibration?.();
        this.micStatus = err?.name === 'NotAllowedError' ? 'denied' : 'unavailable';
        this._micMessage = this.micStatus === 'denied'
          ? 'Permission denied — allow microphone access in your browser, then retry, or use the piano below.'
          : 'Microphone unavailable or interrupted — retry when ready, or use the piano below.';
        if (this.micTracker === tracker) this.micTracker = null;
        this.refreshMicStatus();
        this.ctx.toast('🎙️ Microphone unavailable — this is not a singing mistake.', 'bad');
      },
    });
    this._pendingTracker = tracker;
    const start = (async () => {
      let ok = false;
      try { ok = await tracker.start(); } catch { /* Retry UI below covers setup failure. */ }
      if (request !== this._micRequest) { tracker.stop(); return null; }
      this._pendingTracker = null;
      this._micStart = null;
      if (!ok || !tracker.isActive()) {
        tracker.stop();
        if (this.micStatus === 'starting') {
          this.micStatus = 'unavailable';
          this._micMessage = 'Microphone could not start. Retry, or use the piano below.';
        }
        this.refreshMicStatus();
        return null;
      }
      this.micTracker = tracker;
      this.micStatus = 'on';
      this._micMessage = 'on ✅ — sing a comfortable note';
      this.refreshMicStatus();
      this.ctx.onMicReady?.(tracker);
      return tracker;
    })();
    this._micStart = start;
    return start;
  }

  #captureMedianNote(tracker, live) {
    return new Promise((resolve) => {
      const seen = [];
      let finished = false;
      const finish = (value) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (tracker.onPitch === onPitch) tracker.onPitch = () => {};
        if (this._cancelCalibration === cancel) this._cancelCalibration = null;
        resolve(value);
      };
      const cancel = () => finish(null);
      const onPitch = (p) => {
        if (p && Number.isFinite(p.midi)) seen.push(p.midi);
        live.textContent = p ? `heard ${p.nameBoth}…` : '♪ sing…';
      };
      const timer = setTimeout(() => {
        seen.sort((a, b) => a - b);
        const median = seen[Math.floor(seen.length / 2)];
        const cluster = seen.filter(m => Math.abs(m - median) <= 1);
        const stable = cluster.length >= 3 && cluster.length >= seen.length * 0.6;
        finish(stable && tracker.isHealthy?.() !== false ? median : null);
      }, 2600);
      this._cancelCalibration = cancel;
      tracker.onPitch = onPitch;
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
      // PL-5 (Round 5): every key can take focus and plays on Enter or Space, so the piano works with no
      // pointer (and is the fallback when there is no microphone). The look is unchanged.
      key.tabIndex = 0;
      key.setAttribute('role', 'button');
      key.setAttribute('aria-label', keyLabel(midi));
      key.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        key.dispatchEvent(new Event('pointerdown'));
      });
      key.addEventListener('pointerdown', (e) => {
        e.preventDefault?.();
        if (this._calibrating) return;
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
    this.setOverlayVisible('modal-overlay', true);
  }
}

function SHARP_NAME(pc) {
  return ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][pc];
}
