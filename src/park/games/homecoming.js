// Homecoming — decisions recorded in HANDOFF.md.
//  tonic (Tonic): a tune stops before its last note; try endings on the house
//    bells and choose the one that sounds finished — the home note.
//  changes: chords play; tap "Change!" each time the chord changes.
//  modulation (Modulation): a tune moves to a new key; tap when it changes,
//    then pick the new home note by trying each one.
//  picardy (Picardy Tortoise): tap a chord note to raise or lower it a half
//    step; make the ending bright (major) or keep it dark (minor).
import { el, button, esc, tapPad, heardAt, stamp, advanced, bellRow, BELL_COLORS, pick } from './kit.js';
import { homeTune, isHome, DEGREE_STEPS, changesRound, romanTriad, matchTimes, modulationRound, picardyChord, chordQuality, shiftNote, QUALITY_TEXT, noteName, midiOf } from './logic.js';
import { midiToName, PLAIN_NAMES } from '../../core/notes.js';

const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const nameOf = (midi) => KEY_NAMES[((midi % 12) + 12) % 12];

function tonicRound(stage, r) {
  const { engine } = r;
  const tune = homeTune(r.level, r.rng);
  r.probe({ answer: 0 });
  const labels = r.practice || r.level <= 1 ? ['1', '2', '3', '4', '5', '6', '7', '8'] : Array(8).fill('');
  let choice = null;
  let tries = 0;
  let assisted = false;
  let heard = false;
  const maxTries = r.practice ? 3 : 2;

  stage.appendChild(el('p', 'game-instr', 'The tune stops <b>before it gets home</b>. Tap the bells to try an ending — the tune replays with it. Pick the ending that sounds <b>finished</b>.'));
  const play = button('▶ Hear the tune', 'play-btn');
  const row = bellRow(DEGREE_STEPS.map((s) => tune.tonic + s), { labels, colors: BELL_COLORS, onTap: (i) => tryEnding(i), cls: 'home-bells' });
  const confirm = button('🏠 This one is home', 'ch-btn primary');
  confirm.disabled = true;
  stage.append(play, row, confirm);
  const bells = [...row.children];

  const playTune = (ending) => {
    engine.stopAll();
    tune.midis.forEach((m, i) => engine.playNote(m, { instrument: 'piano', when: 0.1 + i * 0.38, dur: 0.36, gain: 0.45 }));
    if (ending != null) engine.playNote(tune.tonic + DEGREE_STEPS[ending], { instrument: 'piano', when: 0.1 + tune.midis.length * 0.38, dur: 1.0, gain: 0.55 });
    return 0.1 + tune.midis.length * 0.38;
  };
  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    const s = stamp(engine);
    const t = playTune(null);
    play.disabled = true;
    r.scope.later(() => { play.disabled = false; play.textContent = '🔁 Hear it again'; if (advanced(engine, s, t - 0.3)) heard = true; else r.feedback('Sound did not play. Nothing was scored.'); }, t * 1000);
  };
  async function tryEnding(i) {
    if (!heard) { r.feedback('Hear the tune first.'); return; }
    if (!(await r.audio())) return;
    choice = i;
    bells.forEach((b, k) => b.classList.toggle('picked', k === i));
    playTune(i);
    confirm.disabled = false;
  }
  confirm.onclick = () => {
    if (choice == null) return;
    tries++;
    const listen = [{ label: '🔊 Ending at home', play: () => playTune(0) }];
    if (isHome(choice)) {
      bells[choice].classList.add('correct');
      r.done({ ok: true, assisted, title: `Home is ${nameOf(tune.tonic)}!`, detail: `That is the <b>tonic</b> — note 1 of the key${choice === 7 ? ' (an octave higher works too)' : ''}. Tunes feel finished when they land there.`, listen });
      return;
    }
    bells[choice].classList.add('wrong');
    if (tries >= maxTries) {
      bells[0].classList.add('correct');
      listen.push({ label: '🔊 Your ending', play: () => playTune(choice) });
      r.done({ ok: false, title: `Home was ${nameOf(tune.tonic)}`, detail: 'Your ending still sounds like it wants to move. The tonic (note 1) makes it rest.', listen });
      return;
    }
    assisted = true;
    r.feedback('🧭 Still sounds unfinished? Home is the note the tune feels pulled toward — try the lowest bell.', 'hint');
  };
}

