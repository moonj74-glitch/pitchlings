// 🏛️ Harmony Hall: the seven chords of a major key by Roman numeral, chord
// positions (inversions), and a progression builder with cadences.
import { parseNote, noteName, keySignature, midiOf } from '../../core/theory.js';
import { renderStaff } from '../../game/staff.js';
import {
  chordAt, positionText, caseReason, playbackMidis, cadenceOf, PRESETS, SUBSTITUTES, FUNCTION_TEXT, MAX_SLOTS, recordProgression,
} from '../../game/harmony.js';
import { createPiano } from '../piano.js';
import { el, button, playChord, keyPicker, readerToggle, grant } from './kit.js';

export function mountHall(body, ctx) {
  const { state, engine } = ctx;
  const th = state.theory;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const stopPlayback = () => { for (const t of timers) clearTimeout(t); timers.clear(); engine.stopAll?.(); };

  let sevenths = false;
  let selected = 0;
  let inversion = 0;
  let slots = []; // [{ degree, inversion }]
  let selectedSlot = null;
  const tonic = () => parseNote(th.key);
  const keyName = () => noteName(tonic());

  // ---------- layout ----------
  const top = el('div', 'ws-top');
  top.append(
    keyPicker(state, () => { stopPlayback(); renderAll(); ctx.save(); }, 'Key'),
    readerToggle(state, () => { renderAll(); ctx.save(); }),
  );
  const seven = el('section', 'hall-section');
  const sevenHead = el('div', 'hall-head');
  const sevenRow = el('div', 'hall-seven');
  const sevenInfo = el('div', 'hall-info');
  const ladder = el('div', 'staff-view');
  const positions = el('section', 'hall-section');
  const builder = el('section', 'hall-section');
  body.append(top, seven, positions, builder);
  seven.append(sevenHead, sevenRow, sevenInfo, ladder);

  const play = (ch, when = 0, dur = 1.1) => {
    const { bass, upper } = playbackMidis(ch);
    engine.playNote(bass, { instrument: 'piano', when, dur, gain: 0.3 });
    return playChord(engine, upper, { when, roll: false, dur });
  };

  // ---------- the seven chords ----------
  function renderSeven() {
    const k = keyName();
    sevenHead.innerHTML = '';
    sevenHead.append(
      el('h3', null, `The seven chords of ${k} major`),
      button(sevenths ? 'Triads' : 'Add 7ths', () => { sevenths = !sevenths; inversion = 0; renderAll(); }, 'ch-btn small'),
    );
    sevenRow.innerHTML = '';
    for (let d = 0; d < 7; d++) {
      const ch = chordAt(tonic(), d, { sevenths });
      const b = button(`<span class="hall-num">${ch.numeral}</span><span class="hall-sym">${ch.symbol}</span>`, () => {
        selected = d; inversion = 0; stopPlayback(); play(chordAt(tonic(), d, { sevenths })); renderAll();
      }, `hall-chord q-${ch.type}${d === selected ? ' on' : ''}`);
      b.setAttribute('aria-label', `${ch.numeral}: ${ch.symbol}, ${ch.function}`);
      sevenRow.append(b);
    }
    const ch = chordAt(tonic(), selected, { sevenths });
    sevenInfo.innerHTML = '';
    sevenInfo.append(el('div', 'hall-info-main', `<b>${ch.numeral}</b> = ${ch.symbol}: ${ch.spelled.map((n) => noteName(n)).join(' – ')} · <i>${ch.function}</i> (${FUNCTION_TEXT[ch.function]})`));
    if (!th.readsMusic) {
      sevenInfo.append(el('div', 'hall-why', sevenths
        ? 'Stacking one more third on every chord gives the seventh chords: maj7 on I and IV, 7 on V, minor 7 on ii, iii and vi, half-diminished (ø7) on vii.'
        : `Why ${/^[A-Z]/.test(ch.numeral) ? 'UPPERCASE' : 'lowercase'}? ${caseReason(chordAt(tonic(), selected))}. Uppercase = major, lowercase = minor, ° = diminished. The pattern I ii iii IV V vi vii° is the same in every major key.`));
    }
    ladder.innerHTML = renderStaff({
      keySig: keySignature(tonic()),
      chords: [0, 1, 2, 3, 4, 5, 6].map((d) => {
        const c = chordAt(tonic(), d, { sevenths });
        return { notes: c.notes, label: c.numeral, sub: c.symbol, cls: d === selected ? 'on' : '' };
      }),
      chordGap: 50,
      aria: `${k} major chords on the staff: ${[0, 1, 2, 3, 4, 5, 6].map((d) => chordAt(tonic(), d, { sevenths }).numeral).join(' ')}`,
    });
  }

  // ---------- positions / inversions ----------
  const posPiano = createPiano({ lo: 48, hi: 84, onPress: (m) => engine.playNote(m, { instrument: 'piano', dur: 0.6, gain: 0.45 }), ariaLabel: 'Keyboard showing the chord position' });
  function renderPositions() {
    const ch = chordAt(tonic(), selected, { sevenths, inversion });
    positions.innerHTML = '';
    positions.append(el('h3', null, `Positions of ${ch.symbol}`));
    const row = el('div', 'hall-inv');
    const count = sevenths ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const c = chordAt(tonic(), selected, { sevenths, inversion: i });
      const b = button(`${['Root', '1st', '2nd', '3rd'][i]}<br/><small>${c.figured} · ${c.slash}</small>`, () => { inversion = i; stopPlayback(); play(c); renderPositions(); }, `ws-quest${i === inversion ? ' on' : ''}`);
      b.setAttribute('aria-label', `${c.inversionName}: ${c.slash}`);
      row.append(b);
    }
    positions.append(row);
    const facts = el('div', 'hall-facts');
    const fact = (label, value, cls) => facts.append(el('div', `hall-fact ${cls}`, `<span>${label}</span><b>${value}</b>`));
    fact('Root (names the chord)', noteName(ch.root), 'root');
    fact('Bass (lowest note)', noteName(ch.bass), 'bass');
    fact('Position', ch.inversion ? `${ch.inversionName}: ${ch.bassTone} in the bass` : 'root position', '');
    fact(`Function in ${keyName()}`, ch.figured, '');
    positions.append(facts);
    if (!th.readsMusic) positions.append(el('div', 'hall-why', 'Inverting a chord moves which note is lowest. The root, the chord name and its Roman numeral stay the same; only the bass and the small figures (⁶, ⁶₄, ⁶₅…) change.'));
    const staff = el('div', 'staff-view');
    staff.innerHTML = renderStaff({
      keySig: keySignature(tonic()),
      chords: [{ notes: ch.notes, label: ch.slash, sub: ch.figured, classes: ch.notes.map((n, i) => (i === 0 ? 'bass' : (n.letter === ch.root.letter && n.acc === ch.root.acc ? 'root' : ''))) }],
      aria: positionText(ch, keyName()),
    });
    positions.append(staff);
    const { bass } = playbackMidis(ch);
    const marks = new Map([[bass, { cls: 'bass', label: noteName(ch.bass) }]]);
    ch.notes.forEach((n) => marks.set(midiOf(n), { cls: n.letter === ch.root.letter && n.acc === ch.root.acc ? 'root' : '', label: noteName(n) }));
    posPiano.mark(marks);
    positions.append(posPiano.el, button('▶ Play this position', () => { stopPlayback(); play(ch); }));
  }

  // ---------- progression builder ----------
  function renderBuilder() {
    builder.innerHTML = '';
    builder.append(el('h3', null, 'Build a progression'));
    const presets = el('div', 'hall-presets');
    for (const p of PRESETS) {
      const label = p.degrees.map((d) => chordAt(tonic(), d).numeral).join('–');
      const b = button(label, () => { slots = p.degrees.map((degree) => ({ degree, inversion: 0 })); selectedSlot = null; renderBuilder(); playProgression(); }, 'ws-quest');
      b.title = p.text;
      presets.append(b);
    }
    builder.append(presets);
    const palette = el('div', 'hall-palette');
    for (let d = 0; d < 7; d++) {
      const c = chordAt(tonic(), d);
      const b = button(c.numeral, () => {
        if (slots.length >= MAX_SLOTS) return;
        slots.push({ degree: d, inversion: 0 });
        stopPlayback(); play(c, 0, 0.8);
        renderBuilder();
      }, `hall-chord small q-${c.type}`);
      b.setAttribute('aria-label', `add ${c.numeral} (${c.symbol})`);
      palette.append(b);
    }
    builder.append(el('div', 'hall-sub', 'Tap a numeral to add it:'), palette);

    const row = el('div', 'hall-slots');
    if (!slots.length) row.append(el('div', 'hall-sub', 'Empty — tap numerals above, or pick a famous progression.'));
    slots.forEach((s, i) => {
      const c = chordAt(tonic(), s.degree, { inversion: s.inversion });
      const b = button(`<b>${c.figured}</b><small>${c.slash}</small>`, () => { selectedSlot = selectedSlot === i ? null : i; renderBuilder(); }, `hall-slot q-${c.type}${selectedSlot === i ? ' on' : ''}`);
      b.dataset.slot = String(i);
      row.append(b);
    });
    builder.append(row);

    if (selectedSlot != null && slots[selectedSlot]) {
      const s = slots[selectedSlot];
      const c = chordAt(tonic(), s.degree);
      const edit = el('div', 'hall-edit');
      edit.append(el('div', 'hall-sub', `Chord ${selectedSlot + 1}: ${c.numeral} (${c.symbol}) — ${c.function}`));
      edit.append(button('Next position ⟳', () => { s.inversion = (s.inversion + 1) % 3; stopPlayback(); play(chordAt(tonic(), s.degree, { inversion: s.inversion })); renderBuilder(); }));
      for (const sub of SUBSTITUTES[s.degree] ?? []) {
        const alt = chordAt(tonic(), sub);
        edit.append(button(`Swap for ${alt.numeral}`, () => { s.degree = sub; stopPlayback(); play(chordAt(tonic(), sub, { inversion: s.inversion })); renderBuilder(); }));
      }
      edit.append(button('Remove', () => { slots.splice(selectedSlot, 1); selectedSlot = null; renderBuilder(); }));
      if (!th.readsMusic) edit.append(el('div', 'hall-why', `Swaps keep the same job (${c.function}) and share two notes, so the progression still makes sense but changes colour.`));
      builder.append(edit);
    }

    const degrees = slots.map((s) => s.degree);
    const cad = cadenceOf(degrees);
    if (cad) builder.append(el('div', `hall-cadence c-${cad.id}`, `<b>${cad.name}</b>${th.readsMusic ? '' : ` — ${cad.text}`}`));
    const ctl = el('div', 'ws-controls');
    ctl.append(
      button('▶ Play progression', playProgression, 'ch-btn primary'),
      button('Undo last', () => { slots.pop(); selectedSlot = null; renderBuilder(); }),
      button('Clear', () => { slots = []; selectedSlot = null; stopPlayback(); renderBuilder(); }),
    );
    builder.append(ctl);
    if (slots.length) {
      const staff = el('div', 'staff-view');
      staff.innerHTML = renderStaff({
        keySig: keySignature(tonic()),
        chords: slots.map((s) => { const c = chordAt(tonic(), s.degree, { inversion: s.inversion }); return { notes: c.notes, label: c.figured, sub: c.slash }; }),
        chordGap: 60,
        aria: `Progression in ${keyName()} major: ${slots.map((s) => chordAt(tonic(), s.degree, { inversion: s.inversion }).figured).join(' ')}`,
      });
      builder.append(staff);
    }
  }

  function playProgression() {
    if (!slots.length) return;
    stopPlayback();
    const beat = 0.85;
    slots.forEach((s, i) => {
      play(chordAt(tonic(), s.degree, { inversion: s.inversion }), i * beat, beat * 0.95);
      later(() => {
        builder.querySelectorAll('.hall-slot').forEach((b) => b.classList.toggle('playing', b.dataset.slot === String(i)));
        builder.querySelectorAll('.staff-chord').forEach((g) => g.classList.toggle('on', g.dataset.chord === String(i)));
      }, i * beat * 1000);
    });
    later(() => {
      builder.querySelectorAll('.hall-slot.playing').forEach((b) => b.classList.remove('playing'));
      const earned = recordProgression(th, slots.map((s) => s.degree));
      if (earned.counted) {
        grant(ctx, earned);
        if (earned.shards) ctx.toast(`🎼 ${earned.cadence.name}! +${earned.shards} ⭐`, 'good');
        ctx.save();
      }
    }, slots.length * beat * 1000 + 300);
  }

  function renderAll() { renderSeven(); renderPositions(); renderBuilder(); }
  renderAll();
  return () => stopPlayback();
}
