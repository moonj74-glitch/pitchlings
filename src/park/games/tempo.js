// Tempo Track — decisions recorded in HANDOFF.md.
//  keep (Tempo): 8 clicks, then the clicks stop and you keep the beat going
//    for 8 taps. Scored on tempo (within 8 %) and steadiness.
//  allegro / adagio (Allegro, Adagio): a tune loops; turn the tempo dial
//    until it runs at the marking's speed. Numbers show only in practice.
import { el, button, esc, tapPad, heardAt, stamp, advanced, pick, instruct } from './kit.js';
import { scoreContinuation, TEMPO_MARKS, markFor, dialStart } from './logic.js';

const PENDULUM = '<svg viewBox="-40 -70 80 80" aria-hidden="true"><path d="M-22 6 L-10 -60 H10 L22 6 Z" fill="#ccfbf1" stroke="#0d7a66" stroke-width="3" stroke-linejoin="round"/><g class="pend-arm"><path d="M0 0 L0 -52" stroke="#0d7a66" stroke-width="3.5" stroke-linecap="round"/><circle cx="0" cy="-30" r="6" fill="#f97316" stroke="#9a3412" stroke-width="2"/></g></svg>';

function keepRound(stage, r) {
  const { engine } = r;
  const bpm = r.level <= 1 ? pick([84, 92, 100], r.rng) : r.level === 2 ? pick([76, 104, 112, 120], r.rng) : pick([66, 72, 126, 138], r.rng);
  const beat = 60 / bpm;
  let taps = [];
  let listening = false;
  let guide = r.practice;
  let assisted = false;

  instruct(stage, 'When the ticking stops, <b>keep tapping the same beat</b>.',
    'Tempo’s pendulum ticks 8 times, then goes quiet. Tap 8 more beats at the same speed.');
  const box = el('div', 'tempo-box');
  box.innerHTML = PENDULUM;
  const arm = box.querySelector('.pend-arm');
  const play = button('▶ Start the pendulum', 'play-btn');
  const pad = tapPad('🥁 Keep the beat', { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => tap(t) });
  pad.classList.add('hidden');
  const guideBtn = button('🧭 Keep the pendulum swinging (hint)', 'ch-btn');
  if (r.practice) guideBtn.classList.add('hidden');
  guideBtn.onclick = () => { guide = true; assisted = true; guideBtn.classList.add('hidden'); if (listening) swing(true, beat); };
  const dots = el('div', 'beat-dots', Array.from({ length: 8 }, () => '<span class="beat-dot"></span>').join(''));
  stage.append(box, play, pad, dots, guideBtn);

  const swing = (on, secs) => {
    arm.style.animation = on ? `pendSwing ${secs * 2}s ease-in-out infinite` : 'none';
  };
  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    taps = [];
    [...dots.children].forEach((d) => d.classList.remove('lit'));
    const s = stamp(engine);
    let last = 0;
    for (let i = 0; i < 8; i++) last = engine.playTick({ when: 0.2 + i * beat, high: i % 4 === 0, gain: 0.5 });
    r.probe({ taps: Array.from({ length: 8 }, (_, k) => heardAt(engine, last) + (k + 1) * beat * 1000) });
    swing(true, beat);
    play.disabled = true;
    pad.classList.remove('hidden');
    pad.textContent = '👂 Listen to the tempo…';
    r.scope.later(() => {
      if (!advanced(engine, s, 0.2 + 7 * beat)) { r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; swing(false); return; }
      listening = true;
      if (!guide) swing(false);
      pad.textContent = '🥁 Your turn — keep the beat (8 taps)';
      pad.focus({ preventScroll: true });
      r.scope.later(() => finish(), (8 * beat + 4) * 1000);
    }, (0.2 + 8 * beat) * 1000 - 120);
  };
  function tap(t) {
    if (!listening) return;
    taps.push(t);
    dots.children[taps.length - 1]?.classList.add('lit');
    if (taps.length >= 8) finish();
  }
  function finish() {
    if (!listening) return;
    listening = false;
    swing(false);
    const res = scoreContinuation(taps, bpm);
    if (!res.enough) {
      r.feedback('Not enough taps to measure — start again and keep tapping after the ticks stop. Nothing was scored.');
      play.disabled = false; play.textContent = '▶ Start again'; pad.classList.add('hidden');
      return;
    }
    const pct = Math.round(Math.abs(res.tempoErr) * 100);
    const steady = res.cv <= 0.12;
    const listen = [{ label: `🔊 ${bpm} BPM`, play: () => { for (let i = 0; i < 8; i++) engine.playTick({ when: i * beat, high: i % 4 === 0, gain: 0.5 }); } }];
    r.done({
      ok: res.ok, assisted: res.ok && assisted,
      title: res.ok ? 'Rock-steady tempo!' : steady ? 'Steady — but the speed drifted' : 'The beat wobbled',
      detail: `The beat was <b>${bpm} BPM</b>; you kept <b>${res.tappedBpm} BPM</b> (${pct}% ${res.tempoErr > 0 ? 'slower' : 'faster'}). ${steady ? 'Your taps were nice and even.' : 'Some taps were uneven — try counting “1 2 3 4” in your head.'}${barGraph(res.iois, res.target)}`,
      listen,
    });
  }
}