function changesGame(stage, r) {
  const { engine } = r;
  const round = changesRound(r.level, r.rng);
  const tonic = 60;
  const bpm = r.level >= 3 ? 100 : 84;
  const beat = 60 / bpm;
  let taps = [];
  let expected = [];
  let listening = false;

  stage.appendChild(el('p', 'game-instr', `Chords play, one per beat-block. Tap <b>Change!</b> every time the <b>chord changes</b> (${round.changes.length} changes). Repeated chords are not changes.`));
  const strip = el('div', 'chord-strip', round.chords.map((c) => `<span class="cs-block">${r.practice ? esc(c) : ''}</span>`).join(''));
  const play = button('▶ Play the chords', 'play-btn');
  const pad = tapPad('🔄 Change!', { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => { if (listening) taps.push(t); } });
  pad.classList.add('hidden');
  stage.append(strip, play, pad);
  const blocks = [...strip.children];

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    taps = []; expected = [];
    const s = stamp(engine);
    round.chords.forEach((c, i) => {
      const when = 0.3 + i * beat;
      let at = 0;
      romanTriad(tonic, c).forEach((m) => { at = engine.playNote(m, { instrument: 'piano', when, dur: beat * 0.95, gain: 0.26 }); });
      engine.playNote(romanTriad(tonic, c)[0] - 12, { instrument: 'pluck', when, dur: beat * 0.9, gain: 0.35 });
      if (round.changes.includes(i)) expected.push(heardAt(engine, at));
      r.scope.later(() => { blocks.forEach((b, k) => b.classList.toggle('lit', k === i)); }, Math.max(0, heardAt(engine, at) - performance.now()));
    });
    r.probe({ taps: [...expected] });
    play.disabled = true;
    listening = true;
    pad.classList.remove('hidden');
    pad.focus({ preventScroll: true });
    const end = 0.3 + round.chords.length * beat;
    r.scope.later(() => {
      if (!advanced(engine, s, end - 0.4)) { listening = false; r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; return; }
      finish();
    }, (end + 0.6) * 1000);
  };
  function finish() {
    if (!listening) return;
    listening = false;
    blocks.forEach((b, i) => { b.classList.remove('lit'); b.textContent = round.chords[i]; b.classList.toggle('change', round.changes.includes(i)); });
    if (!taps.length) { r.feedback('No taps — play again and tap when the chord changes. Nothing was scored.'); play.disabled = false; return; }
    const m = matchTimes(expected, taps, { tol: Math.min(260, beat * 1000 * 0.45) });
    const ok = m.hits >= expected.length - (r.level <= 1 ? 1 : 0) && m.extra <= 1;
    r.done({ ok, title: ok ? 'You heard every change!' : 'Some changes slipped by', detail: `${m.hits} of ${expected.length} changes caught${m.extra ? `, ${m.extra} extra tap${m.extra === 1 ? '' : 's'}` : ''}. The chords were ${esc(round.prog.join(' – '))}.`,
      listen: [{ label: '🔊 The progression', play: () => round.prog.forEach((c, i) => romanTriad(tonic, c).forEach((m2) => engine.playNote(m2, { instrument: 'piano', when: i * 0.8, dur: 0.75, gain: 0.26 }))) }] });
  }
}

