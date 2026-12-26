// Off-Beat Hop — decisions recorded in HANDOFF.md.
//  ands (Syncopation): the beat keeps going; tap only on the "and" between
//    beats, where the monkey hops. Taps on the beat are pointed out.
//  puff (Syncopuff): read and tap back syncopated rhythms (notes that start
//    off the beat and are held across it), using the rhythm staff.
import { el, button, esc, tapPad, heardAt, stamp, advanced, starts, pick, instruct } from './kit.js';
import { scoreOffbeats } from './logic.js';
import { buildNotation, renderNotationSvg } from '../../game/notation.js';
import { scoreTapBack, gradeOf } from '../../game/rhythm.js';

function andsRound(stage, r) {
  const { engine } = r;
  const newStart = starts(r);
  const bpm = r.level <= 1 ? 80 : r.level === 2 ? 96 : 112;
  const beat = 60 / bpm;
  const beats = 8;
  let taps = [];
  let first = 0;
  let listening = false;

  instruct(stage, 'Tap on every <b>“and”</b> — in between the clicks.',
    'Count “1 and 2 and…”. The clicks are on the numbers. After one bar of counting, tap only the “ands” for 8 beats.');
  const lane = el('div', 'and-lane', Array.from({ length: 8 }, (_, i) => `<span class="al-beat">${(i % 4) + 1}</span><span class="al-and">&amp;</span>`).join(''));
  const play = button('▶ Start the beat', 'play-btn');
  const pad = tapPad('🐒 Hop on “and”', { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => { if (listening) { taps.push(t); } } });
  pad.classList.add('hidden');
  stage.append(lane, play, pad);
  const cells = [...lane.children];

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const later = newStart();
    taps = [];
    cells.forEach((c) => c.classList.remove('lit', 'hint'));
    const s = stamp(engine);
    const startAt = 0.3 + 4 * beat;
    for (let i = 0; i < 4 + beats; i++) {
      const a = engine.playTick({ when: 0.3 + i * beat, high: i % 4 === 0, gain: 0.5 });
      if (i === 4) first = heardAt(engine, a);
      if (i >= 4) {
        const k = i - 4;
        later(() => cells[k * 2]?.classList.add('lit'), Math.max(0, heardAt(engine, a) - performance.now()));
        if (r.practice) {
          engine.playNote(79, { instrument: 'pluck', when: 0.3 + (i + 0.5) * beat, dur: 0.08, gain: 0.18 });
          later(() => cells[k * 2 + 1]?.classList.add('hint'), Math.max(0, heardAt(engine, a) + beat * 500 - performance.now()));
        }
      }
    }
    r.probe({ taps: Array.from({ length: beats }, (_, i) => first + (i + 0.5) * beat * 1000) });
    play.disabled = true;
    pad.classList.remove('hidden');
    pad.textContent = '👂 1 and 2 and 3 and 4 and…';
    later(() => {
      if (!advanced(engine, s, startAt - 0.5)) { r.feedback('Sound did not play. Start again. Nothing was scored.'); play.disabled = false; return; }
      listening = true;
      pad.textContent = '🐒 Hop on every “and”!';
      pad.focus({ preventScroll: true });
    }, (startAt - beat * 0.3) * 1000);
    later(finish, (startAt + beats * beat + 0.6) * 1000);
  };
  function finish() {
    if (!listening) return;
    listening = false;
    if (!taps.length) { r.feedback('No taps — start again and hop between the clicks. Nothing was scored.'); play.disabled = false; pad.classList.add('hidden'); return; }
    const res = scoreOffbeats(taps, first, beat * 1000, beats);
    r.done({ ok: res.ok, title: res.ok ? 'Off-beat expert!' : res.onBeat > 1 ? 'Some hops landed on the beat' : 'Keep hopping between the clicks',
      detail: `${res.hits} of ${beats} “and”s hit${res.onBeat ? `; ${res.onBeat} tap${res.onBeat === 1 ? ' was' : 's were'} on the beat instead` : ''}. Accents on the “and” are what make rhythms syncopated.`,
      listen: [{ label: '🔊 Beats with “and”s', play: () => { for (let i = 0; i < 8; i++) { engine.playTick({ when: i * beat, high: i % 4 === 0, gain: 0.45 }); engine.playNote(79, { instrument: 'pluck', when: (i + 0.5) * beat, dur: 0.1, gain: 0.45 }); } } }] });
  }
}

