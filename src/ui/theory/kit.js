// Small shared helpers for the music-theory activities.
import { KEY_IDS, parseNote, noteName, CIRCLE } from '../../core/theory.js';
import { buildableById, BUILDABLES } from '../../game/data/buildables.js';

export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
export function button(label, onClick, cls = 'ch-btn') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = function (event) {
    // These controls are rebuilt synchronously. Keep the same control within
    // its own group; never steal focus from another activity or a new dialog.
    const panel = b.closest?.('#theory-body');
    const group = panel && b === document.activeElement
      ? b.closest('.hall-head,.hall-seven,.hall-section,.ws-quests,.cof,.ws-tiles') : null;
    const index = group ? [...group.querySelectorAll('button')].indexOf(b) : -1;
    const result = onClick.call(this, event);
    if (group?.isConnected && !b.isConnected && document.activeElement === document.body) {
      const target = group.querySelectorAll('button')[index];
      if (target?.classList.contains(b.classList[0]) && !target.disabled) target.focus();
      else document.getElementById('theory-close')?.focus();
    }
    return result;
  };
  return b;
}

// Sound starts from a tap, which also satisfies iOS audio unlocking.
function ensureAudio(engine) {
  if (engine.ctx && engine.ctx.state !== 'running') engine.start?.().catch?.(() => {});
}

// Play a chord: a quick upward roll, then the notes together.
export function playChord(engine, midis, { when = 0, roll = true, dur = 1.3, instrument = 'piano', gain = 0.32 } = {}) {
  ensureAudio(engine);
  const sorted = [...midis].sort((a, b) => a - b);
  const g = gain / Math.max(1, Math.sqrt(sorted.length / 2));
  if (roll) sorted.forEach((m, i) => engine.playNote(m, { instrument, when: when + i * 0.07, dur: 0.35, gain: g }));
  const at = when + (roll ? sorted.length * 0.07 + 0.12 : 0);
  sorted.forEach((m) => engine.playNote(m, { instrument, when: at, dur, gain: g }));
  return at + dur;
}
export function playNotes(engine, midis, { gap = 0.32, dur = 0.5, instrument = 'piano', gain = 0.45 } = {}) {
  ensureAudio(engine);
  midis.forEach((m, i) => engine.playNote(m, { instrument, when: i * gap, dur, gain }));
}

// Keys in circle-of-fifths order, sharps then flats, with enharmonic twins.
export const KEY_MENU = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
export const keyLabel = (id) => noteName(parseNote(id));

export function keyPicker(state, onChange, label = 'Key') {
  const wrap = el('label', 'key-picker');
  wrap.append(document.createTextNode(`${label} `));
  const sel = el('select');
  sel.setAttribute('aria-label', `${label}: choose a major key`);
  for (const id of KEY_MENU.filter((k) => KEY_IDS.includes(keyLabel(k)))) {
    const o = el('option', null, `${keyLabel(id)} major`);
    o.value = id;
    if (id === state.theory.key) o.selected = true;
    sel.appendChild(o);
  }
  sel.onchange = () => { state.theory.key = sel.value; onChange(sel.value); };
  wrap.appendChild(sel);
  return wrap;
}

export function readerToggle(state, onChange) {
  const wrap = el('label', 'reader-toggle');
  const box = el('input');
  box.type = 'checkbox';
  box.checked = state.theory.readsMusic;
  box.onchange = () => { state.theory.readsMusic = box.checked; onChange(box.checked); };
  wrap.append(box, document.createTextNode(' I read music — skip explanations'));
  return wrap;
}

// Hand out shards and building unlocks; announce them.
export function grant(ctx, { shards = 0, unlocks = [] }) {
  if (shards > 0) ctx.state.resources.shards += shards;
  for (const u of unlocks) {
    const item = BUILDABLES.find((b) => b.unlock === u) ?? buildableById(u);
    if (item) ctx.toast(`🔓 New for your Home Plot: ${item.emoji} ${item.name}`, 'good');
  }
  if (shards > 0 || unlocks.length) { ctx.onRewards?.(); ctx.save(); }
}

export const circleOrder = CIRCLE;
