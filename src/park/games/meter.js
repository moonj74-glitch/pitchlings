// Meter March — decisions recorded in HANDOFF.md.
//  accents ("Strong beats"): two bars with a loud ONE teach the meter; then the
//    accents disappear and you tap only on each ONE for three more bars.
//  subdivide ("Split the beat"): a steady beat; tap 2, 3 or 4 even taps in
//    every beat (eighths, triplets, sixteenths).
import { el, button, esc, tapPad, heardAt, stamp, advanced, starts, pick, instruct } from './kit.js';
import { matchTimes, meterFor, METER_NAME, subdivisionFor, SUBDIV_NAME } from './logic.js';

function accentsRound(stage, r) {
  const { engine } = r;
  const newStart = starts(r);
  let meter;
  do { meter = meterFor(r.level, r.rng); } while (meter === r.shared.lastMeter && r.level > 1 && r.rng() < 0.7);
  r.shared.lastMeter = meter;
  const sub = meter === 6 ? 3 : 1; // 6/8: two big beats of three eighths
  const bpm = meter === 6 ? 160 : r.level >= 3 ? 112 : 96;
  const pulse = 60 / bpm;
  const teachBars = 2;
  const testBars = 3;
  const keepAccents = r.practice;
  let taps = [];
  let expected = [];
  let listening = false;
  let tStart = 0;

  instruct(stage, 'Tap only on every <b>ONE</b> — the loud beat.',
    `Listen for two bars: the loud beat is ONE. Then the beats go quiet and even. Keep tapping on every ONE for three bars.${keepAccents ? ' Practice keeps the loud ONE as a guide.' : ''}`);
  const lights = el('div', 'meter-lights');
  const play = button('▶ Start the march', 'play-btn');
  const pad = tapPad('🥁 Tap on ONE', { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => { if (listening) taps.push(t); } });
  pad.classList.add('hidden');
  stage.append(lights, play, pad);
  const n = meter;
  lights.innerHTML = Array.from({ length: n }, (_, i) => `<span class="ml ${i === 0 ? 'one' : ''}">${i === 0 ? 'ONE' : i + 1}</span>`).join('');

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const later = newStart();
    taps = []; expected = [];
    const s = stamp(engine);
    const total = (teachBars + testBars) * n;
    for (let i = 0; i < total; i++) {
      const at = 0.3 + i * pulse;
      const strong = i % n === 0;
      const teaching = i < teachBars * n;
      const accent = strong && (teaching || keepAccents);
      const a = engine.playTick({ when: at, high: accent, gain: accent ? 0.75 : 0.32 });
      if (strong && !teaching) expected.push(heardAt(engine, a));
      later(() => {
        [...lights.children].forEach((c, k) => c.classList.toggle('lit', k === i % n && (teaching || keepAccents)));
      }, Math.max(0, heardAt(engine, a) - performance.now()));
    }
    tStart = 0.3 + teachBars * n * pulse;
    r.probe({ taps: [...expected] });
    play.disabled = true;
    pad.classList.remove('hidden');
    pad.textContent = '👂 Feel where ONE is…';
    later(() => {
      if (!advanced(engine, s, tStart - 0.3)) { r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; return; }
      listening = true;
      pad.textContent = '🥁 Tap on every ONE';
      pad.focus({ preventScroll: true });
    }, (tStart - pulse * 0.6) * 1000);
    later(finish, (tStart + testBars * n * pulse + 0.8) * 1000);
  };
  function finish() {
    if (!listening) return;
    listening = false;
    lights.querySelectorAll('.ml').forEach((c) => c.classList.remove('lit'));
    if (!taps.length) { r.feedback('No taps — start again and tap on each ONE. Nothing was scored.'); play.disabled = false; pad.classList.add('hidden'); return; }
    const m = matchTimes(expected, taps, { tol: Math.min(150, pulse * 1000 * 0.3) });
    const ok = m.hits >= testBars - (r.level <= 1 ? 1 : 0) && m.extra <= 1;
    r.done({ ok, title: ok ? `You found the ONE — ${meter === 6 ? '6/8' : `${meter} beats in a bar`}!` : 'The ONE slipped away',
      detail: `This was <b>${esc(METER_NAME[meter])}</b>. You hit ${m.hits} of ${expected.length} ONEs${m.extra ? ` and tapped ${m.extra} other beat${m.extra === 1 ? '' : 's'}` : ''}.`,
      listen: [{ label: '🔊 Hear the meter', play: () => { for (let i = 0; i < n * 2; i++) engine.playTick({ when: i * pulse, high: i % n === 0, gain: i % n === 0 ? 0.75 : 0.3 }); } }] });
  }
  void sub;
}

