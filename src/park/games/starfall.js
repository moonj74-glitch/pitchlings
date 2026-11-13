// Starfall Landing — intervals and octaves (decision recorded in HANDOFF.md:
// the rules were never settled before this build).
//  listen ("Where did it land?", Octave): home note, then the star's note;
//    tap the stair where the star landed (1 = home … 8 = octave). The stairs
//    rise left to right so all eight fit on a phone; a first-timer's first
//    button plays a short demo.
//  build ("Tritone Rift", Tritone): build a named or heard jump on a
//    half-step stone grid; the tritone resolves when you land it.
import { el, button, esc, stamp, advanced, pick, instruct } from './kit.js';
import { starfallTargets, rungMidi, rungText, riftTargets, SEMITONE_NAMES, resolutionOf } from './logic.js';
import { midiToName } from '../../core/notes.js';

const STAR = '<svg viewBox="-20 -20 40 40" aria-hidden="true"><path d="M0 -17 L5 -6 L17 -5 L8 3 L11 16 L0 9 L-11 16 L-8 3 L-17 -5 L-5 -6 Z" fill="#facc15" stroke="#b45309" stroke-width="2.5" stroke-linejoin="round"/><circle cx="-4" cy="-2" r="1.8" fill="#1f3b36"/><circle cx="4" cy="-2" r="1.8" fill="#1f3b36"/></svg>';

