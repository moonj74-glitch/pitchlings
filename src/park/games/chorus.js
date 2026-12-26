// Chorus of Echoes — decisions recorded in HANDOFF.md.
//  echo (Pentatonic): five pentatonic bells sing a short call; play it back.
//    A miss in the challenge reveals the first wrong note (assisted retry).
//  weave (Counterpoint): the chorus sings four notes up high; choose a low
//    bell for each beat so every pair sounds sweet and your line moves its
//    own way. Hear both lines together before you check.
import { el, button, esc, bellRow, BELL_COLORS, stamp, advanced, flash, instruct } from './kit.js';
import { PENTA, PENTA_NAMES, makeCall, compareEcho, checkWeave, intervalClass, solveWeave } from './logic.js';

const HIGH = 72; // C5: the chorus's upper line
const LOW = 60;  // C4: the player's bells in the weave
const bellMidi = (i, base) => base + PENTA[i];

function echoRound(stage, r) {
  const { engine } = r;
  const call = makeCall(r.level, r.rng);
  r.probe({ answer: call });
  const showLights = r.practice || r.level < 3;
  let answer = [];
  let ready = false;
  let tries = 0;
  let assisted = false;
  const maxTries = r.practice ? 3 : 2;

  instruct(stage, `Listen, then <b>play the ${call.length} notes back</b>.`,
    showLights ? 'The bells light up as the chorus sings. Tap the same bells in the same order.' : 'This level: listen only — the bells do not light up.');
  const contour = el('div', 'echo-contour', '');
  const row = bellRow(PENTA.map((_, i) => bellMidi(i, HIGH)), { labels: PENTA_NAMES, colors: BELL_COLORS, onTap: (i, b) => tap(i, b), cls: 'penta' });
  const slots = el('div', 'echo-slots', call.map(() => '<span class="slot"></span>').join(''));
  const play = button('▶ Hear the call', 'play-btn');
  const undo = button('↩ Undo', 'ch-btn');
  const check = button('✔ Check my echo', 'ch-btn primary');
  undo.disabled = true; check.disabled = true;
  const actions = el('div', 'ch-actions');
  actions.append(undo, check);
  stage.append(play, row, slots, contour, actions);
  const bells = [...row.children];
  bells.forEach((b) => { b.disabled = true; });

  const drawSlots = () => {
    [...slots.children].forEach((s, i) => {
      s.textContent = answer[i] != null ? PENTA_NAMES[answer[i]] : '';
      s.style.setProperty('--bell', answer[i] != null ? BELL_COLORS[answer[i]] : 'transparent');
    });
    undo.disabled = !answer.length;
    check.disabled = answer.length !== call.length;
  };
  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const s = stamp(engine);
    bells.forEach((b) => { b.disabled = true; });
    call.forEach((n, i) => {
      engine.playNote(bellMidi(n, HIGH), { instrument: 'bell', when: 0.1 + i * 0.55, dur: 0.5, gain: 0.5 });
      if (showLights) r.scope.later(() => flash(bells[n], 'lit', 380), 100 + i * 550);
    });
    play.disabled = true;
    r.scope.later(() => {
      if (!advanced(engine, s, 0.1 + call.length * 0.55)) { r.feedback('Sound did not play. Tap Hear the call again. Nothing was scored.'); play.disabled = false; return; }
      ready = true;
      bells.forEach((b) => { b.disabled = false; });
      play.disabled = false;
      play.textContent = '🔁 Hear the call again';
    }, 200 + call.length * 550);
  };
  function tap(i, b) {
    if (!ready || answer.length >= call.length) return;
    engine.playNote(bellMidi(i, HIGH), { instrument: 'bell', dur: 0.5, gain: 0.5 });
    flash(b, 'lit', 200);
    answer.push(i);
    drawSlots();
  }
  undo.onclick = () => { answer.pop(); drawSlots(); };
  check.onclick = () => {
    tries++;
    const res = compareEcho(call, answer);
    [...slots.children].forEach((s, i) => s.className = `slot ${res.per[i] ? 'good' : 'bad'}`);
    contour.innerHTML = contourSvg(call, answer);
    const listen = [
      { label: '🔊 The call', play: () => call.forEach((n, i) => engine.playNote(bellMidi(n, HIGH), { instrument: 'bell', when: i * 0.55, dur: 0.5, gain: 0.5 })) },
      { label: '🔊 Your echo', play: () => answer.forEach((n, i) => engine.playNote(bellMidi(n, HIGH), { instrument: 'bell', when: i * 0.55, dur: 0.5, gain: 0.5 })) },
    ];
    if (res.ok) { r.done({ ok: true, assisted, title: 'A perfect echo!', detail: `${esc(call.map((n) => PENTA_NAMES[n]).join(' – '))}. Five-note bells always sound sweet together.`, listen }); return; }
    if (tries >= maxTries) { r.done({ ok: false, title: 'Close — compare the shapes', detail: `The call was ${esc(call.map((n) => PENTA_NAMES[n]).join(' – '))}. The line shows how it moved up and down.`, listen }); return; }
    assisted = true;
    const k = res.firstWrong;
    answer = answer.slice(0, k);
    drawSlots();
    r.feedback(`🧭 The first ${k} note${k === 1 ? ' was' : 's were'} right. Note ${k + 1} was “${PENTA_NAMES[call[k]]}”. Carry on from there.`, 'hint');
    flash(bells[call[k]], 'lit', 900);
  };
}

