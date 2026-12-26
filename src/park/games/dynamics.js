// Dynamics Stage — decisions recorded in HANDOFF.md.
//  swell (Crescendo): a note sounds for six seconds while you move the fader;
//    the sound follows your hand. Match the marking (p < f, f > p …). The
//    curve is drawn in practice and at level 1; later only the symbols.
//  articulate: play the row of notes on the big pad — a quick tap for a
//    staccato dot, a press-and-hold for a legato line. You hear how long you hold.
import { el, button, esc, tapPad, instruct } from './kit.js';
import { swellFor, scoreSwell, articulationRow, judgeArticulation, STACCATO_MAX, LEGATO_MIN } from './logic.js';
import { midiToFreq } from '../../core/notes.js';

const SECONDS = 6;

function swellRound(stage, r) {
  const { engine } = r;
  const swell = swellFor(r.level, r.rng);
  const showCurve = r.practice || r.level <= 1;
  r.probe({ at: swell.at, seconds: SECONDS });
  let tone = null;
  let samples = [];
  let value = 0.4;
  let running = false;

  instruct(stage, `Follow <b class="dyn-mark">${esc(swell.text)}</b> — ${esc(swell.name)}.`,
    'Press <b>Start</b>, then move the fader up for louder and down for softer while the playhead moves.');
  const wrap = el('div', 'dyn-stage');
  const lane = el('div', 'dyn-lane');
  lane.innerHTML = `<svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">
    ${showCurve ? `<polyline class="dyn-target" points="${Array.from({ length: 41 }, (_, i) => `${i * 2.5},${50 - swell.at(i / 40) * 46 - 2}`).join(' ')}"/>` : ''}
    <polyline class="dyn-you" points=""/><line class="dyn-head" x1="0" x2="0" y1="0" y2="50"/></svg>
    <div class="dyn-marks">${esc(swell.text)}</div>`;
  const fader = el('input', 'dyn-fader');
  Object.assign(fader, { type: 'range', min: '0', max: '100', step: '1', value: '40' });
  fader.setAttribute('aria-label', 'Loudness fader: down is softer, up is louder');
  fader.setAttribute('orient', 'vertical');
  const lion = el('div', 'dyn-lion', '🦁');
  wrap.append(lane, fader, lion);
  const start = button('▶ Start', 'play-btn');
  stage.append(wrap, start);
  const you = lane.querySelector('.dyn-you');
  const head = lane.querySelector('.dyn-head');

  const apply = () => {
    value = Number(fader.value) / 100;
    tone?.setGain(0.03 + value * 0.5);
    lion.style.setProperty('--s', String(0.7 + value * 0.8));
  };
  fader.oninput = apply;
  apply();

  start.onclick = async () => {
    if (!(await r.audio(start))) return;
    if (running) return;
    engine.stopAll();
    samples = [];
    you.setAttribute('points', '');
    tone = engine.startTone({ freq: midiToFreq(64), gain: 0.03 + value * 0.5, bright: 0.4 });
    if (!tone) { r.feedback('Sound could not start. Nothing was scored.'); return; }
    r.scope.onCleanup(() => tone?.stop());
    running = true;
    start.disabled = true;
    const t0 = performance.now();
    const ctxT0 = engine.ctx?.currentTime ?? 0;
    const tick = () => {
      if (!running || !r.scope.active) return;
      const x = Math.min(1, (performance.now() - t0) / (SECONDS * 1000));
      samples.push({ x, v: value });
      head.setAttribute('x1', String(x * 100)); head.setAttribute('x2', String(x * 100));
      you.setAttribute('points', samples.map((s) => `${s.x * 100},${50 - s.v * 46 - 2}`).join(' '));
      if (x >= 1) { finish(ctxT0); return; }
      r.scope.later(tick, 80);
    };
    tick();
  };
  function finish(ctxT0) {
    running = false;
    tone?.stop();
    const played = engine.ctx ? engine.ctx.state === 'running' && engine.ctx.currentTime - ctxT0 >= SECONDS - 0.5 : true;
    if (!played) { r.feedback('Sound was interrupted. Nothing was scored.'); start.disabled = false; return; }
    const res = scoreSwell(swell, samples);
    if (!res.moved || res.moved < 0.05) { r.feedback('The fader did not move — start again and shape the sound. Nothing was scored.'); start.disabled = false; return; }
    lane.querySelector('svg').insertAdjacentHTML('afterbegin', showCurve ? '' : `<polyline class="dyn-target" points="${Array.from({ length: 41 }, (_, i) => `${i * 2.5},${50 - swell.at(i / 40) * 46 - 2}`).join(' ')}"/>`);
    r.done({ ok: res.ok, title: res.ok ? 'You shaped it!' : res.moved < 0.3 ? 'Make a bigger change' : 'The shape was different',
      detail: `${esc(swell.name)}: your fader stayed within ${Math.round(res.err * 100)} points of the shape on average (20 or less wins).`,
      listen: [{ label: `🔊 ${swell.text}`, play: () => { for (let i = 0; i < 12; i++) engine.playNote(64, { instrument: 'voice', when: i * 0.4, dur: 0.42, gain: 0.04 + swell.at(i / 11) * 0.5 }); } }] });
  }
}