function listenRound(stage, r) {
  const { engine } = r;
  const targets = starfallTargets(r.level);
  let target;
  do { target = pick(targets, r.rng); } while (targets.length > 1 && target === r.shared.last);
  r.shared.last = target;
  r.probe({ answer: target });
  const home = r.level >= 3 ? pick([57, 60, 62, 64, 65], r.rng) : 60;
  const maxTries = r.practice ? 3 : 2;
  let tries = 0;
  let assisted = false;
  let ready = false;
  let plays = 0;
  const ruled = new Set();

  instruct(stage, '<b>Which step did the star land on?</b>',
    `Step 1 is home. You hear home first, then the star’s note. A miss tells you higher or lower.${r.level <= 1 ? ' Only the bright steps are used at this level.' : ''}`);
  // A staircase rising to the right: every step, home included, is always on screen.
  const wrap = el('div', 'starfall');
  const stairs = el('div', 'sf-stairs');
  const star = el('span', 'sf-star falling', STAR);
  const hand = el('span', 'sf-hand hidden', '👆');
  hand.setAttribute('aria-hidden', 'true');
  const caption = el('p', 'sf-caption', '');
  caption.setAttribute('aria-live', 'polite');
  const rungs = [];
  for (let i = 0; i < 8; i++) {
    const active = targets.includes(i);
    const b = button(`<b>${i + 1}</b>${i === 0 ? '<small>🏠</small>' : i === 7 ? '<small class="sf-oct">octave</small>' : ''}`, `sf-rung${active ? '' : ' off'}`);
    b.style.setProperty('--i', i);
    b.disabled = true;
    b.setAttribute('aria-label', `Step ${i + 1}${i === 0 ? ', home' : i === 7 ? ', octave' : ''}`);
    b.onclick = () => answer(i);
    rungs[i] = b;
    stairs.appendChild(b);
  }
  wrap.append(stairs, star, hand, caption);
  // A first-timer's one big button shows how it works (about five seconds).
  const demoFirst = r.firstTime && !r.shared.demoDone;
  const play = button(demoFirst ? '👀 Show me' : '▶ Drop the star', 'play-btn');
  stage.append(play, wrap);
  const moveStar = (rung, cls) => {
    const b = rungs[rung];
    star.className = `sf-star ${cls ?? ''}`;
    star.style.transform = `translate(${b.offsetLeft + b.offsetWidth / 2 - 19}px, ${b.offsetTop - 33}px)`;
  };
  // The star waits in the sky (top left, above the low steps) where it gives nothing away.
  const hover = () => { star.className = 'sf-star falling'; star.style.transform = ''; };
  const say = (text) => { caption.textContent = text; r.say?.(text); };
  const enable = (on) => rungs.forEach((b, i) => { b.disabled = !on || !targets.includes(i) || ruled.has(i); });

  async function drop() {
    if (!(await r.audio(play))) return;
    enable(false);
    engine.stopAll();
    caption.textContent = '';
    const s = stamp(engine);
    engine.playNote(home, { instrument: 'bell', when: 0.05, dur: 0.8, gain: 0.55 });
    engine.playNote(rungMidi(home, target), { instrument: 'bell', when: 0.95, dur: 1.0, gain: 0.55 });
    plays++;
    moveStar(0, 'at-home');
    r.scope.later(hover, 900);
    play.disabled = true;
    play.textContent = '👂 Listen…';
    r.scope.later(() => {
      if (!advanced(engine, s, 1.8)) { r.feedback('Sound did not play. Tap Drop the star again. Nothing was scored.'); play.disabled = false; play.textContent = '▶ Drop the star'; return; }
      ready = true;
      enable(true);
      const left = r.practice ? 1 : 3 - plays;
      play.disabled = left <= 0;
      play.textContent = left > 0 ? '🔁 Hear it again' : '♪ No replays left';
    }, 1900);
  }

  // The demo uses a different step from the one being asked, so it shows the
  // idea without giving the answer. Nothing in it is scored.
  async function demo() {
    const step = [4, 2, 7, 1].find((k) => targets.includes(k) && k !== target) ?? targets.find((k) => k !== 0 && k !== target) ?? 4;
    const sound = await r.audio(play); // the pictures still play if sound cannot start
    if (!r.scope.active) return;
    play.disabled = true;
    play.textContent = '👀 Watch…';
    r.feedback('');
    engine.stopAll();
    if (sound) {
      engine.playNote(home, { instrument: 'bell', when: 0.05, dur: 0.8, gain: 0.5 });
      engine.playNote(rungMidi(home, step), { instrument: 'bell', when: 1.25, dur: 0.9, gain: 0.5 });
    }
    say('This is home.');
    moveStar(0, 'at-home');
    rungs[0].classList.add('glow');
    r.scope.later(() => { say('The star jumps.'); rungs[0].classList.remove('glow'); moveStar(step, 'at-home'); }, 1250);
    r.scope.later(() => {
      say('Tap where it landed.');
      const b = rungs[step];
      hand.classList.remove('hidden', 'press');
      hand.style.transform = `translate(${b.offsetLeft + b.offsetWidth / 2 - 14}px, ${b.offsetTop + 22}px)`;
    }, 2500);
    r.scope.later(() => { hand.classList.add('press'); rungs[step].classList.add('correct'); moveStar(step, 'landed'); }, 3300);
    r.scope.later(() => {
      hand.classList.add('hidden');
      rungs[step].classList.remove('correct');
      hover();
      say('Your turn!');
      r.shared.demoDone = true;
      play.disabled = false;
      play.textContent = '▶ Drop the star';
      play.onclick = drop;
      play.focus?.({ preventScroll: true });
    }, 4700);
  }
  play.onclick = demoFirst ? demo : drop;

  function answer(i) {
    if (!ready || !r.scope.active) return;
    tries++;
    engine.stopAll();
    engine.playNote(rungMidi(home, i), { instrument: 'bell', dur: 0.7, gain: 0.5 });
    moveStar(i, i === target ? 'landed' : 'missed');
    const listen = [
      { label: '🔊 Home → the star', play: () => { engine.playNote(home, { instrument: 'bell', dur: 0.7, gain: 0.5 }); engine.playNote(rungMidi(home, target), { instrument: 'bell', when: 0.8, dur: 0.9, gain: 0.5 }); } },
      { label: '🔊 Both together', play: () => { engine.playNote(home, { instrument: 'bell', dur: 1.4, gain: 0.4 }); engine.playNote(rungMidi(home, target), { instrument: 'bell', dur: 1.4, gain: 0.4 }); } },
    ];
    if (i === target) {
      rungs[i].classList.add('correct');
      r.done({ ok: true, assisted, title: `Landed on step ${target + 1}!`, detail: `From home that is ${esc(rungText(target))}.${target === 7 ? ' Both notes are called ' + esc(midiToName(home).replace(/\d/, '')) + '.' : ''}`, listen });
      return;
    }
    rungs[i].classList.add('wrong');
    if (tries >= maxTries) {
      enable(false);
      rungs[target].classList.add('correct');
      listen.push({ label: `🔊 Home → your step ${i + 1}`, play: () => { engine.playNote(home, { instrument: 'bell', dur: 0.7, gain: 0.5 }); engine.playNote(rungMidi(home, i), { instrument: 'bell', when: 0.8, dur: 0.9, gain: 0.5 }); } });
      r.done({ ok: false, title: `It landed on step ${target + 1}`, detail: `You picked step ${i + 1}. The star made ${esc(rungText(target))}.`, listen });
      return;
    }
    assisted = true;
    ruled.add(i);
    const higher = target > i;
    for (const k of targets) if ((higher && k < i) || (!higher && k > i)) ruled.add(k);
    enable(true);
    r.feedback(`🧭 ${higher ? 'Higher' : 'Lower'} than step ${i + 1}. Try again — the faded steps are ruled out.`, 'hint');
  }
}