function modulationGame(stage, r) {
  const { engine } = r;
  const round = modulationRound(r.level, r.rng);
  const step = 0.3;
  let tapAt = null;
  let changeHeard = 0;
  let listening = false;
  let phase = 'listen';
  let choice = null;
  let assisted = false;

  stage.appendChild(el('p', 'game-instr', 'The butterfly’s tune moves to a <b>new key</b> partway through. <b>Tap “Key change!”</b> the moment it lifts, then find the <b>new home note</b>.'));
  const play = button('▶ Play the tune', 'play-btn');
  const pad = tapPad('🦋 Key change!', { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => { if (listening && tapAt == null) { tapAt = t; pad.textContent = '✔ Tapped'; } } });
  pad.classList.add('hidden');
  const homes = el('div', 'mod-homes hidden');
  stage.append(play, pad, homes);

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    tapAt = null;
    const s = stamp(engine);
    round.notes.forEach((m, i) => {
      const at = engine.playNote(m, { instrument: 'flute', when: 0.3 + i * step, dur: step * 0.95, gain: 0.42 });
      if (i === round.changeAt) changeHeard = heardAt(engine, at);
    });
    // a soft drone of the current home under each half
    engine.playNote(round.from - 12, { instrument: 'voice', when: 0.3, dur: round.changeAt * step, gain: 0.12 });
    engine.playNote(round.to - 12, { instrument: 'voice', when: 0.3 + round.changeAt * step, dur: (round.notes.length - round.changeAt) * step, gain: 0.12 });
    r.probe({ tap: changeHeard, answer: ((round.to % 12) + 12) % 12 });
    play.disabled = true;
    listening = true;
    pad.classList.remove('hidden');
    pad.textContent = '🦋 Key change!';
    pad.focus({ preventScroll: true });
    const end = 0.3 + round.notes.length * step;
    r.scope.later(() => {
      listening = false;
      if (!advanced(engine, s, end - 0.4)) { r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; return; }
      if (tapAt == null) { r.feedback('No tap — play again and tap when the tune lifts into a new key. Nothing was scored.'); play.disabled = false; return; }
      pickHome();
    }, (end + 0.5) * 1000);
  };
  function pickHome() {
    phase = 'home';
    pad.classList.add('hidden');
    homes.classList.remove('hidden');
    homes.innerHTML = '<p class="game-instr">Now: which note is the <b>new home</b>? Try each — it plays the end of the tune landing there.</p>';
    const choices = [...new Set(round.choices)].sort(() => r.rng() - 0.5);
    const row = el('div', 'ch-actions');
    const btns = choices.map((m) => {
      const b = button(`🔔 ${nameOf(m)}`, 'ch-btn');
      b.onclick = async () => {
        if (!(await r.audio())) return;
        choice = m;
        btns.forEach((x) => x.classList.toggle('primary', x === b));
        engine.stopAll();
        round.notes.slice(-4).forEach((n, i) => engine.playNote(n, { instrument: 'flute', when: i * step, dur: step * 0.95, gain: 0.42 }));
        engine.playNote(m, { instrument: 'flute', when: 4 * step, dur: 0.9, gain: 0.5 });
        ok.disabled = false;
      };
      return b;
    });
    row.append(...btns);
    const ok = button('🏠 That’s the new home', 'ch-btn primary');
    ok.disabled = true;
    ok.onclick = () => judge();
    homes.append(row, ok);
  }
  function judge() {
    const errMs = Math.abs(tapAt - changeHeard);
    const timingOk = errMs <= 600 || (tapAt > changeHeard && tapAt - changeHeard <= 1300);
    const homeOk = (choice % 12) === (round.to % 12);
    r.done({ ok: timingOk && homeOk, assisted, title: timingOk && homeOk ? 'Key change caught!' : !timingOk ? 'The change came at a different moment' : 'That wasn’t the new home',
      detail: `The tune moved from ${esc(nameOf(round.from))} to <b>${esc(nameOf(round.to))}</b>. Your tap was ${(errMs / 1000).toFixed(1)} s ${tapAt < changeHeard ? 'before' : 'after'} the change.`,
      listen: [{ label: '🔊 The key change', play: () => round.notes.slice(round.changeAt - 4, round.changeAt + 8).forEach((n, i) => engine.playNote(n, { instrument: 'flute', when: i * step, dur: step * 0.95, gain: 0.42 })) }] });
  }
  void phase;
}

