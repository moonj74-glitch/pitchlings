// Tuning Garden (Chromatic) — decision recorded in HANDOFF.md.
// A reference bell and the flower sound together; slide the flower's pitch
// until the wobble (beating) disappears, then say it's in tune. Practice shows
// the cents needle; in the challenge it is a hint (recorded as assisted).
// Level 3 asks for a chromatic half step above the reference instead.
import { el, button, esc, instruct } from './kit.js';
import { centsLabel, tuningTolerance, beatRate } from './logic.js';
import { midiToFreq, midiToName } from '../../core/notes.js';

const FLOWER = '<svg viewBox="-40 -60 80 90" aria-hidden="true"><path d="M0 28 V-4" stroke="#3f9b62" stroke-width="5" stroke-linecap="round"/><path d="M0 14 q-16 -2 -20 -14 q14 0 20 10z" fill="#5cc98a"/><g class="tg-petals"><circle cx="0" cy="-34" r="12" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/><circle cx="14" cy="-24" r="12" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/><circle cx="9" cy="-8" r="12" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/><circle cx="-9" cy="-8" r="12" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/><circle cx="-14" cy="-24" r="12" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/></g><circle cx="0" cy="-21" r="10" fill="#facc15" stroke="#b45309" stroke-width="2"/><circle cx="-3.5" cy="-23" r="1.8" fill="#1f3b36"/><circle cx="3.5" cy="-23" r="1.8" fill="#1f3b36"/><path d="M-3 -17 q3 3 6 0" stroke="#1f3b36" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';

function round(stage, r) {
  const { engine } = r;
  const chromatic = r.level >= 3 && r.rng() < 0.6;
  const refMidi = [57, 60, 62, 64, 65, 67][Math.floor(r.rng() * 6)];
  const targetCents = chromatic ? 100 : 0;
  const range = chromatic ? 200 : 100;
  let start;
  do { start = Math.round((r.rng() * 2 - 1) * range * 0.8); } while (Math.abs(start - targetCents) < 35);
  const tol = tuningTolerance(r.level);
  r.probe({ answer: targetCents, tol });
  let cents = start;
  let ref = null;
  let flower = null;
  let moved = false;
  let needleShown = r.practice;
  let assisted = false;

  if (chromatic) instruct(stage, 'Slide the flower <b>one half step above</b> the bell.',
    `That is a chromatic step: ${esc(midiToName(refMidi + 1))}. Slide until it sits cleanly one key higher.`);
  else instruct(stage, '<b>Slide the flower</b> until the wobble stops.',
    'The bell and the flower play together. Two notes that are almost the same wobble; in tune, the wobble disappears. Then tap <b>In tune!</b>');
  const garden = el('div', 'tuning');
  garden.innerHTML = `<div class="tg-bell" aria-hidden="true">🔔<small>${esc(midiToName(refMidi))}</small></div><div class="tg-flower">${FLOWER}</div>
    <div class="tg-wobble" aria-live="off"><span></span></div>`;
  const slider = el('input', 'tg-slider');
  Object.assign(slider, { type: 'range', min: String(-range), max: String(range), step: '1', value: String(start) });
  slider.setAttribute('aria-label', 'Flower pitch: slide lower or higher');
  const needle = el('div', `tg-needle${needleShown ? '' : ' hidden'}`, '<div class="tg-scale"><span>flat</span><span>in tune</span><span>sharp</span></div><div class="tg-track"><i></i></div><div class="tg-readout"></div>');
  const startBtn = button('▶ Start the bell and flower', 'play-btn');
  const lowHigh = el('div', 'tg-steps');
  const down = button('◀ lower', 'ch-btn');
  const up = button('higher ▶', 'ch-btn');
  lowHigh.append(down, up);
  const showNeedle = button('🧭 Show the tuning needle', 'ch-btn');
  if (r.practice) showNeedle.classList.add('hidden');
  const submit = button('🌷 In tune!', 'ch-btn primary');
  submit.disabled = true;
  // The slider, its fine steps and In tune! stay together (beside the picture in phone landscape).
  const controls = el('div', 'tg-controls');
  controls.append(slider, lowHigh, submit, needle, showNeedle);
  stage.append(garden, startBtn, controls, el('p', 'game-note', '100 cents = one piano key. The wobble you hear is the two sounds rubbing; it slows down as they match.'));

  const flowerFreq = () => midiToFreq(refMidi) * Math.pow(2, cents / 1200);
  const update = () => {
    const off = cents - targetCents;
    const target = chromatic ? midiToFreq(refMidi + 1) : midiToFreq(refMidi);
    const wob = Math.min(12, beatRate(target, flowerFreq()));
    garden.style.setProperty('--wobble', `${wob < 0.6 ? 0 : Math.max(0.12, 1.2 / wob)}s`);
    garden.classList.toggle('calm', Math.abs(off) <= tol);
    needle.querySelector('i').style.left = `${50 + Math.max(-50, Math.min(50, off / 2))}%`;
    needle.querySelector('.tg-readout').textContent = centsLabel(off);
    flower?.setFreq(flowerFreq());
  };
  const startTones = async () => {
    if (!(await r.audio(startBtn))) return false;
    engine.stopAll();
    ref = engine.startTone({ freq: midiToFreq(refMidi), gain: 0.22, bright: 0.15 });
    flower = engine.startTone({ freq: flowerFreq(), gain: 0.22, bright: 0.3 });
    if (!ref || !flower) { r.feedback('Sound could not start. Nothing was scored.'); return false; }
    r.scope.onCleanup(() => { ref?.stop(); flower?.stop(); });
    startBtn.textContent = '🔁 Restart the sound';
    submit.disabled = !moved;
    return true;
  };
  startBtn.onclick = () => startTones();
  slider.oninput = () => { cents = Number(slider.value); moved = true; if (flower) submit.disabled = false; update(); };
  down.onclick = () => { slider.value = String(Number(slider.value) - 3); slider.oninput(); };
  up.onclick = () => { slider.value = String(Number(slider.value) + 3); slider.oninput(); };
  showNeedle.onclick = () => { needleShown = true; assisted = !r.practice; needle.classList.remove('hidden'); showNeedle.classList.add('hidden'); };
  update();

  submit.onclick = () => {
    if (!flower || !moved) return;
    const off = cents - targetCents;
    ref?.stop(); flower?.stop();
    const ok = Math.abs(off) <= tol;
    const listen = [
      { label: '🔊 In tune', play: () => { engine.playNote(refMidi, { instrument: 'flute', dur: 1.6, gain: 0.35 }); engine.playNote(refMidi + (chromatic ? 1 : 0), { instrument: 'flute', dur: 1.6, gain: 0.35 }); } },
      { label: '🔊 Where you stopped', play: () => { engine.playNote(refMidi, { instrument: 'flute', dur: 1.6, gain: 0.35 }); engine.playNote(0, { instrument: 'flute', dur: 1.6, gain: 0.35, freq: midiToFreq(refMidi) * Math.pow(2, cents / 1200) }); } },
    ];
    r.done({ ok, assisted: ok && assisted, title: ok ? 'In tune — the wobble is gone!' : 'Not quite in tune yet',
      detail: `You finished ${esc(centsLabel(off))}${chromatic ? ' from one half step above' : ''}. Within ${tol} cents counts as in tune here.`, listen });
  };
}

export default {
  rounds: 4,
  how: () => 'Slide the flower until the wobble disappears.',
  round,
};