function buildRound(stage, r) {
  const { engine } = r;
  const pool = riftTargets(r.level);
  let target;
  do { target = pick(pool, r.rng); } while (pool.length > 1 && target === r.shared.last);
  // The Tritone appears often: it is this mode's creature.
  if (r.rng() < 0.3) target = 6;
  r.shared.last = target;
  r.probe({ answer: target });
  const home = r.level >= 3 ? pick([55, 57, 60, 62], r.rng) : 60;
  const byEar = r.level >= 3;
  const maxTries = r.practice ? 4 : 2;
  let tries = 0;
  let assisted = false;
  let chosen = null;
  let heardTarget = !byEar;

  instruct(stage, byEar
    ? 'Listen, then <b>build the same jump</b> on the stones.'
    : `Build a <b>${esc(SEMITONE_NAMES[target])}</b>${r.level <= 1 ? ` — ${target} half step${target === 1 ? '' : 's'} up` : ''}.`,
  'Tap a stone to hear it with home, then land the star on the right one.');
  const hear = button(byEar ? '▶ Hear the jump' : '▶ Hear home', 'play-btn');
  const grid = el('div', 'rift-grid');
  const stones = [];
  for (let s = 0; s <= 12; s++) {
    const b = button(`<b>${s === 0 ? 'home' : `+${s}`}</b>${r.practice || r.level <= 1 ? `<small>${esc(SEMITONE_NAMES[s])}</small>` : ''}`, 'rift-stone');
    b.setAttribute('aria-label', s === 0 ? 'home note' : `${s} half steps up`);
    b.onclick = () => choose(s);
    stones.push(b);
    grid.appendChild(b);
  }
  const land = button('🌠 Land the star here', 'ch-btn primary');
  land.disabled = true;
  stage.append(hear, grid, land);

  const dyad = (s, when = 0, dur = 1.1) => {
    engine.playNote(home, { instrument: 'flute', when, dur, gain: 0.38 });
    engine.playNote(home + s, { instrument: 'flute', when, dur, gain: 0.38 });
  };
  hear.onclick = async () => {
    if (!(await r.audio(hear))) return;
    engine.stopAll();
    if (byEar) { engine.playNote(home, { instrument: 'flute', dur: 0.6, gain: 0.45 }); engine.playNote(home + target, { instrument: 'flute', when: 0.7, dur: 0.6, gain: 0.45 }); dyad(target, 1.45); heardTarget = true; }
    else engine.playNote(home, { instrument: 'flute', dur: 0.9, gain: 0.45 });
  };
  async function choose(s) {
    if (!r.scope.active) return;
    if (!(await r.audio())) return;
    if (!heardTarget) { r.feedback('Hear the jump first, then build it.'); return; }
    chosen = s;
    stones.forEach((b, i) => b.classList.toggle('picked', i === s));
    engine.stopAll();
    dyad(s);
    land.disabled = s === 0;
  }
  land.onclick = () => {
    if (chosen == null || !r.scope.active) return;
    tries++;
    engine.stopAll();
    const listen = [
      { label: `🔊 ${SEMITONE_NAMES[target]}`, play: () => dyad(target) },
    ];
    if (chosen === target) {
      stones[chosen].classList.add('correct');
      const res = resolutionOf(target);
      dyad(target, 0, 1.0);
      if (res) {
        engine.playNote(home + res.low, { instrument: 'flute', when: 1.15, dur: 1.2, gain: 0.38 });
        engine.playNote(home + target + res.high, { instrument: 'flute', when: 1.15, dur: 1.2, gain: 0.38 });
        listen.push({ label: '🔊 Tension → resolution', play: () => { dyad(6, 0, 1); engine.playNote(home - 1, { instrument: 'flute', when: 1.1, dur: 1.1, gain: 0.38 }); engine.playNote(home + 7, { instrument: 'flute', when: 1.1, dur: 1.1, gain: 0.38 }); } });
      }
      r.done({ ok: true, assisted, title: `A ${SEMITONE_NAMES[target]}!`, detail: `${target} half steps${target === 6 ? ' — exactly half an octave. ' + esc(res.text) : '.'}`, listen });
      return;
    }
    stones[chosen].classList.add('wrong');
    if (tries >= maxTries) {
      stones[target].classList.add('correct');
      listen.push({ label: `🔊 Yours: ${SEMITONE_NAMES[chosen]}`, play: () => dyad(chosen) });
      r.done({ ok: false, title: `That was a ${SEMITONE_NAMES[chosen]}`, detail: `The ${esc(SEMITONE_NAMES[target])} is ${target} half steps up.`, listen });
      return;
    }
    assisted = true;
    r.feedback(`🧭 ${chosen > target ? 'Too wide — fewer half steps.' : 'Too narrow — more half steps.'}`, 'hint');
    stones.forEach((b, i) => { if ((chosen > target && i >= chosen) || (chosen < target && i <= chosen)) b.classList.add('dim'); });
  };
}

export default {
  rounds: 5,
  how: (variant) => (variant === 'build'
    ? 'Land the star on the jump that is asked for.'
    : 'Hear home, then the star. Tap the step where it landed.'),
  round(stage, r) { (r.variant === 'build' ? buildRound : listenRound)(stage, r); },
};