function picardyGame(stage, r) {
  const { engine } = r;
  const chord = picardyChord(r.level, r.rng);
  const wantBright = r.rng() < 0.7 || r.level <= 1;
  r.probe({ answer: wantBright ? 'raise-third' : 'keep' });
  let notes = chord.notes.map((n) => ({ ...n }));
  let tries = 0;
  let assisted = false;
  const maxTries = r.practice ? 4 : 2;
  const keyName = noteName(chord.root);

  stage.appendChild(el('p', 'game-instr', `A tune in <b>${esc(keyName)} minor</b> ends on this chord. ${wantBright
    ? 'Make the ending <b>bright</b> like a sunrise — a <b>Picardy third</b>.'
    : 'Keep the ending <b>dark</b> and minor.'} Tap a note’s ▲ or ▼ to move it a half step; every change replays the ending.`));
  const box = el('div', 'picardy');
  const play = button('▶ Hear the ending', 'play-btn');
  const quality = el('div', 'picardy-quality');
  const confirm = button(wantBright ? '🌅 That’s bright!' : '🌙 That’s dark', 'ch-btn primary');
  stage.append(play, box, quality, confirm);
  const roles = ['root (bottom)', 'middle note', 'top note'];

  const lead = () => {
    const root = midiOf(chord.root);
    return [[root + 5, root + 8, root + 12], [root + 7, root + 11, root + 14]]; // iv then V
  };
  const cadence = (final) => {
    engine.stopAll();
    lead().forEach((ch, i) => ch.forEach((m) => engine.playNote(m - 12, { instrument: 'piano', when: 0.1 + i * 0.8, dur: 0.75, gain: 0.24 })));
    final.forEach((n) => engine.playNote(midiOf(n), { instrument: 'piano', when: 1.7, dur: 1.6, gain: 0.3 }));
    engine.playNote(midiOf(final[0]) - 12, { instrument: 'pluck', when: 1.7, dur: 1.6, gain: 0.32 });
  };
  const render = () => {
    box.innerHTML = '';
    [...notes].reverse().forEach((n, ri) => {
      const i = notes.length - 1 - ri;
      const rowEl = el('div', 'pc-row');
      const down = button('▼', 'ch-btn pc-step'); down.setAttribute('aria-label', `Lower the ${roles[i]} a half step`);
      const up = button('▲', 'ch-btn pc-step'); up.setAttribute('aria-label', `Raise the ${roles[i]} a half step`);
      const label = el('span', `pc-note${i === 1 ? ' third' : ''}`, `<b>${esc(noteName(n))}</b><small>${roles[i]}</small>`);
      down.onclick = () => move(i, -1);
      up.onclick = () => move(i, +1);
      rowEl.append(down, label, up);
      box.appendChild(rowEl);
    });
    const q = chordQuality(notes[0], notes);
    quality.innerHTML = q ? `This chord is <b>${esc(noteName(notes[0]))} ${esc(QUALITY_TEXT[q] ?? q)}</b>` : 'That isn’t a common chord — try moving a different note.';
  };
  async function move(i, d) {
    const base = chord.notes[i];
    const next = shiftNote(notes[i], d);
    if (Math.abs(next.acc - base.acc) > 1) return;
    notes[i] = next;
    render();
    if (await r.audio()) cadence(notes);
  }
  play.onclick = async () => { if (await r.audio(play)) cadence(notes); };
  render();
  confirm.onclick = () => {
    tries++;
    const q = chordQuality(notes[0], notes);
    const want = wantBright ? 'maj' : 'min';
    const rootKept = notes[0].acc === chord.root.acc && notes[2].acc === chord.notes[2].acc;
    const ok = q === want && rootKept;
    const listen = [
      { label: '🔊 Minor ending', play: () => cadence(chord.notes) },
      { label: '🔊 Picardy (major) ending', play: () => cadence([chord.notes[0], shiftNote(chord.notes[1], 1), chord.notes[2]]) },
    ];
    if (ok) { r.done({ ok: true, assisted, title: wantBright ? 'Sunrise! A Picardy third.' : 'Dark and minor — just right.', detail: wantBright ? `Raising only the <b>third</b> (the middle note) to ${esc(noteName(shiftNote(chord.notes[1], 1)))} turns ${esc(keyName)} minor into ${esc(keyName)} major.` : 'The third stays low, so the ending stays minor.', listen }); return; }
    if (tries >= maxTries) { r.done({ ok: false, title: 'Not that ending', detail: `The ${wantBright ? 'bright' : 'dark'} ending moves only the third: ${esc(noteName(chord.notes[1]))} → ${esc(noteName(shiftNote(chord.notes[1], wantBright ? 1 : 0)))}.`, listen }); return; }
    assisted = true;
    r.feedback(`🧭 ${!rootKept ? 'Keep the root and top note where they started — only the middle note (the third) changes major and minor.' : wantBright ? 'Raise the middle note — the third.' : 'The middle note should stay low for minor.'}`, 'hint');
  };
}

export default {
  rounds: 4,
  how: (variant) => ({
    tonic: 'Try endings on the bells and choose the one that sounds finished — the tonic.',
    changes: 'Tap each time the chord changes. Repeats don’t count.',
    modulation: 'Tap when the tune lifts into a new key, then find its new home note.',
    picardy: 'Move one note of the final chord a half step to make the ending bright or dark.',
  })[variant] ?? '',
  round(stage, r) { ({ tonic: tonicRound, changes: changesGame, modulation: modulationGame, picardy: picardyGame })[r.variant](stage, r); },
};