function contourSvg(call, answer) {
  const w = 40 * Math.max(call.length, 1) + 20;
  const pts = (seq) => seq.map((n, i) => `${20 + i * 40},${70 - n * 13}`).join(' ');
  return `<svg viewBox="0 0 ${w} 80" aria-label="The call's shape and your echo's shape">
    <polyline points="${pts(call)}" class="ct-call"/>${call.map((n, i) => `<circle cx="${20 + i * 40}" cy="${70 - n * 13}" r="6" class="ct-call-dot"/>`).join('')}
    <polyline points="${pts(answer)}" class="ct-you"/>${answer.map((n, i) => `<circle cx="${20 + i * 40}" cy="${70 - n * 13}" r="4" class="ct-you-dot"/>`).join('')}</svg>
    <div class="ct-key"><span class="k-call">— the call</span><span class="k-you">— your echo</span></div>`;
}

function weaveRound(stage, r) {
  const { engine } = r;
  // An upper line of four chorus notes that moves (so contrary motion is possible).
  const shapes = [[2, 1, 3, 4], [4, 3, 2, 3], [0, 1, 2, 1], [3, 4, 2, 1], [1, 2, 4, 3]];
  const upper = shapes[Math.floor(r.rng() * shapes.length)].map((i) => bellMidi(i, HIGH));
  const lower = [null, null, null, null];
  r.probe({ answer: (solveWeave(upper, PENTA.map((p) => LOW + p), r.level) ?? []).map((m) => PENTA.indexOf(m - LOW)) });
  let tries = 0;
  let assisted = false;
  const maxTries = r.practice ? 4 : 2;

  instruct(stage, 'Pick a <b>low bell for each beat</b> that sounds sweet with the top line.',
    'The chorus sings the top line. Let your line go its own way: up when theirs goes down.');
  const grid = el('div', 'weave-grid');
  grid.style.setProperty('--cols', 4);
  const top = el('div', 'weave-top');
  upper.forEach((m, i) => top.appendChild(el('span', 'weave-up', `${PENTA_NAMES[PENTA.indexOf(m - HIGH)]}<small>beat ${i + 1}</small>`)));
  grid.appendChild(top);
  const cells = [];
  for (let row = 4; row >= 0; row--) {
    const line = el('div', 'weave-row');
    line.appendChild(el('span', 'weave-label', PENTA_NAMES[row]));
    for (let beat = 0; beat < 4; beat++) {
      const c = button('', 'weave-cell');
      c.style.setProperty('--bell', BELL_COLORS[row]);
      c.setAttribute('aria-label', `Beat ${beat + 1}: low ${PENTA_NAMES[row]}`);
      c.onclick = () => pickCell(beat, row);
      (cells[beat] ??= [])[row] = c;
      line.appendChild(c);
    }
    grid.appendChild(line);
  }
  const play = button('▶ Hear both lines', 'play-btn');
  const hint = button('💡 Fill one beat for me', 'ch-btn');
  const check = button('✔ Check my line', 'ch-btn primary');
  check.disabled = true;
  stage.append(grid, play, el('div', 'ch-actions'));
  stage.lastChild.append(hint, check);

  const playBoth = () => upper.forEach((m, i) => {
    engine.playNote(m, { instrument: 'flute', when: 0.1 + i * 0.7, dur: 0.65, gain: 0.36 });
    if (lower[i] != null) engine.playNote(lower[i], { instrument: 'pluck', when: 0.1 + i * 0.7, dur: 0.65, gain: 0.45 });
  });
  play.onclick = async () => { if (await r.audio(play)) { engine.stopAll(); playBoth(); } };
  async function pickCell(beat, row) {
    if (!r.scope.active) return;
    lower[beat] = lower[beat] === bellMidi(row, LOW) ? null : bellMidi(row, LOW);
    cells[beat].forEach((c, k) => c.classList.toggle('on', lower[beat] === bellMidi(k, LOW)));
    if (await r.audio()) {
      engine.stopAll();
      engine.playNote(upper[beat], { instrument: 'flute', dur: 0.7, gain: 0.34 });
      if (lower[beat] != null) engine.playNote(lower[beat], { instrument: 'pluck', dur: 0.7, gain: 0.45 });
    }
    check.disabled = lower.some((x) => x == null);
  }
  hint.onclick = () => {
    const beat = lower.findIndex((x, i) => x == null || !new Set([0, 3, 4, 7, 8, 9]).has(intervalClass(upper[i], x)));
    if (beat < 0) { r.feedback('Every beat already sounds sweet — check your line!'); return; }
    const bell = (...classes) => [0, 1, 2, 3, 4].find((k) => classes.includes(intervalClass(upper[beat], bellMidi(k, LOW))));
    // re has no third or sixth among the five bells; its fifth or octave is a sound choice too
    const good = bell(3, 4, 8, 9) ?? bell(7, 0);
    if (good == null) return;
    assisted = !r.practice;
    pickCell(beat, good);
    r.feedback(`🧭 Beat ${beat + 1}: low ${PENTA_NAMES[good]} makes ${{ 3: 'a sweet third', 4: 'a sweet third', 7: 'a clear fifth', 0: 'a clear octave' }[intervalClass(upper[beat], bellMidi(good, LOW))] ?? 'a sweet sixth'} with the chorus.`, 'hint');
  };
  const words = { empty: 'needs a bell', above: 'is not below the chorus', clash: 'clashes (a 2nd, 4th or 7th rub)', parallel: 'moves in parallel 5ths/octaves with the chorus', 'no-contrary': 'Your line never moves against theirs — try going down where they go up' };
  check.onclick = () => {
    tries++;
    const res = checkWeave(upper, lower, r.level);
    cells.forEach((col, i) => col.forEach((c) => c.classList.remove('good', 'bad')));
    res.per.forEach((ok, i) => { const k = PENTA.indexOf(lower[i] - LOW); if (k >= 0) cells[i][k].classList.add(ok ? 'good' : 'bad'); });
    const listen = [{ label: '🔊 Both lines', play: playBoth }];
    if (res.ok) { r.done({ ok: true, assisted, title: 'Two voices, woven!', detail: `Every beat sounds sweet and your line moved its own way ${res.contrary} time${res.contrary === 1 ? '' : 's'} — that is counterpoint.`, listen }); return; }
    const msg = res.problems.map((p) => (p.beat >= 0 ? `Beat ${p.beat + 1} ${words[p.kind]}` : words[p.kind])).join('. ');
    if (tries >= maxTries) { r.done({ ok: false, title: 'Not woven yet', detail: `${esc(msg)}.`, listen }); return; }
    assisted = true;
    r.feedback(`🧭 ${msg}. Change those and check again.`, 'hint');
  };
}

export default {
  rounds: 4,
  how: (variant) => (variant === 'weave'
    ? 'Choose a low bell under each beat of the chorus.'
    : 'Listen to the bells, then play the same notes back.'),
  round(stage, r) { (r.variant === 'weave' ? weaveRound : echoRound)(stage, r); },
};
