// Crystal Stairs — build scales from steps (decision recorded in HANDOFF.md).
// Start on the root crystal; add each next crystal with a whole step, a half
// step or (pentatonic) a step and a half. Each crystal sounds and shows its
// spelled name. A wrong step cracks: undo and try again (assisted).
import { el, button, esc, instruct } from './kit.js';
import { SCALE_TARGETS, scaleTargetFor, nextScaleNote, scaleRoots, noteName, midiOf } from './logic.js';

function round(stage, r) {
  const { engine } = r;
  const kind = scaleTargetFor(r.level, r.rng);
  const target = SCALE_TARGETS[kind];
  const roots = scaleRoots(r.level);
  const root = roots[Math.floor(r.rng() * roots.length)];
  const notes = [root];
  let assisted = false;
  let mistakes = 0;
  const maxMistakes = r.practice ? 99 : 2;
  const showPattern = r.practice || r.level <= 1;
  r.probe({ answer: target.steps });

  instruct(stage, `Build <b>${esc(noteName(root))} ${esc(target.name)}</b>, one step at a time.`,
    `Climb to the next ${esc(noteName(root))}. W is a whole step (two keys); H is a half step (the very next key).`);
  if (showPattern) stage.appendChild(el('p', 'game-tip', `Pattern: <b>${target.steps.map((s) => (s === 2 ? 'W' : s === 1 ? 'H' : 'W+H')).join(' ')}</b>`));
  const stairs = el('div', 'stairs');
  const controls = el('div', 'ch-actions stair-controls');
  const whole = button('⬆⬆ Whole step', 'ch-btn primary');
  const half = button('⬆ Half step', 'ch-btn');
  const wh = button('⬆⬆⬆ Step and a half', 'ch-btn');
  if (kind !== 'pentatonic' && r.level < 3) wh.classList.add('hidden');
  const undo = button('↩ Undo', 'ch-btn');
  controls.append(half, whole, wh, undo);
  const playAll = button('▶ Play my scale', 'ch-btn');
  stage.append(stairs, controls, playAll);

  const draw = (cracked = -1) => {
    stairs.innerHTML = notes.map((n, i) => `<span class="crystal${i === cracked ? ' cracked' : ''}" style="--i:${i};--up:${midiOf(n) - midiOf(root)}"><b>${esc(noteName(n))}</b>${i ? `<small>${midiOf(n) - midiOf(notes[i - 1]) === 2 ? 'W' : midiOf(n) - midiOf(notes[i - 1]) === 1 ? 'H' : 'W+H'}</small>` : '<small>root</small>'}</span>`).join('');
    undo.disabled = notes.length <= 1;
  };
  draw();
  const add = async (semis) => {
    if (!r.scope.active || notes.length > target.steps.length) return;
    const next = nextScaleNote(notes[notes.length - 1], semis);
    notes.push(next);
    const i = notes.length - 1;
    const right = target.steps[i - 1] === semis;
    if (await r.audio()) engine.playNote(midiOf(next), { instrument: 'bell', dur: 0.6, gain: 0.5 });
    if (!right) {
      mistakes++;
      assisted = true;
      draw(i);
      const want = target.steps[i - 1];
      r.feedback(`🧭 Crack! A ${esc(target.name)} needs a ${want === 2 ? 'whole step' : want === 1 ? 'half step' : 'step and a half'} here. Undo and try again.`, 'hint');
      [whole, half, wh].forEach((b) => { b.disabled = true; });
      if (mistakes > maxMistakes) {
        r.done({ ok: false, title: 'The stairs cracked', detail: `A ${esc(target.name)} goes ${target.steps.map((s) => (s === 2 ? 'W' : s === 1 ? 'H' : 'W+H')).join(' ')}.`, listen: [{ label: '🔊 The right scale', play: () => playScale(correctScale()) }] });
      }
      return;
    }
    draw();
    r.feedback('');
    if (notes.length === target.steps.length + 1) {
      [whole, half, wh, undo].forEach((b) => { b.disabled = true; });
      playScale(notes);
      r.scope.later(() => r.done({ ok: true, assisted, title: `${noteName(root)} ${target.name}!`, detail: `${esc(notes.map(noteName).join(' – '))}. ${kind === 'pentatonic' ? 'Five notes, no half steps: that is why it always sounds sweet.' : kind === 'minor' ? 'The half steps sit at 2–3 and 5–6: that makes it minor.' : 'The half steps sit at 3–4 and 7–8: that makes it major.'}`, listen: [{ label: '🔊 Play it again', play: () => playScale(notes) }] }), 2400);
    }
  };
  const correctScale = () => target.steps.reduce((acc, s) => [...acc, nextScaleNote(acc[acc.length - 1], s)], [root]);
  const playScale = (list) => { engine.stopAll(); list.forEach((n, i) => engine.playNote(midiOf(n), { instrument: 'bell', when: 0.05 + i * 0.28, dur: 0.3, gain: 0.45 })); };
  whole.onclick = () => add(2);
  half.onclick = () => add(1);
  wh.onclick = () => add(3);
  undo.onclick = () => { if (notes.length > 1) { notes.pop(); draw(); [whole, half, wh].forEach((b) => { b.disabled = false; }); } };
  playAll.onclick = async () => { if (await r.audio(playAll)) playScale(notes); };
}

export default {
  rounds: 3,
  how: () => 'Climb from the root with whole and half steps.',
  round,
};
