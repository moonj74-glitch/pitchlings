// 🎹 Chord Workshop: change the actual notes of a chord and hear what it
// becomes. Every edit plays at once, renames the chord, marks exactly what
// changed on the keyboard and the staff, and can complete a transformation.
// A "wrong" edit is just another chord to hear and compare.
import { parseNote, midiOf, noteName, CHORD_TYPES, chordSymbol } from '../../core/theory.js';
import { renderStaff } from '../../game/staff.js';
import {
  startChord, nudge, removeTone, toggleMidi, describe, diffChords, changeText, QUESTS, TIERS, tierOpen,
  recordResult, chordMidis, chordNotes,
} from '../../game/workshop.js';
import { createPiano } from '../piano.js';
import { el, button, playChord, keyPicker, readerToggle, grant } from './kit.js';

export function mountWorkshop(body, ctx) {
  const { state, engine } = ctx;
  const th = state.theory;
  let quest = null;
  let start, chord, history, lastType, solved;

  const rootNote = () => ({ ...parseNote(th.key), octave: 4 });
  const firstOpenQuest = () => QUESTS.find((q) => !th.quests[q.id] && tierOpen(q.tier, th)) ?? null;

  // ---------- layout ----------
  const top = el('div', 'ws-top');
  const questBar = el('div', 'ws-quests');
  const card = el('div', 'ws-card');
  const goal = el('div', 'ws-goal');
  const hint = el('div', 'ws-hint');
  const nameEl = el('div', 'ws-name');
  nameEl.setAttribute('aria-live', 'polite');
  const tiles = el('div', 'ws-tiles');
  const staffBox = el('div', 'staff-view');
  const piano = createPiano({ lo: 60, hi: 83, onPress: pressKey, ariaLabel: 'Keyboard: tap a key to add or remove that note' });
  const controls = el('div', 'ws-controls');
  const result = el('div', 'ws-result');
  result.setAttribute('aria-live', 'polite');
  const book = el('div', 'ws-book');
  card.append(goal, hint, nameEl, tiles, staffBox, piano.el, controls, result);
  body.append(top, questBar, card, book);

  top.append(
    keyPicker(state, () => { load(quest); ctx.save(); }, 'Root / key'),
    readerToggle(state, () => { renderQuests(); render(); ctx.save(); }),
  );
  controls.append(
    button('▶ Play', () => playChord(engine, chordMidis(chord))),
    button('⇄ Start vs now', () => {
      const t = playChord(engine, chordMidis(start), { roll: false, dur: 1 });
      playChord(engine, chordMidis(chord), { when: t + 0.2, roll: false, dur: 1.2 });
    }),
    button('↺ Undo', () => { if (history.length) { chord = history.pop(); afterEdit(false); } }),
    button('⟲ Reset', () => load(quest)),
    button('💡 Show me where', showHint),
  );

  // ---------- quests ----------
  function renderQuests() {
    questBar.innerHTML = '';
    for (const tier of [1, 2, 3, 4]) {
      const open = tierOpen(tier, th);
      const group = el('div', 'ws-tier');
      group.appendChild(el('div', 'ws-tier-name', `${open ? '' : '🔒 '}${TIERS[tier]}`));
      for (const q of QUESTS.filter((x) => x.tier === tier)) {
        const root = parseNote(th.key);
        const label = `${chordSymbol(root, q.from)} → ${chordSymbol(root, q.to)}`;
        const b = button(`${th.quests[q.id] ? '✓ ' : ''}${label}`, () => load(q), `ws-quest${quest?.id === q.id ? ' on' : ''}${th.quests[q.id] ? ' done' : ''}`);
        b.disabled = !open;
        b.setAttribute('aria-label', `${CHORD_TYPES[q.from].name} to ${CHORD_TYPES[q.to].name}${th.quests[q.id] ? ', done' : ''}${open ? '' : ', locked'}`);
        group.appendChild(b);
      }
      questBar.appendChild(group);
    }
    const free = button('🆓 Free build', () => load(null), `ws-quest${quest ? '' : ' on'}`);
    questBar.appendChild(free);
    if (!th.readsMusic && !tierOpen(2, th)) questBar.appendChild(el('div', 'ws-tier-note', 'Finish two in a row to open the next one — or tick “I read music” to open everything.'));
  }

  function load(q) {
    quest = q;
    const root = rootNote();
    start = startChord(root, q ? q.from : 'maj');
    chord = start;
    history = [];
    solved = false;
    lastType = describe(chord).type;
    result.innerHTML = '';
    renderQuests();
    render();
    playChord(engine, chordMidis(chord));
  }

  // ---------- edits ----------
  function apply(res) {
    if (!res.ok) { if (res.reason) say(res.reason); return; }
    history.push(chord);
    chord = res.chord;
    afterEdit(true);
  }
  function pressKey(midi) { piano.flash(midi); apply(toggleMidi(chord, midi)); }

  function afterEdit(play) {
    if (play) playChord(engine, chordMidis(chord), { roll: false, dur: 1.1 });
    const d = describe(chord);
    render();
    const changes = diffChords(start, chord).map((c) => changeText(c, chord.root));
    const changed = changes.length ? `You ${changes.join(', ')}.` : 'Back where you started.';
    if (d.type && d.type !== lastType) {
      const earned = recordResult(th, solved ? null : quest, d.type);
      grant(ctx, earned);
      if (quest && earned.questDone) {
        solved = true;
        success(d, changed, earned);
      } else if (quest && d.type === quest.to) {
        success(d, changed, earned);
      } else {
        result.innerHTML = '';
        result.append(el('div', 'ws-discovery', `🎵 <b>${d.name}</b> (${d.symbol}). ${changed}${earned.newChord ? ' New in your Chord Book! +2 ⭐' : ''}`));
        if (quest && !solved) result.append(el('div', 'ws-nudge', `Goal is still ${chordSymbol(chord.root, quest.to)}. Use ⇄ to compare, or keep exploring.`));
      }
      ctx.save();
    } else if (!d.type) {
      result.innerHTML = '';
      result.append(el('div', 'ws-discovery', `🤔 Not a chord with a common name. ${changed} Listen to how it rubs, then try ↺ Undo or another note.`));
    } else if (!play) {
      result.innerHTML = '';
    }
    lastType = d.type;
    renderBook();
  }

  function success(d, changed, earned) {
    result.innerHTML = '';
    const panel = el('div', 'verdict good');
    panel.append(
      el('div', 'verdict-title', `✅ ${d.name}!`),
      el('div', 'verdict-detail', changed),
    );
    if (!th.readsMusic) panel.append(el('div', 'verdict-detail ws-explain', quest.explain));
    if (earned.questDone) panel.append(el('div', 'verdict-badge', `+${earned.shards} ⭐${earned.unlocks.length ? ' · new building unlocked 🔓' : ''}`));
    const next = firstOpenQuest();
    const row = el('div', 'verdict-listen');
    row.append(button('⇄ Hear start vs now', () => {
      const t = playChord(engine, chordMidis(start), { roll: false, dur: 1 });
      playChord(engine, chordMidis(chord), { when: t + 0.2, roll: false, dur: 1.2 });
    }));
    if (next && next.id !== quest.id) row.append(button(`Next: ${chordSymbol(chord.root, next.from)} → ${chordSymbol(chord.root, next.to)} ▶`, () => load(next), 'ch-btn primary'));
    panel.append(row);
    result.append(panel);
    renderQuests();
  }

  function showHint() {
    if (!quest) { say('Free build: tap keys to add notes, or use ▲ ▼ ✕ on a note.'); return; }
    const goalNotes = chordNotes(startChord(chord.root, quest.to)).map(midiOf);
    const now = chordMidis(chord);
    const wrong = chord.tones.filter((t) => !goalNotes.includes(midiOf(t.note)));
    const missing = goalNotes.filter((m) => !now.includes(m));
    tiles.querySelectorAll('.ws-tile').forEach((t) => t.classList.toggle('hint', wrong.some((w) => w.id === t.dataset.id)));
    for (const m of missing) piano.keys.get(m)?.classList.add('hint');
    say(wrong.length ? 'The glowing note is the one to change.' : missing.length ? 'Add the glowing key.' : 'You are there — listen!');
  }

  function say(text) { result.innerHTML = ''; result.append(el('div', 'ws-nudge', text)); }

  // ---------- drawing ----------
  function render() {
    const d = describe(chord);
    const root = chord.root;
    goal.textContent = quest
      ? `${chordSymbol(root, quest.from)} → ${chordSymbol(root, quest.to)}: turn ${CHORD_TYPES[quest.from].name} into ${CHORD_TYPES[quest.to].name}`
      : 'Free build: change any note and hear what you make';
    hint.textContent = quest && !th.readsMusic ? `💡 ${quest.hint}` : '';
    hint.classList.toggle('hidden', !hint.textContent);
    nameEl.innerHTML = d.type ? `${d.name} <span class="ws-symbol">${d.symbol}</span>` : 'unnamed sound <span class="ws-symbol">?</span>';
    const changes = new Map(diffChords(start, chord).map((c) => [c.id, c.kind]));
    tiles.innerHTML = '';
    for (const t of d.tones) {
      const kind = changes.get(t.id);
      const tile = el('div', `ws-tile${t.id === 'root' ? ' root' : ''}${kind ? ` ${kind}` : ''}`);
      tile.dataset.id = t.id;
      tile.append(el('div', 'ws-tile-note', t.label), el('div', 'ws-tile-role', t.role));
      if (t.id !== 'root') {
        const ops = el('div', 'ws-tile-ops');
        const up = button('▲', () => apply(nudge(chord, t.id, 1)), 'ws-op');
        up.setAttribute('aria-label', `raise ${t.label} a half step`);
        const dn = button('▼', () => apply(nudge(chord, t.id, -1)), 'ws-op');
        dn.setAttribute('aria-label', `lower ${t.label} a half step`);
        const rm = button('✕', () => apply(removeTone(chord, t.id)), 'ws-op');
        rm.setAttribute('aria-label', `remove ${t.label}`);
        ops.append(up, dn, rm);
        tile.append(ops);
      }
      tiles.append(tile);
    }
    for (const r of diffChords(start, chord).filter((c) => c.kind === 'removed')) {
      const ghost = el('div', 'ws-tile removed', `<div class="ws-tile-note">${noteName(r.from)}</div><div class="ws-tile-role">removed</div>`);
      tiles.append(ghost);
    }
    const startD = describe(start);
    const cls = (c) => c.tones.map((t) => (t.id === 'root' ? 'root' : changes.get(t.id) ?? ''));
    staffBox.innerHTML = renderStaff({
      chords: [
        { notes: chordNotes(start), label: startD.symbol ?? '?', sub: 'start', classes: start.tones.map((t) => (t.id === 'root' ? 'root' : changes.has(t.id) ? 'was' : '')) },
        { notes: chordNotes(chord), label: d.symbol ?? '?', sub: 'now', classes: cls(chord) },
      ],
      chordGap: 92,
      aria: `Staff: start ${startD.name ?? ''}, now ${d.name ?? 'unnamed'}: ${d.tones.map((t) => t.label).join(' ')}`,
    });
    const marks = new Map();
    for (const t of chord.tones) {
      const kind = t.id === 'root' ? 'root' : changes.get(t.id) ?? '';
      marks.set(midiOf(t.note), { cls: kind, label: noteName(t.note) });
    }
    piano.mark(marks);
  }

  function renderBook() {
    const found = Object.keys(th.chordsFound);
    book.innerHTML = '';
    book.append(el('div', 'ws-book-title', `📗 Chord Book: ${found.length}/${Object.keys(CHORD_TYPES).length} chord types found`));
    const row = el('div', 'ws-book-row');
    for (const [k, t] of Object.entries(CHORD_TYPES)) {
      const chip = el('span', `ws-book-chip${th.chordsFound[k] ? ' found' : ''}`, th.chordsFound[k] ? t.name : '?');
      chip.title = th.chordsFound[k] ? t.name : 'not found yet';
      row.append(chip);
    }
    book.append(row);
  }

  load(firstOpenQuest());
  renderBook();
  return () => { engine.stopAll?.(); };
}

