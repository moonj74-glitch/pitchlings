// Pickup Path (Anacrusis Ant) — decision recorded in HANDOFF.md.
// The tune's notes are stepping stones with no bar lines. Tap a stone to hear
// the tune with its strong ONE there (a wrong ONE sounds lopsided), then put
// the first bar line before the real ONE — after the pickup notes.
import { el, button, esc, stamp, advanced, starts, instruct } from './kit.js';
import { pickupTune, accentsFrom } from './logic.js';

function round(stage, r) {
  const { engine } = r;
  const tune = pickupTune(r.level, r.rng);
  const oneIndex = tune.pickupCount;
  r.probe({ answer: oneIndex });
  const bpm = 96;
  const beat = 60 / bpm;
  let chosen = null;
  let tries = 0;
  let assisted = false;
  let heard = false;
  const maxTries = r.practice ? 3 : 2;

  instruct(stage, 'Tap the stone where <b>ONE</b> is — the first strong beat.',
    'Anacrusis Ant takes little steps <b>before</b> the strong beat. Hear the tune first. Tapping a stone plays the tune with ONE there.');
  const path = el('div', 'pickup-path');
  const stones = tune.notes.map((n, i) => {
    const b = button(`<span class="pp-note" style="--h:${(n.midi - tune.tonic + 14) / 30}"></span><small>${n.beats === 0.5 ? '♪' : '♩'}</small>`, 'pp-stone');
    b.setAttribute('aria-label', `Note ${i + 1}${n.beats === 0.5 ? ', short' : ''}`);
    b.onclick = () => choose(i);
    path.appendChild(b);
    return b;
  });
  const play = button('▶ Hear the tune', 'play-btn');
  const confirm = button('📍 Put the bar line here', 'ch-btn primary');
  confirm.disabled = true;
  stage.append(play, path, confirm);

  const newStart = starts(r);
  const unlight = () => stones.forEach((s) => s.classList.remove('lit'));
  const playTune = (accentAt = null) => {
    engine.stopAll();
    const later = newStart();
    const acc = accentAt == null ? accentsFrom(tune.notes, tune.meter, oneIndex) : accentsFrom(tune.notes, tune.meter, accentAt);
    let t = 0.1;
    tune.notes.forEach((n, i) => {
      engine.playNote(n.midi, { instrument: 'piano', when: t, dur: n.beats * beat * 0.92, gain: acc[i] ? 0.62 : 0.26 });
      if (acc[i]) engine.playTick({ when: t, high: true, gain: 0.28 });
      const k = i;
      later(() => { unlight(); stones[k].classList.add('lit'); }, (t - 0.05) * 1000);
      t += n.beats * beat;
    });
    later(unlight, (t + 0.2) * 1000);
    return t;
  };
  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    const s = stamp(engine);
    // The first hearing uses even loudness, so the ONE must be felt, not seen.
    engine.stopAll();
    newStart(); unlight(); // the lights of a tune that was still playing stop with it
    let t = 0.1;
    tune.notes.forEach((n) => { engine.playNote(n.midi, { instrument: 'piano', when: t, dur: n.beats * beat * 0.92, gain: 0.42 }); t += n.beats * beat; });
    play.disabled = true;
    r.scope.later(() => {
      play.disabled = false;
      play.textContent = '🔁 Hear it again';
      if (!advanced(engine, s, t - 0.2)) { r.feedback('Sound did not play. Nothing was scored.'); return; }
      heard = true;
    }, (t + 0.1) * 1000);
  };
  async function choose(i) {
    if (!heard) { r.feedback('Hear the tune first.'); return; }
    if (!(await r.audio())) return;
    chosen = i;
    stones.forEach((s, k) => s.classList.toggle('picked', k === i));
    path.style.setProperty('--bar', i);
    path.classList.add('has-bar');
    stones.forEach((s, k) => s.classList.toggle('before-bar', k < i));
    playTune(i);
    confirm.disabled = false;
  }
  confirm.onclick = () => {
    if (chosen == null) return;
    tries++;
    const listen = [{ label: '🔊 With the real ONE', play: () => playTune(oneIndex) }];
    if (chosen === oneIndex) {
      stones[chosen].classList.add('correct');
      r.done({ ok: true, assisted, title: `ONE is note ${oneIndex + 1}!`, detail: `The first ${oneIndex === 1 ? 'note is a pickup' : `${oneIndex} notes are pickups`} (an anacrusis) — they lead into the strong beat. This tune has ${tune.meter} beats in a bar.`, listen });
      return;
    }
    stones[chosen].classList.add('wrong');
    if (tries >= maxTries) {
      stones[oneIndex].classList.add('correct');
      listen.push({ label: '🔊 With your ONE', play: () => playTune(chosen) });
      r.done({ ok: false, title: `ONE was note ${oneIndex + 1}`, detail: `Hear how the tune leans into note ${oneIndex + 1}: the notes before it are the pickup.`, listen });
      return;
    }
    assisted = true;
    r.feedback(`🧭 ${chosen < oneIndex ? 'Too early — that note still leads in. Try later.' : 'Too late — ONE comes earlier.'}`, 'hint');
  };
  void esc;
}

export default {
  rounds: 4,
  how: () => 'Find the first strong beat after the pickup notes.',
  round,
};