// Syncopated patterns (beats per tapped note). Each sums to 4 beats.
const PUFF_PATTERNS = [
  [[1, 0.5, 1, 0.5, 1], [0.5, 1, 0.5, 1, 1]],
  [[0.5, 1, 0.5, 1, 1], [1, 0.5, 1, 0.5, 1], [0.5, 0.5, 1, 1, 1]],
  [[0.5, 1, 1, 0.5, 1], [0.5, 1, 0.5, 0.5, 0.5, 1], [1, 0.5, 1, 1, 0.5]],
];
function puffRound(stage, r) {
  const { engine } = r;
  const newStart = starts(r);
  const pattern = pick(PUFF_PATTERNS[Math.min(2, r.level - 1)], r.rng);
  const bpm = r.level >= 3 ? 100 : 88;
  const beat = 60 / bpm;
  const tokens = pattern.map((b) => ({ beats: b, note: true }));
  const model = buildNotation(tokens);
  let refTimes = [];
  let taps = [];
  let listening = false;

  instruct(stage, 'Listen, then <b>tap the rhythm back</b>.',
    'Syncopuff puffs up <b>off the beat</b> and stays puffed <b>across</b> it. The staff lights up as it plays.');
  const notation = el('div', 'notation', renderNotationSvg(model) + '<div class="notation-caption">rhythm staff · a note that starts on an “and” and lasts over the next beat is syncopated</div>');
  const play = button('▶ Play the rhythm', 'play-btn');
  const pad = tapPad(`☁️ Tap it back (${pattern.length} taps)`, { latencyMs: r.settings.inputLatencyMs || 0, onDown: (t) => tap(t) });
  pad.classList.add('hidden');
  stage.append(notation, play, pad);
  const light = (i, cls) => notation.querySelector(`#nev-${i}`)?.classList.add(cls);

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const later = newStart();
    notation.querySelectorAll('.nev').forEach((g) => g.classList.remove('lit', 'tapped'));
    taps = []; refTimes = [];
    const s = stamp(engine);
    for (let i = 0; i < 4; i++) engine.playTick({ when: 0.3 + i * beat, high: i === 0, gain: 0.35 });
    let t = 0.3 + 4 * beat;
    pattern.forEach((b, i) => {
      const a = engine.playTick({ when: t, high: i === 0, gain: 0.55 });
      refTimes.push(heardAt(engine, a));
      later(() => light(i, 'lit'), Math.max(0, heardAt(engine, a) - performance.now()));
      t += b * beat;
    });
    for (let i = 0; i < 4; i++) engine.playTick({ when: 0.3 + (4 + i) * beat, high: false, gain: 0.12 });
    r.probe({ taps: [...refTimes] });
    play.disabled = true;
    pad.classList.remove('hidden');
    pad.textContent = '👂 Listen…';
    later(() => {
      if (!advanced(engine, s, t - 0.2)) { r.feedback('Sound did not play. Play it again. Nothing was scored.'); play.disabled = false; return; }
      listening = true;
      pad.textContent = `☁️ Your turn (${pattern.length} taps)`;
      pad.focus({ preventScroll: true });
      later(finish, (4 * beat * 1.6 + 3) * 1000);
    }, (t + 0.3) * 1000);
  };
  function tap(t) {
    if (!listening) return;
    taps.push(t);
    light(taps.length - 1, 'tapped');
    if (taps.length >= pattern.length) finish();
  }
  function finish() {
    if (!listening) return;
    listening = false;
    if (taps.length < 2) { r.feedback('Tap the whole rhythm back. Nothing was scored.'); play.disabled = false; play.textContent = '▶ Play it again'; return; }
    const res = scoreTapBack(refTimes, taps);
    const g = gradeOf(res.score);
    const complete = taps.length === pattern.length;
    r.done({ ok: complete && res.score >= 0.6, title: complete ? g.label : `${taps.length} of ${pattern.length} taps`,
      detail: `Timing score ${Math.round(res.score * 100)}%. The puffs that start on an “and” and carry over the next beat are the syncopation.`,
      listen: [{ label: '🔊 The rhythm', play: () => { let t = 0; pattern.forEach((b, i) => { engine.playTick({ when: t, high: i === 0, gain: 0.55 }); t += b * beat; }); } }] });
  }
}

export default {
  rounds: 4,
  how: (variant) => (variant === 'puff'
    ? 'Listen, then tap back rhythms that push across the beat.'
    : 'Tap in between the clicks, on every “and”.'),
  round(stage, r) { (r.variant === 'puff' ? puffRound : andsRound)(stage, r); },
};
