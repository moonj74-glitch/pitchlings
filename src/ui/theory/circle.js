// 🔭 Circle of Fifths: pick a key and see (and hear) its scale, key
// signature, relative minor, neighbours, I/IV/V and diatonic chords. The
// selected key is shared, so the Chord Workshop and Harmony Hall open in it.
import {
  parseNote, noteName, majorScale, keySignature, keySignatureText, relativeMinor, midiOf, diatonicChords, buildChord,
} from '../../core/theory.js';
import { renderStaff } from '../../game/staff.js';
import { circleLayout, keyIdAt, relationTo, recordKeyVisit } from '../../game/circle.js';
import { chordAt, playbackMidis } from '../../game/harmony.js';
import { createPiano } from '../piano.js';
import { el, button, playChord, playNotes, readerToggle, grant } from './kit.js';

const noteToId = (n) => `${'CDEFGAB'[n.letter]}${n.acc > 0 ? '#' : n.acc < 0 ? 'b' : ''}`;

export function mountCircle(body, ctx) {
  const { state, engine } = ctx;
  const th = state.theory;
  const timers = new Set();
  const stopPlayback = () => { for (const t of timers) clearTimeout(t); timers.clear(); engine.stopAll?.(); };

  const top = el('div', 'ws-top');
  top.append(el('div', 'hall-sub', 'Tap a key on the circle. Clockwise adds a sharp; counter-clockwise adds a flat.'), readerToggle(state, () => { render(); ctx.save(); }));
  const wheel = el('div', 'cof');
  const info = el('div', 'cof-info');
  body.append(top, wheel, info);
  const piano = createPiano({ lo: 60, hi: 84, onPress: (m) => engine.playNote(m, { instrument: 'piano', dur: 0.6, gain: 0.45 }), ariaLabel: 'Keyboard showing the major scale' });

  const tonic = () => parseNote(th.key);
  const keyName = () => noteName(tonic());

  function select(id, { sound = true } = {}) {
    th.key = id;
    const earned = recordKeyVisit(th, id);
    grant(ctx, earned);
    ctx.save();
    stopPlayback();
    render();
    if (sound) playScale();
  }

  function playScale() {
    const t = { ...tonic(), octave: 4 };
    const scale = [...majorScale(t), { ...t, octave: 5 }].map(midiOf);
    playNotes(engine, scale, { gap: 0.22, dur: 0.35 });
  }
  const play = (ch, when = 0, dur = 1) => {
    const { bass, upper } = playbackMidis(ch);
    engine.playNote(bass, { instrument: 'piano', when, dur, gain: 0.3 });
    playChord(engine, upper, { when, roll: false, dur });
  };

  function renderWheel() {
    const L = circleLayout(th.key);
    wheel.innerHTML = '';
    // Rings and the diatonic wedge (I/IV/V outer, ii/iii/vi inner).
    const sel = L.find((p) => p.selected).index;
    const ang = (k) => ((k * 30 - 90) * Math.PI) / 180;
    const pt = (k, r) => `${(50 + r * Math.cos(ang(k))).toFixed(2)} ${(50 + r * Math.sin(ang(k))).toFixed(2)}`;
    const wedge = `M ${pt(sel - 1.5, 47)} A 47 47 0 0 1 ${pt(sel + 1.5, 47)} L ${pt(sel + 1.5, 20)} A 20 20 0 0 0 ${pt(sel - 1.5, 20)} Z`;
    wheel.innerHTML = `<svg class="cof-rings" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="33"/><circle cx="50" cy="50" r="20"/>
      <path class="cof-wedge" d="${wedge}"/></svg>`;
    for (const p of L) {
      const a = ang(p.index);
      const place = (b, r) => { b.style.left = `${50 + r * Math.cos(a)}%`; b.style.top = `${50 + r * Math.sin(a)}%`; };
      const usesAlt = p.selected && th.key.length === 2 && p.majorAlt && noteName(parseNote(th.key)) === p.majorAlt;
      const label = p.majorAlt ? `${usesAlt ? p.majorAlt : p.major}<small>${usesAlt ? p.major : p.majorAlt}</small>` : p.major;
      const outer = button(label, () => select(keyIdAt(p.index, p.selected ? !usesAlt : p.altKey)), `cof-key outer${p.selected ? ' sel' : ''}${p.outerRole ? ` role-${p.outerRole}` : ''}`);
      outer.setAttribute('aria-label', `${p.major} major${p.majorAlt ? ` (or ${p.majorAlt} major)` : ''}${p.outerRole ? `, ${p.outerRole} of ${keyName()}` : ''}`);
      if (p.outerRole) outer.dataset.role = p.outerRole;
      place(outer, 40);
      const inner = button(p.minorLabel, () => playChord(engine, buildChord({ ...parseNote(p.minorLabel.replace(/m$/, '')), octave: 4 }, 'min').map(midiOf)), `cof-key inner${p.innerRole ? ` role-${p.innerRole}` : ''}`);
      inner.setAttribute('aria-label', `${p.minorLabel.replace(/m$/, '')} minor${p.innerRole ? `, ${p.innerRole} of ${keyName()}` : ''}: tap to hear`);
      if (p.innerRole) inner.dataset.role = p.innerRole;
      place(inner, 26.5);
      wheel.append(outer, inner);
    }
    const centre = el('div', 'cof-centre', `<b>${keyName()}</b><small>major</small>`);
    wheel.append(centre);
  }

  function renderInfo() {
    const k = keyName();
    const sig = keySignature(tonic());
    const scale = majorScale({ ...tonic(), octave: 4 });
    const rel = relativeMinor(tonic());
    const L = circleLayout(th.key);
    const sel = L.find((p) => p.selected).index;
    info.innerHTML = '';
    info.append(el('h3', null, `${k} major · ${keySignatureText(sig)}`));
    const staff = el('div', 'staff-view');
    staff.innerHTML = renderStaff({
      keySig: sig,
      chords: [...scale, { ...scale[0], octave: 5 }].map((n, i) => ({ notes: [n], label: i === 0 || i === 7 ? noteName(n) : '', sub: String(i % 7 + 1) })),
      chordGap: 36,
      aria: `${k} major scale with its key signature: ${scale.map((n) => noteName(n)).join(' ')}`,
    });
    info.append(staff);
    piano.mark(new Map([...scale, { ...scale[0], octave: 5 }].map((n, i) => [midiOf(n), { cls: i === 0 || i === 7 ? 'root' : '', label: noteName(n) }])));
    info.append(piano.el, button('▶ Play the scale', () => { stopPlayback(); playScale(); }));

    const rels = el('div', 'cof-rels');
    const row = (title, value, actions = []) => {
      const r = el('div', 'cof-rel');
      r.append(el('div', 'cof-rel-text', `<span>${title}</span><b>${value}</b>`));
      for (const a of actions) r.append(a);
      rels.append(r);
    };
    const relCh = { ...rel, octave: rel.letter >= 5 ? 3 : 4 };
    row('Relative minor (same key signature)', `${noteName(rel)} minor`, [button('▶', () => playChord(engine, buildChord(relCh, 'min').map(midiOf)), 'ws-op')]);
    // Neighbour keys spelled from this key's scale (F♯ → C♯, G♭ → D♭); if that
    // spelling would be a theoretical key (G♯ major), use the circle's name.
    const neighbour = (n, idx) => (keySignature(n) ? noteToId(n) : keyIdAt(idx));
    const dom = neighbour(majorScale(tonic())[4], sel + 1);
    const sub = neighbour(majorScale(tonic())[3], sel - 1);
    row('Dominant key (V) · clockwise', `${noteName(parseNote(dom))} major`, [button('Go ➜', () => select(dom), 'ws-op')]);
    row('Subdominant key (IV) · counter-clockwise', `${noteName(parseNote(sub))} major`, [button('Go ➜', () => select(sub), 'ws-op')]);
    row('Tonic · subdominant · dominant', `${[0, 3, 4].map((d) => chordAt(tonic(), d).symbol).join(' · ')}`, [button('▶ I–IV–V–I', () => {
      stopPlayback();
      [0, 3, 4, 0].forEach((d, i) => play(chordAt(tonic(), d), i * 0.8, 0.75));
    }, 'ws-op wide')]);
    info.append(rels);
    if (!th.readsMusic) {
      info.append(el('div', 'hall-why', `Moving one step clockwise raises the 4th note of the scale by a half step, which adds one sharp (or removes a flat). That is why neighbours sound closely related. The shaded wedge holds the six major and minor chords of ${k}: I, IV and V outside, ii, iii and vi inside. The key opposite ${k} is ${relationTo(th.key, (sel + 6) % 12)}.`));
    }

    const chords = el('div', 'hall-seven');
    for (const c of diatonicChords(tonic())) {
      const b = button(`<span class="hall-num">${c.numeral}</span><span class="hall-sym">${c.symbol}</span>`, () => play(chordAt(tonic(), c.degree)), `hall-chord q-${c.type}`);
      b.setAttribute('aria-label', `${c.numeral}: ${c.symbol}`);
      chords.append(b);
    }
    info.append(el('div', 'hall-sub', `The seven chords of ${k} major:`), chords);

    const links = el('div', 'ws-controls');
    links.append(
      button(`🎹 Build chords on ${k}`, () => ctx.open?.('workshop'), 'ch-btn primary'),
      button(`🏛️ Roman numerals in ${k}`, () => ctx.open?.('hall'), 'ch-btn'),
    );
    info.append(links);
    const found = th.keysVisited.length;
    info.append(el('div', 'hall-sub', `Keys explored: ${found}${th.unlocks.includes('fifths-lantern') ? ' · 🏮 Fifths Lantern unlocked' : ` · explore ${Math.max(0, 6 - found)} more to unlock the 🏮 Fifths Lantern`}`));
  }

  function render() { renderWheel(); renderInfo(); }
  select(th.key, { sound: false });
  return () => stopPlayback();
}
