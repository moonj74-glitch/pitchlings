// Mode Lanterns (Dorian Grayfox) — decision recorded in HANDOFF.md.
// Seven lanterns hold a scale (major or natural minor). Raise or lower any
// lantern a half step and hear the scale change colour. Turn it into the mode
// asked for; the game names whatever mode you actually built.
import { el, button, esc } from './kit.js';
import { MODES, modeOffsets, identifyMode, modeTask, MODE_HINT } from './logic.js';
import { noteName } from '../../core/theory.js';

// Spell lantern i from the root's letter, so D Aeolian shows B♭, not A♯.
const ROOT_SPELL = { 60: [0, 0], 62: [1, 0], 64: [2, 0], 65: [3, 0], 67: [4, 0] };
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
function lanternName(root, i, offset) {
  const [l0] = ROOT_SPELL[root] ?? [0, 0];
  const letter = (l0 + i) % 7;
  const pcWant = (root + offset) % 12;
  const acc = ((pcWant - LETTER_PC[letter] + 18) % 12) - 6;
  return noteName({ letter, acc });
}

function round(stage, r) {
  const { engine } = r;
  const task = modeTask(r.level, r.rng);
  const from = MODES.find((m) => m.id === task.from);
  const to = MODES.find((m) => m.id === task.to);
  const base = modeOffsets(from.steps);
  const root = r.level >= 3 ? [60, 62, 64, 65, 67][Math.floor(r.rng() * 5)] : 62;
  const offsets = [...base];
  r.probe({ answer: modeOffsets(to.steps), base: [...base] });
  let tries = 0;
  let assisted = false;
  const maxTries = r.practice ? 4 : 2;

  stage.appendChild(el('p', 'game-instr', `These lanterns play a <b>${esc(from.name)}</b> scale. Change it into <b>${esc(to.name)}</b>.${r.practice || r.level <= 1 ? ` ${esc(MODE_HINT[to.id] ?? '')}` : ''} Tap ▲ ▼ to move a lantern a half step.`));
  const row = el('div', 'lanterns');
  const play = button('▶ Play my scale', 'play-btn');
  const now = el('div', 'mode-now');
  const confirm = button(`🏮 This is ${to.name}`, 'ch-btn primary');
  stage.append(play, row, now, confirm);

  const playScale = (offs) => { engine.stopAll(); [...offs, 12].forEach((o, i) => engine.playNote(root + o, { instrument: 'flute', when: 0.05 + i * 0.3, dur: 0.32, gain: 0.42 })); };
  const draw = () => {
    row.innerHTML = '';
    offsets.forEach((o, i) => {
      const lan = el('div', `lantern${o !== base[i] ? ' moved' : ''}`);
      const up = button('▲', 'ch-btn lt-step'); up.setAttribute('aria-label', `Raise note ${i + 1}`);
      const down = button('▼', 'ch-btn lt-step'); down.setAttribute('aria-label', `Lower note ${i + 1}`);
      const glow = button(`<b>${i + 1}</b><small>${esc(lanternName(root, i, o))}</small>`, 'lt-glow');
      glow.onclick = async () => { if (await r.audio()) engine.playNote(root + o, { instrument: 'flute', dur: 0.5, gain: 0.45 }); };
      up.disabled = i === 0 || o - base[i] >= 1;
      down.disabled = i === 0 || o - base[i] <= -1;
      up.onclick = () => move(i, 1);
      down.onclick = () => move(i, -1);
      lan.append(up, glow, down);
      row.appendChild(lan);
    });
    const m = identifyMode(offsets);
    now.innerHTML = m ? `Right now: <b>${esc(m.name)}</b>` : 'Right now: not one of the seven modes';
  };
  async function move(i, d) {
    const next = offsets[i] + d;
    const lo = i === 0 ? -1 : offsets[i - 1];
    const hi = i === offsets.length - 1 ? 12 : offsets[i + 1];
    if (next <= lo || next >= hi) { r.feedback('Lanterns stay in order — that would pass its neighbour.'); return; }
    offsets[i] = next;
    draw();
    if (await r.audio()) playScale(offsets);
  }
  play.onclick = async () => { if (await r.audio(play)) playScale(offsets); };
  draw();
  confirm.onclick = () => {
    tries++;
    const m = identifyMode(offsets);
    const listen = [
      { label: `🔊 ${from.name}`, play: () => playScale(base) },
      { label: `🔊 ${to.name}`, play: () => playScale(modeOffsets(to.steps)) },
    ];
    if (m?.id === to.id) { r.done({ ok: true, assisted, title: `${to.name}!`, detail: `${esc(MODE_HINT[to.id] ?? '')} Hear how that one note changes the whole colour.`, listen }); return; }
    if (tries >= maxTries) { r.done({ ok: false, title: m ? `You built ${m.name}` : 'Not a mode yet', detail: esc(MODE_HINT[to.id] ?? ''), listen }); return; }
    assisted = true;
    r.feedback(`🧭 ${m ? `That is ${m.name}. ` : ''}${MODE_HINT[to.id] ?? ''}`, 'hint');
  };
}

export default {
  rounds: 4,
  how: () => 'Raise or lower lanterns a half step to turn one scale into a mode. Dorian is minor with a bright 6th.',
  round,
};