function subdivideRound(stage, r) {
  const { engine } = r;
  const newStart = starts(r);
  const parts = subdivisionFor(r.level, r.rng);
  const bpm = parts === 4 ? 66 : parts === 3 ? 72 : 80;
  const beat = 60 / bpm;
  const beats = 4;
  let taps = [];
  let expected = [];
  let listening = false;

  instruct(stage, `Tap <b>${parts}</b> even taps on every beat.`,
    `That makes ${esc(SUBDIV_NAME[parts])}. The beat clicks steadily, and one bar of counting comes first.`);
  const boxes = el('div', 'subdiv', Array.from({ length: beats }, (_, b) => `<span class="sd-beat"><b>${b + 1}</b>${Array.from({ length: parts }, () => '<i></i>').join('')}</span>`).join(''));
  const play = button('▶ Start the beat', 'play-btn');
  const demo = button(`🔊 Hear ${parts} per beat`, 'ch-btn');
  const pad = tapPad(`🥁 Tap ${parts} per beat`, { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => { if (listening) { taps.push(t); light(); } } });
  pad.classList.add('hidden');
  stage.append(boxes, play, demo, pad);
  const dots = [...boxes.querySelectorAll('i')];
  const light = () => dots[taps.length - 1]?.classList.add('lit');
  demo.onclick = async () => {
    if (!(await r.audio(demo))) return;
    engine.stopAll();
    for (let i = 0; i < 2 * parts; i++) engine.playNote(84, { instrument: 'pluck', when: 0.1 + i * beat / parts, dur: 0.08, gain: 0.4 });
    for (let i = 0; i < 2; i++) engine.playTick({ when: 0.1 + i * beat, high: true, gain: 0.5 });
  };
  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const later = newStart();
    taps = []; expected = [];
    dots.forEach((d) => d.classList.remove('lit'));
    const s = stamp(engine);
    const start = 0.3 + beats * beat; // one counting bar
    for (let i = 0; i < beats * 2; i++) engine.playTick({ when: 0.3 + i * beat, high: i % beats === 0, gain: 0.5 });
    for (let b = 0; b < beats; b++) {
      for (let k = 0; k < parts; k++) {
        const at = start + (b + k / parts) * beat;
        expected.push(heardAt(engine, engine.now() + at));
        if (r.practice) engine.playNote(84, { instrument: 'pluck', when: at, dur: 0.06, gain: 0.16 });
      }
    }
    r.probe({ taps: [...expected] });
    play.disabled = true; demo.disabled = true;
    pad.classList.remove('hidden');
    pad.textContent = '👂 Count “1 2 3 4”…';
    later(() => {
      if (!advanced(engine, s, start - 0.4)) { r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; demo.disabled = false; return; }
      listening = true;
      pad.textContent = `🥁 ${parts} taps per beat!`;
      pad.focus({ preventScroll: true });
    }, (start - beat * 0.5) * 1000);
    later(finish, (start + beats * beat + 0.8) * 1000);
  };
  function finish() {
    if (!listening) return;
    listening = false;
    if (taps.length < parts) { r.feedback('Not enough taps to score — start again. Nothing was scored.'); play.disabled = false; demo.disabled = false; pad.classList.add('hidden'); return; }
    const m = matchTimes(expected, taps, { tol: Math.max(55, (beat * 1000 / parts) * 0.32) });
    const ok = m.accuracy >= 0.7 && m.extra <= Math.ceil(expected.length * 0.2);
    r.done({ ok, title: ok ? 'Evenly split!' : 'Not quite even yet', detail: `${m.hits} of ${expected.length} taps landed on the ${esc(SUBDIV_NAME[parts])}${m.extra ? `; ${m.extra} extra` : ''}.`,
      listen: [{ label: `🔊 ${parts} per beat`, play: () => { for (let i = 0; i < 4 * parts; i++) engine.playNote(84, { instrument: 'pluck', when: i * beat / parts, dur: 0.06, gain: 0.4 }); for (let i = 0; i < 4; i++) engine.playTick({ when: i * beat, high: i === 0, gain: 0.5 }); } }] });
  }
}

export default {
  rounds: 4,
  how: (variant) => (variant === 'subdivide'
    ? 'Split each beat into 2, 3 or 4 even taps.'
    : 'Find the loud ONE, then keep tapping on it.'),
  round(stage, r) { (r.variant === 'subdivide' ? subdivideRound : accentsRound)(stage, r); },
};
