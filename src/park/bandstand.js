// The plaza Bandstand: pick a song and your creature friends perform it.
// The panel only chooses; in the 3D world the performance happens on the
// bandstand itself (world.perform). Without the 3D world (the fallback park)
// the song plays here in the panel. Nothing is scored or rewarded.
import { createChallengeScope } from '../game/challenges.js';
import { creatureById } from '../game/data/creatures.js';
import { closeGame } from './gameHost.js';
import { closeComposer } from './composer.js';
import { songNotes, songLength, bandstandSongs } from './song.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

const performersOf = (song) => [...new Set(song.voices ?? [])].map((id) => creatureById(id)).filter(Boolean);

let active = null;
export function closeBandstand() {
  if (!active) return;
  const a = active;
  active = null;
  a.cleanup();
}

export function openBandstand({ activity, ctx, onPerform, onWalkTo }) {
  closeGame();
  closeComposer();
  closeBandstand();
  const { engine, state, isBefriended } = ctx;
  const overlay = $('#game-overlay');
  const body = $('#game-body');
  const scope = createChallengeScope();
  overlay.classList.remove('hidden');
  overlay.style.setProperty('--zc', '#f0b73c');
  $('#game-title').textContent = `${activity.icon} ${activity.title}`;
  let playing = null;
  const cleanup = () => {
    scope.cancel();
    playing?.cancel();
    engine.stopAll?.();
    overlay.classList.add('hidden');
    $('#game-close').onclick = null;
    ctx.onClose?.(activity);
  };
  active = { cleanup };
  $('#game-close').onclick = () => closeBandstand();
  const onVis = () => { if (document.hidden) closeBandstand(); };
  document.addEventListener('visibilitychange', onVis);
  scope.onCleanup(() => document.removeEventListener('visibilitychange', onVis));

  const songs = bandstandSongs(state, isBefriended);
  const own = songs.length - 1;
  body.innerHTML = '';
  body.scrollTop = 0;
  const intro = document.createElement('p');
  intro.className = 'game-instr';
  intro.innerHTML = '<b>Pick a song.</b> Your friends play it on the bandstand.';
  body.appendChild(intro);
  const list = document.createElement('div');
  list.className = 'bs-list';
  songs.forEach((song, i) => {
    const row = document.createElement('div');
    row.className = `bs-song${song.starter ? ' starter' : ''}`;
    const who = performersOf(song).map((d) => `${d.emoji} ${esc(d.name)}`).join(' &amp; ');
    row.innerHTML = `<span class="bs-name">${song.starter ? '🎪' : '🎼'} <b>${esc(song.name)}</b><small>${song.starter ? 'The bandstand’s own tune · ' : ''}${who}</small></span>`;
    const go = document.createElement('button');
    go.type = 'button';
    go.className = `ch-btn${i === (own ? 1 : 0) ? ' primary' : ''}`;
    go.textContent = '▶ Perform';
    go.setAttribute('aria-label', `Perform ${song.name}`);
    go.onclick = () => perform(song, go);
    row.appendChild(go);
    list.appendChild(row);
  });
  body.appendChild(list);
  if (!own) {
    const note = document.createElement('div');
    note.className = 'bs-empty';
    note.innerHTML = '<p>Write your own song at the <b>🎼 Creature Composer</b>, save it, and it plays here.</p>';
    if (onWalkTo) {
      const walk = document.createElement('button');
      walk.type = 'button';
      walk.className = 'ch-btn';
      walk.textContent = '🚶 Walk to the Creature Composer';
      walk.onclick = () => { closeBandstand(); onWalkTo('composer'); };
      note.appendChild(walk);
    }
    body.appendChild(note);
  }

  async function perform(song, btn) {
    if (onPerform) { closeBandstand(); onPerform(song); return; }
    // The fallback park: play it right here.
    let ok = true;
    if (engine.ctx && engine.ctx.state !== 'running') { try { ok = await engine.start(); } catch { ok = false; } }
    if (!ok || !scope.active) { ctx.toast?.('Sound could not start.'); return; }
    playing?.cancel();
    engine.stopAll();
    playing = createChallengeScope();
    for (const n of songNotes(song)) engine.playNote(n.midi, { instrument: n.instrument, when: n.when, dur: n.dur, gain: n.gain });
    body.querySelectorAll('.bs-song').forEach((r) => r.classList.remove('now'));
    btn.closest('.bs-song').classList.add('now');
    playing.later(() => btn.closest('.bs-song')?.classList.remove('now'), songLength(song) * 1000);
  }
  return closeBandstand;
}
