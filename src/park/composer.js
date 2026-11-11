// Creature Composer (Composition Kingdom). Write a 16-step tune on the C major
// scale and one chord per bar; your creatures perform it. Songs are saved in
// the player's save (state.compositions, up to 8), loaded back for editing,
// and only deleted when the player asks. Decisions recorded in HANDOFF.md.
import { createChallengeScope } from '../game/challenges.js';
import { creatureById } from '../game/data/creatures.js';
import { chunkyCreature } from '../art/chunky.js';
import { isBefriended, MAX_COMPOSITIONS } from './progress.js';
import { romanTriad } from './games/logic.js';
import { closeGame } from './gameHost.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const ROWS = [0, 2, 4, 5, 7, 9, 11, 12]; // C major, do..do
const ROW_NAMES = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti', 'do'];
const ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
const STEPS = 16;
const PAGE = 8;
const TONIC = 60;
// Who can perform: befriended creatures; until then two guest performers.
const MELODY_VOICES = { arpeggio: 'flute', legato: 'flute', pentatonic: 'bell', octave: 'bell', fermata: 'voice', staccato: 'pluck', tonic: 'piano', chromatic: 'pluck', harmony: 'flute', counterpoint: 'flute' };
const GUESTS = ['arpeggio', 'harmony'];

let active = null;
export function closeComposer() {
  if (!active) return;
  const a = active;
  active = null;
  a.cleanup();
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
  const cleanup = () => {
    scope.cancel();
    engine.stopAll?.();
    overlay.classList.add('hidden');
    $('#game-close').onclick = null;
    save();
    ctx.onClose?.(activity);
  };
  active = { cleanup };
  $('#game-close').onclick = () => closeComposer();
  const onVis = () => { if (document.hidden) closeComposer(); };
  document.addEventListener('visibilitychange', onVis);
  scope.onCleanup(() => document.removeEventListener('visibilitychange', onVis));

  const friends = Object.keys(MELODY_VOICES).filter((id) => isBefriended(state, id));
  const performers = friends.length ? friends : GUESTS;
  let song = blank();
  let page = 0;
  let playing = null;

  function blank() {
    return { id: null, name: 'My song', melody: Array(STEPS).fill(null), chords: ['I', 'IV', 'V', 'I'], bpm: 100, voices: [performers[0], performers[1] ?? performers[0]] };
  }

  function render() {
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
        <label>Tune <select class="cmp-voice" data-v="0">${performers.map((id) => `<option value="${id}"${id === song.voices[0] ? ' selected' : ''}>${esc(creatureById(id).name)}</option>`).join('')}</select></label>
        <label>Chords <select class="cmp-voice" data-v="1">${performers.map((id) => `<option value="${id}"${id === song.voices[1] ? ' selected' : ''}>${esc(creatureById(id).name)}</option>`).join('')}</select></label>
        <label>Speed <input type="range" class="cmp-bpm" min="60" max="160" step="4" value="${song.bpm}" aria-label="Speed in beats per minute"><span>${song.bpm}</span></label>
      </div>`;
    body.appendChild(head);
    head.querySelectorAll('.cmp-voice').forEach((s) => { s.onchange = () => { song.voices[Number(s.dataset.v)] = s.value; render(); }; });
    const bpm = head.querySelector('.cmp-bpm');
    bpm.oninput = () => { song.bpm = Number(bpm.value); bpm.nextElementSibling.textContent = song.bpm; };

    const tabs = document.createElement('div');
    tabs.className = 'cmp-tabs';
    tabs.innerHTML = `<button type="button" class="ch-btn${page === 0 ? ' primary' : ''}" data-p="0">Bars 1–2</button><button type="button" class="ch-btn${page === 1 ? ' primary' : ''}" data-p="1">Bars 3–4</button>`;
    tabs.querySelectorAll('button').forEach((b) => { b.onclick = () => { page = Number(b.dataset.p); render(); }; });
    body.appendChild(tabs);

    const grid = document.createElement('div');
    grid.className = 'cmp-grid';
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', 'Tune grid: columns are beats, rows are notes');
    for (let row = ROWS.length - 1; row >= 0; row--) {
      const line = document.createElement('div');
      line.className = 'cmp-line';
      line.setAttribute('role', 'row');
      line.innerHTML = `<span class="cmp-label">${ROW_NAMES[row]}</span>`;
      for (let k = 0; k < PAGE; k++) {
        const step = page * PAGE + k;
        const on = song.melody[step] === row;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `cmp-cell${on ? ' on' : ''}${k % 4 === 0 ? ' downbeat' : ''}`;
        cell.dataset.step = step;
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', `Beat ${step + 1}, ${ROW_NAMES[row]}${on ? ', on' : ''}`);
        cell.setAttribute('aria-pressed', String(on));
        cell.onclick = async () => {
          song.melody[step] = on ? null : row;
          if (!on && (await ctx.engine.start?.() ?? true)) engine.playNote(TONIC + ROWS[row], { instrument: MELODY_VOICES[song.voices[0]] ?? 'flute', dur: 0.3, gain: 0.45 });
          render();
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
    perform.onclick = () => (playing ? stop() : performSong());
    const clear = button('🧽 New song', 'ch-btn');
    clear.onclick = () => { stop(); song = blank(); render(); };
    actions.append(perform, clear);
    body.appendChild(actions);

    const saveRow = document.createElement('div');
    saveRow.className = 'cmp-save';
    saveRow.innerHTML = `<label>Name <input type="text" class="cmp-name" maxlength="40" value="${esc(song.name)}"></label>`;
    const saveBtn = button(song.id ? '💾 Save changes' : '💾 Save song', 'ch-btn');
    const nameIn = saveRow.querySelector('.cmp-name');
    nameIn.oninput = () => { song.name = nameIn.value; };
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
    const beat = 60 / song.bpm / 2; // steps are eighth notes: 2 per beat, 4 beats per bar
    const voice = MELODY_VOICES[song.voices[0]] ?? 'flute';
    song.melody.forEach((row, i) => {
      if (row != null) engine.playNote(TONIC + ROWS[row], { instrument: voice, when: 0.1 + i * beat, dur: beat * 0.95, gain: 0.45 });
      playing.later(() => {
        page = i < PAGE ? 0 : 1;
        if ((i === 0 || i === PAGE)) render();
        body.querySelectorAll('.cmp-cell.now').forEach((c) => c.classList.remove('now'));
        body.querySelectorAll(`.cmp-cell[data-step="${i}"]`).forEach((c) => c.classList.add('now'));
        body.querySelectorAll('.cmp-performer').forEach((f) => f.classList.add('demoing'));
      }, (0.1 + i * beat) * 1000);
    });
    song.chords.forEach((roman, bar) => {
      romanTriad(TONIC - 12, roman).forEach((m) => engine.playNote(m, { instrument: 'piano', when: 0.1 + bar * 8 * beat, dur: 8 * beat * 0.95, gain: 0.18 }));
    });
    playing.later(() => { stop(); render(); }, (0.2 + STEPS * beat) * 1000);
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
    save();
    ctx.toast?.(`🎼 “${clean.name}” saved.`, 'good');
    render();
  }

  render();
  return closeComposer;
}
