// Creature Composer (Composition Kingdom). Write a 16-step tune on the C major
// scale and one chord per bar; your creatures perform it. Songs are saved in
// the player's save (state.compositions, up to 8), loaded back for editing,
// and only deleted when the player asks. Decisions recorded in HANDOFF.md.
import { createChallengeScope } from '../game/challenges.js';
import { creatureById } from '../game/data/creatures.js';
import { chunkyCreature } from '../art/chunky.js';
import { isBefriended, MAX_COMPOSITIONS, sanitizeDraft } from './progress.js';
import { romanTriad } from './games/logic.js';
import { closeGame } from './gameHost.js';
import { STEPS, BAR, TONIC, ROWS, ROW_NAMES, MELODY_VOICES, GUESTS, songNotes, songLength } from './song.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
const PAGE = 2 * BAR; // two bars on screen at a time
// Who can perform: befriended creatures; until then two guest performers (song.js).

let active = null;
let backToastAt = 0; // when "Your song in progress is back." was last shown (shown once, not twice in a row)
export function closeComposer() {
  if (!active) return;
  const a = active;
  active = null;
  a.cleanup();
}
// PL-2: when the page is hidden the Composer only goes quiet. The song stays on screen and in the save.
export function pauseComposer() {
  active?.pause();
}

// The song on screen, as kept in the save (state.composerDraft). Pure, for tests.
export function draftOf(song) {
  return { id: song.id ?? null, name: song.name, melody: [...song.melody], chords: [...song.chords], bpm: song.bpm, voices: [...song.voices] };
}
// A kept draft back into a song the grid can show, or null.
export function songFromDraft(raw, performers) {
  const d = sanitizeDraft(raw);
  if (!d) return null;
  return { ...d, melody: [...d.melody, ...Array(STEPS).fill(null)].slice(0, STEPS), chords: [...d.chords, 'I', 'I', 'I', 'I'].slice(0, 4),
    voices: d.voices.length ? [d.voices[0], d.voices[1] ?? d.voices[0]] : [performers[0], performers[1] ?? performers[0]] };
}