function articulateRound(stage, r) {
  const { engine } = r;
  const marks = articulationRow(r.level, r.rng);
  const melody = [64, 67, 69, 67, 64, 62].slice(0, marks.length);
  r.probe({ answer: [...marks] });
  const held = [];
  let tone = null;
  let downAt = 0;
  let press = 0; // counts presses; `held down` is the number of the press still down, or 0
  let heldDown = 0;

  instruct(stage, '<b>Dot</b> = quick tap. <b>Line</b> = press and hold.',
    'A dot means staccato. A line means legato: hold for about half a second. You hear exactly how long you hold.');
  const row = el('div', 'artic-row', marks.map((m, i) => `<span class="artic ${m}" data-i="${i}"><i></i><b>${m === 'stacc' ? '•' : '—'}</b></span>`).join(''));
  const pad = tapPad('🎹 Tap or hold', {
    latencyMs: 0,
    onDown: async (t) => {
      if (held.length >= marks.length || !r.scope.active) return;
      const mine = heldDown = ++press;
      if (!(await r.audio())) return;
      if (mine !== heldDown || !r.scope.active) return; // let go while the sound was still starting: no note is left ringing
      tone?.stop();
      downAt = t;
      tone = engine.startTone({ freq: midiToFreq(melody[held.length]), gain: 0.3, bright: 0.3 });
    },
    onUp: (t) => {
      heldDown = 0;
      if (!tone || held.length >= marks.length) return;
      tone.stop(); tone = null;
      const secs = (t - downAt) / 1000;
      const i = held.length;
      held.push(secs);
      const cell = row.children[i];
      cell.classList.add(judgeArticulation(marks[i], secs) ? 'good' : 'bad');
      cell.querySelector('i').style.width = `${Math.min(100, secs * 120)}%`;
      if (held.length === marks.length) finish();
    },
  });
  const demo = button('🔊 Hear it played', 'ch-btn');
  stage.append(row, pad, demo);
  r.scope.onCleanup(() => tone?.stop());
  demo.onclick = async () => {
    if (!(await r.audio(demo))) return;
    engine.stopAll();
    let t = 0.05;
    marks.forEach((m, i) => { engine.playNote(melody[i], { instrument: 'flute', when: t, dur: m === 'stacc' ? 0.12 : 0.55, gain: 0.45 }); t += 0.62; });
    if (!r.practice) r.feedback('🧭 Hint used — a demonstration counts as help.', 'hint');
    demo.dataset.used = '1';
  };
  function finish() {
    const right = held.filter((s, i) => judgeArticulation(marks[i], s)).length;
    const ok = right >= marks.length - (r.level <= 1 ? 1 : 0);
    r.done({ ok, assisted: ok && !r.practice && demo.dataset.used === '1', title: ok ? 'Short and smooth!' : 'Listen to the lengths',
      detail: `${right} of ${marks.length} notes matched. Staccato taps are shorter than ${STACCATO_MAX}s; legato holds last ${LEGATO_MIN}s or more. Yours: ${held.map((s) => s.toFixed(2) + 's').join(', ')}.`,
      listen: [{ label: '🔊 As written', play: () => { let t = 0; marks.forEach((m, i) => { engine.playNote(melody[i], { instrument: 'flute', when: t, dur: m === 'stacc' ? 0.12 : 0.55, gain: 0.45 }); t += 0.62; }); } }] });
  }
}

export default {
  rounds: 4,
  how: (variant) => (variant === 'articulate'
    ? 'Tap quickly for dots; press and hold for lines.'
    : 'Move the fader to follow the loud–soft shape.'),
  round(stage, r) { (r.variant === 'articulate' ? articulateRound : swellRound)(stage, r); },
};