function barGraph(iois, target) {
  const w = 18;
  const bars = iois.map((v, i) => {
    const h = Math.max(6, Math.min(60, 30 * v / target));
    return `<rect x="${8 + i * (w + 6)}" y="${70 - h}" width="${w}" height="${h}" rx="4" class="${Math.abs(v - target) / target <= 0.1 ? 'ok' : 'off'}"/>`;
  }).join('');
  return `<svg class="ioi-graph" viewBox="0 0 ${16 + iois.length * (w + 6)} 76" aria-label="Your gaps between taps compared with the beat"><line x1="0" x2="999" y1="40" y2="40" class="target"/>${bars}</svg>`;
}

function dialRound(stage, r) {
  const { engine } = r;
  const markId = r.variant; // 'allegro' | 'adagio'
  const mark = TEMPO_MARKS.find((m) => m.id === markId);
  let bpm = dialStart(markId, r.rng);
  r.probe({ answer: [mark.lo, mark.hi] });
  const showNumbers = r.practice;
  let looping = false;
  let turned = false;
  const tune = [[60, 1], [64, 0.5], [67, 0.5], [72, 1], [67, 1], [65, 0.5], [64, 0.5], [62, 1], [60, 1]];

  instruct(stage, `Turn the dial to <b>${mark.name}</b> — ${mark.feel}.`, 'The tune changes speed as you turn. Listen while you turn.');
  const runner = el('div', `tempo-runner run-${markId}`, `<span class="runner">${markId === 'allegro' ? '🐇' : '🦥'}</span>`);
  const dial = el('input', 'tempo-dial');
  Object.assign(dial, { type: 'range', min: '40', max: '200', step: '1', value: String(bpm) });
  dial.setAttribute('aria-label', 'Tempo dial: slower to faster');
  const readout = el('div', 'tempo-readout');
  const bands = el('div', `tempo-bands${showNumbers ? '' : ' no-numbers'}`, TEMPO_MARKS.map((m) => `<span style="flex:${m.hi - m.lo}" class="${m.id === markId ? 'target' : ''}">${m.name}${showNumbers ? `<small>${m.lo}–${m.hi}</small>` : ''}</span>`).join(''));
  const play = button('▶ Play the tune', 'play-btn');
  const submit = button(`✔ That’s ${mark.name}!`, 'ch-btn primary');
  submit.disabled = true;
  stage.append(runner, play, dial, readout, bands, submit);
  // The top speed of the marking asked for still counts as that marking, so it carries its name.
  const fits = () => bpm >= mark.lo && bpm <= mark.hi;
  const named = () => (fits() ? mark : markFor(bpm));
  const updateReadout = () => {
    readout.textContent = showNumbers ? `${bpm} BPM · ${named().name}` : (bpm < 90 ? 'slow' : bpm < 130 ? 'medium' : 'fast');
    runner.style.setProperty('--run', `${(60 / bpm) * 2}s`);
  };
  updateReadout();
  dial.oninput = () => { bpm = Number(dial.value); turned = true; submit.disabled = !looping; updateReadout(); };

  // One bar at a time, so turning the dial is heard at the next bar.
  const playBar = () => {
    if (!looping || !r.scope.active) return;
    const beat = 60 / bpm;
    let t = 0.05;
    for (const [m, b] of tune) { engine.playNote(m, { instrument: 'pluck', when: t, dur: Math.min(0.5, b * beat * 0.9), gain: 0.45 }); t += b * beat; }
    for (let i = 0; i < 7; i++) engine.playTick({ when: 0.05 + i * beat, high: i === 0, gain: 0.18 });
    r.scope.later(playBar, (t + 0.02) * 1000);
  };
  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    if (looping) return;
    const s = stamp(engine);
    looping = true;
    play.disabled = true;
    play.textContent = '🎵 Playing — turn the dial';
    playBar();
    r.scope.later(() => { if (!advanced(engine, s, 0.3)) { looping = false; r.feedback('Sound did not play. Nothing was scored.'); play.disabled = false; return; } submit.disabled = !turned; }, 500);
  };
  submit.onclick = () => {
    if (!looping || !turned) return;
    looping = false;
    engine.stopAll();
    const ok = fits();
    const got = named();
    r.done({ ok, title: ok ? `${mark.name}!` : `That was ${got.name}`, detail: `You set <b>${bpm} BPM</b> — ${esc(got.name)} (${esc(got.feel)}). ${mark.name} is about ${mark.lo}–${mark.hi} beats per minute.`,
      listen: [{ label: `🔊 ${mark.name}`, play: () => { const beat = 60 / ((mark.lo + mark.hi) / 2); let t = 0; for (const [m, b] of tune) { engine.playNote(m, { instrument: 'pluck', when: t, dur: Math.min(0.5, b * beat * 0.9), gain: 0.45 }); t += b * beat; } } }] });
  };
}

export default {
  rounds: 4,
  how: (variant) => (variant === 'keep'
    ? 'Hear 8 ticks, then keep the same beat going.'
    : 'Turn the dial until the tune feels like the marking.'),
  round(stage, r) { (r.variant === 'keep' ? keepRound : dialRound)(stage, r); },
};