export function openComposer({ activity, ctx }) {
  closeGame();
  closeComposer();
  const { engine, state, save } = ctx;
  const overlay = $('#game-overlay');
  const body = $('#game-body');
  const scope = createChallengeScope();
  overlay.classList.remove('hidden');
  overlay.style.setProperty('--zc', '#e8738f');
  $('#game-title').textContent = `${activity.icon} ${activity.title}`;
  const keep = () => { state.composerDraft = draftOf(song); }; // PL-2: the grid is never only on screen
  const cleanup = () => {
    keep();
    scope.cancel();
    engine.stopAll?.();
    overlay.classList.add('hidden');
    $('#game-close').onclick = null;
    save();
    ctx.onClose?.(activity);
  };
  const pause = () => { const was = playing; stop(); engine.stopAll?.(); keep(); save(); if (was) render(); };
  active = { cleanup, pause };
  $('#game-close').onclick = () => closeComposer();
  // PL-2: hiding the page (switching apps) stops the sound and keeps the song; it no longer closes the Composer.
  const onVis = () => { if (document.hidden) pause(); };
  document.addEventListener('visibilitychange', onVis);
  scope.onCleanup(() => document.removeEventListener('visibilitychange', onVis));

  const friends = Object.keys(MELODY_VOICES).filter((id) => isBefriended(state, id));
  const performers = friends.length ? friends : GUESTS;
  const kept = songFromDraft(state.composerDraft, performers);
  let song = kept ?? blank();
  let page = 0;
  let playing = null;
  // The PC seat saw this message twice when the Composer was opened again: show it once per few seconds.
  if (kept && kept.melody.some((x) => x != null) && Date.now() - backToastAt > 4000) {
    backToastAt = Date.now();
    ctx.toast?.('Your song in progress is back.', 'good');
  }

  function blank() {
    return { id: null, name: 'My song', melody: Array(STEPS).fill(null), chords: ['I', 'IV', 'V', 'I'], bpm: 100, voices: [performers[0], performers[1] ?? performers[0]] };
  }

  // Everything is drawn again after a change. The control in use by keyboard keeps the keyboard.
  function inUse() {
    const on = document.activeElement;
    if (!on?.dataset?.keep || !on.matches?.(':focus-visible')) return () => {};
    const { keep: name } = on.dataset, from = on.selectionStart, to = on.selectionEnd;
    return () => {
      const again = body.querySelector(`[data-keep="${name}"]`);
      again?.focus?.({ preventScroll: true });
      if (from != null) again?.setSelectionRange?.(from, to);
    };
  }

  function render() {
    keep();
    const back = inUse();
    draw();
    back();
  }
  function draw() {
    body.innerHTML = '';
    const lead = creatureById(song.voices[0]) ?? creatureById(performers[0]);
    const band = creatureById(song.voices[1]) ?? lead;
    const head = document.createElement('div');
    head.className = 'cmp-head';
    head.innerHTML = `
      <p class="game-teaches">${esc(activity.teaches)}${friends.length ? '' : ' Guest performers play until you befriend musical creatures.'}</p>
      <div class="cmp-band">
        <figure class="cmp-performer lead">${chunkyCreature(lead, { mood: 'awake', prop: false })}<figcaption>Tune: ${esc(lead.name)}</figcaption></figure>
        <figure class="cmp-performer band">${chunkyCreature(band, { mood: 'awake', prop: false })}<figcaption>Chords: ${esc(band.name)}</figcaption></figure>
      </div>
      <div class="cmp-row">
        <label>Tune <select class="cmp-voice" data-v="0" data-keep="voice0">${performers.map((id) => `<option value="${id}"${id === song.voices[0] ? ' selected' : ''}>${esc(creatureById(id).name)}</option>`).join('')}</select></label>
        <label>Chords <select class="cmp-voice" data-v="1" data-keep="voice1">${performers.map((id) => `<option value="${id}"${id === song.voices[1] ? ' selected' : ''}>${esc(creatureById(id).name)}</option>`).join('')}</select></label>
        <label>Speed <input type="range" class="cmp-bpm" min="60" max="160" step="4" value="${song.bpm}" aria-label="Speed in beats per minute"><span>${song.bpm}</span></label>
      </div>`;
    body.appendChild(head);
    head.querySelectorAll('.cmp-voice').forEach((s) => { s.onchange = () => { song.voices[Number(s.dataset.v)] = s.value; render(); }; });
    const bpm = head.querySelector('.cmp-bpm');
    bpm.oninput = () => { song.bpm = Number(bpm.value); bpm.nextElementSibling.textContent = song.bpm; keep(); save(); };

    const tabs = document.createElement('div');
    tabs.className = 'cmp-tabs';
    tabs.innerHTML = `<button type="button" class="ch-btn${page === 0 ? ' primary' : ''}" data-p="0" data-keep="page0">Bars 1–2</button><button type="button" class="ch-btn${page === 1 ? ' primary' : ''}" data-p="1" data-keep="page1">Bars 3–4</button>`;
    tabs.querySelectorAll('button').forEach((b) => { b.onclick = () => { page = Number(b.dataset.p); render(); }; });
    body.appendChild(tabs);

    const grid = document.createElement('div');
    grid.className = 'cmp-grid';
    // PL-7 (Round 5): plain toggle buttons in labelled groups. A gridcell may not say "pressed", so screen
    // readers got a state its role does not allow.
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Tune grid: columns are beats, rows are notes');
    for (let row = ROWS.length - 1; row >= 0; row--) {
      const line = document.createElement('div');
      line.className = 'cmp-line';
      line.setAttribute('role', 'group');
      line.setAttribute('aria-label', ROW_NAMES[row]);
      line.innerHTML = `<span class="cmp-label">${ROW_NAMES[row]}</span>`;
      for (let k = 0; k < PAGE; k++) {
        const step = page * PAGE + k;
        const on = song.melody[step] === row;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `cmp-cell${on ? ' on' : ''}${k % 4 === 0 ? ' downbeat' : ''}`;
        cell.dataset.step = step;
        cell.dataset.row = row;
        cell.setAttribute('aria-label', `Beat ${step + 1}, ${ROW_NAMES[row]}${on ? ', on' : ''}`);
        cell.setAttribute('aria-pressed', String(on));
        cell.onclick = async () => {
          song.melody[step] = on ? null : row;
          if (!on && (await ctx.engine.start?.() ?? true)) engine.playNote(TONIC + ROWS[row], { instrument: MELODY_VOICES[song.voices[0]] ?? 'flute', dur: 0.3, gain: 0.45 });
          render();
          // PL-6 (Round 5): keep the keyboard on the note just changed, instead of losing focus on every press
          body.querySelector(`.cmp-cell[data-step="${step}"][data-row="${row}"]`)?.focus?.();
        };
        line.appendChild(cell);
      }
      grid.appendChild(line);
    }
    body.appendChild(grid);

    const chords = document.createElement('div');
    chords.className = 'cmp-chords';
    for (let bar = page * 2; bar < page * 2 + 2; bar++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ch-btn cmp-chord';
      b.dataset.keep = `bar${bar}`;
      b.innerHTML = `Bar ${bar + 1} chord: <b>${song.chords[bar]}</b>`;
      b.onclick = () => {
        song.chords[bar] = ROMANS[(ROMANS.indexOf(song.chords[bar]) + 1) % ROMANS.length];
        engine.stopAll();
        romanTriad(TONIC - 12, song.chords[bar]).forEach((m) => engine.playNote(m, { instrument: 'piano', dur: 0.8, gain: 0.25 }));
        render();
      };
      chords.appendChild(b);
    }
    body.appendChild(chords);

    const actions = document.createElement('div');
    actions.className = 'ch-actions cmp-actions';
    const perform = button(playing ? '⏹ Stop' : '▶ Perform my song', 'ch-btn primary');
    perform.dataset.keep = 'perform';
    perform.onclick = () => { if (playing) { stop(); render(); } else performSong(); };
    const clear = button('🧽 New song', 'ch-btn');
    clear.dataset.keep = 'new';
    clear.onclick = () => { stop(); song = blank(); render(); };
    actions.append(perform, clear);
    body.appendChild(actions);

    const saveRow = document.createElement('div');
    saveRow.className = 'cmp-save';
    saveRow.innerHTML = `<label>Name <input type="text" class="cmp-name" data-keep="name" maxlength="40" value="${esc(song.name)}"></label>`;
    const saveBtn = button(song.id ? '💾 Save changes' : '💾 Save song', 'ch-btn');
    saveBtn.dataset.keep = 'save';
    const nameIn = saveRow.querySelector('.cmp-name');
    nameIn.oninput = () => { song.name = nameIn.value; keep(); save(); };
    saveBtn.onclick = () => saveSong();
    saveRow.appendChild(saveBtn);
    body.appendChild(saveRow);

    const list = document.createElement('section');
    list.className = 'cmp-list';
    const songs = state.compositions ?? [];
    list.innerHTML = `<h3>My songs (${songs.length}/${MAX_COMPOSITIONS})</h3>${songs.length ? '' : '<p class="game-note">Saved songs appear here. Load one to hear or edit it.</p>'}`;
    for (const s of songs) {
      const item = document.createElement('div');
      item.className = 'cmp-item';
      item.innerHTML = `<span>🎼 <b>${esc(s.name)}</b><small>${s.melody.filter((x) => x != null).length} notes · ${esc(s.chords.join(' '))}</small></span>`;
      const load = button('Load', 'ch-btn');
      load.dataset.keep = 'load' + list.children.length;
      load.onclick = () => { stop(); song = { ...s, melody: [...s.melody, ...Array(STEPS).fill(null)].slice(0, STEPS), chords: [...s.chords, 'I', 'I', 'I', 'I'].slice(0, 4), voices: s.voices.length ? [...s.voices] : [performers[0], performers[0]] }; page = 0; render(); };
      const del = button('Delete', 'ch-btn');
      del.onclick = () => {
        if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = 'Tap again to delete'; return; }
        state.compositions = state.compositions.filter((x) => x.id !== s.id);
        if (song.id === s.id) song.id = null;
        save();
        render();
      };
      item.append(load, del);
      list.appendChild(item);
    }
    body.appendChild(list);
  }

  function button(label, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = label;
    return b;
  }

  function stop() {
    if (!playing) return;
    playing.cancel();
    playing = null;
    engine.stopAll();
    body.querySelectorAll('.cmp-cell.now').forEach((c) => c.classList.remove('now'));
    body.querySelectorAll('.cmp-performer').forEach((f) => f.classList.remove('demoing'));
  }

  async function performSong() {
    let ok = true;
    if (engine.ctx && engine.ctx.state !== 'running') { try { ok = await engine.start(); } catch { ok = false; } }
    if (!ok || !scope.active) { ctx.toast?.('Sound could not start.'); return; }
    stop();
    playing = createChallengeScope();
    scope.onCleanup(() => playing?.cancel());
    // One step per beat, one chord per four-step bar (song.js): the chords line up with the bars on screen.
    const notes = songNotes(song);
    for (const n of notes) engine.playNote(n.midi, { instrument: n.instrument, when: n.when, dur: n.dur, gain: n.gain });
    const beat = songLength(song, { start: 0 }) / STEPS;
    song.melody.forEach((row, i) => {
      playing.later(() => {
        page = i < PAGE ? 0 : 1;
        if ((i === 0 || i === PAGE)) render();
        body.querySelectorAll('.cmp-cell.now').forEach((c) => c.classList.remove('now'));
        body.querySelectorAll(`.cmp-cell[data-step="${i}"]`).forEach((c) => c.classList.add('now'));
        body.querySelectorAll('.cmp-performer').forEach((f) => f.classList.add('demoing'));
      }, (0.1 + i * beat) * 1000);
    });
    playing.later(() => { stop(); render(); }, (songLength(song) + 0.1) * 1000);
    render();
  }

  function saveSong() {
    const notes = song.melody.filter((x) => x != null).length;
    if (!notes) { ctx.toast?.('Add at least one note before saving.'); return; }
    state.compositions ??= [];
    const clean = { id: song.id ?? `song${Date.now().toString(36)}`, name: (song.name || 'My song').replace(/[<>&"]/g, '').slice(0, 40), melody: [...song.melody], chords: [...song.chords], bpm: song.bpm, voices: [...song.voices], savedAt: Date.now() };
    const i = state.compositions.findIndex((x) => x.id === clean.id);
    if (i >= 0) state.compositions[i] = clean;
    else {
      if (state.compositions.length >= MAX_COMPOSITIONS) { ctx.toast?.(`You have ${MAX_COMPOSITIONS} songs. Delete one to save a new song.`, 'bad'); return; }
      state.compositions.push(clean);
    }
    song.id = clean.id;
    // PL-4 (Round 5): say "saved" only when the save really happened. With storage full it said so every time.
    const kept = ctx.persist ? ctx.persist() : (save(), true);
    const announce = kept => {
      if (kept) ctx.toast?.(`🎼 “${clean.name}” saved. Your friends can play it at the 🎪 Bandstand by Tonic Plaza.`, 'good');
      else ctx.toast?.(`“${clean.name}” is in your song list for now, but this browser could not save it. Keep this tab open, and free some space or use Backup to keep it.`, 'bad');
    };
    if (kept?.then) kept.then(announce); else announce(kept);
    render();
  }

  render();
  return closeComposer;
}
