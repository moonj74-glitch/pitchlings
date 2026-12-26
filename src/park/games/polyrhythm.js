// Two-Hand Drums (Polyrhythm) — decision recorded in HANDOFF.md.
// Two drums play 2 against 3 (3 against 4 at level 3). Listen to two cycles,
// then play both drums together for two cycles: left drum (or F key) and
// right drum (or J key). Practice can rehearse each hand alone.
import { el, button, tapPad, heardAt, stamp, advanced, starts, instruct } from './kit.js';
import { polyGrid, scorePoly } from './logic.js';
import { tapTime } from '../../core/tapTime.js';

function round(stage, r) {
  const { engine } = r;
  const newStart = starts(r);
  const [a, b] = r.level >= 3 ? [3, 4] : [2, 3];
  const cycleMs = r.level <= 1 ? 1800 : 1500;
  const cycle = cycleMs / 1000;
  let only = null; // practice: 'left' | 'right'
  let leftTaps = [];
  let rightTaps = [];
  let grid = null;
  let listening = false;

  instruct(stage, `Play <b>${a}</b> on the low drum against <b>${b}</b> on the high drum.`,
    `The low drum plays ${a} beats while the high drum plays ${b} beats in the same stretch of time. Listen for two cycles, then play both: left pad (F key) low, right pad (J key) high.`);
  const rings = el('div', 'poly-rings');
  rings.innerHTML = `<div class="ring left">${Array.from({ length: a }, (_, i) => `<i style="--a:${i / a}"></i>`).join('')}<b>${a}</b></div>
    <div class="ring right">${Array.from({ length: b }, (_, i) => `<i style="--a:${i / b}"></i>`).join('')}<b>${b}</b></div>`;
  const play = button('▶ Listen, then play', 'play-btn');
  const pads = el('div', 'poly-pads');
  const latency = r.settings.inputLatencyMs || 0;
  const left = tapPad(`🥁 Low · ${a}`, { latencyMs: latency, cls: 'pad-left', onDown: (t) => { engine.playNote(45, { instrument: 'pluck', dur: 0.16, gain: 0.5 }); if (listening) leftTaps.push(t); } });
  const right = tapPad(`🪇 High · ${b}`, { latencyMs: latency, cls: 'pad-right', onDown: (t) => { engine.playTick({ high: true, gain: 0.4 }); if (listening) rightTaps.push(t); } });
  pads.append(left, right);
  const solo = el('div', 'ch-actions');
  if (r.practice) {
    const l = button(`Practise low (${a}) only`, 'ch-btn'); const rr = button(`Practise high (${b}) only`, 'ch-btn'); const both = button('Both hands', 'ch-btn primary');
    l.onclick = () => { only = 'left'; mark(l); }; rr.onclick = () => { only = 'right'; mark(rr); }; both.onclick = () => { only = null; mark(both); };
    const mark = (x) => [l, rr, both].forEach((y) => y.classList.toggle('primary', y === x));
    solo.append(l, rr, both);
  }
  stage.append(rings, play, pads, solo);
  pads.classList.add('hidden');
  const onKey = (e) => {
    if (e.repeat || !listening) return;
    if (e.key === 'f' || e.key === 'F') { engine.playNote(45, { instrument: 'pluck', dur: 0.16, gain: 0.5 }); leftTaps.push(tapTime(e) - latency); left.classList.add('hit'); setTimeout(() => left.classList.remove('hit'), 90); }
    if (e.key === 'j' || e.key === 'J') { engine.playTick({ high: true, gain: 0.4 }); rightTaps.push(tapTime(e) - latency); right.classList.add('hit'); setTimeout(() => right.classList.remove('hit'), 90); }
  };
  document.addEventListener('keydown', onKey);
  r.scope.onCleanup(() => document.removeEventListener('keydown', onKey));

  const pulse = (later, side, i, at) => later(() => {
    const dot = rings.querySelector(`.ring.${side} i:nth-of-type(${i + 1})`);
    dot?.classList.add('lit');
    setTimeout(() => dot?.classList.remove('lit'), 160);
  }, Math.max(0, at - performance.now()));

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const later = newStart();
    leftTaps = []; rightTaps = [];
    const s = stamp(engine);
    const t0 = 0.3;
    const total = 4; // two listening cycles + two playing cycles
    for (let c = 0; c < total; c++) {
      const guide = c < 2 || r.practice;
      for (let i = 0; i < a; i++) {
        if (guide && only !== 'right') {
          const at = engine.playNote(45, { instrument: 'pluck', when: t0 + c * cycle + (i * cycle) / a, dur: 0.18, gain: c < 2 ? 0.6 : 0.25 });
          pulse(later, 'left', i, heardAt(engine, at));
        }
      }
      for (let i = 0; i < b; i++) {
        if (guide && only !== 'left') {
          const at = engine.playTick({ when: t0 + c * cycle + (i * cycle) / b, high: true, gain: c < 2 ? 0.45 : 0.18 });
          pulse(later, 'right', i, heardAt(engine, at));
        }
      }
    }
    const startHeard = heardAt(engine, engine.now() + t0 + 2 * cycle);
    grid = polyGrid(a, b, cycleMs, 2, startHeard);
    if (only === 'left') grid.right = [];
    if (only === 'right') grid.left = [];
    r.probe({ left: [...grid.left], right: [...grid.right] });
    play.disabled = true;
    pads.classList.remove('hidden');
    later(() => {
      if (!advanced(engine, s, t0 + 2 * cycle - 0.4)) { r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; return; }
      listening = true;
      r.feedback('Your turn — play both drums!');
      left.focus({ preventScroll: true });
    }, (t0 + 2 * cycle - 0.25) * 1000);
    later(finish, (t0 + 4 * cycle + 0.5) * 1000);
  };
  function finish() {
    if (!listening) return;
    listening = false;
    if (!leftTaps.length && !rightTaps.length) { r.feedback('No drum taps — start again. Nothing was scored.'); play.disabled = false; return; }
    const res = scorePoly(grid, leftTaps, rightTaps, r.level <= 1 ? 120 : 100);
    const pct = Math.round(res.accuracy * 100);
    r.done({ ok: res.ok, title: res.ok ? `${a} against ${b} — both hands!` : 'The drums drifted apart',
      detail: `Low drum: ${res.left.hits}/${grid.left.length} · high drum: ${res.right.hits}/${grid.right.length} (${pct}%). Both drums meet on beat one of every cycle.${only ? ' (Practising one hand.)' : ''}`,
      listen: [{ label: `🔊 ${a} against ${b}`, play: () => { for (let c = 0; c < 2; c++) { for (let i = 0; i < a; i++) engine.playNote(45, { instrument: 'pluck', when: c * cycle + (i * cycle) / a, dur: 0.18, gain: 0.6 }); for (let i = 0; i < b; i++) engine.playTick({ when: c * cycle + (i * cycle) / b, high: true, gain: 0.45 }); } } }] });
  }
}

export default {
  rounds: 3,
  how: () => 'Two drums, two rhythms at once. Play both pads.',
  round,
};
