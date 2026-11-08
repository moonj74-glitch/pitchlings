// Challenge runner: runs the four milestone challenge types as DOM overlays
// on top of the 3D world. Every round records stats; success earns a creature
// (rarity rolled from performance) plus resources.
import { BOTH_NAMES, SHARP_NAMES, FLAT_NAMES, midiToName, midiToFreq, analyzeFreq, centsBetween, clampMidi } from '../core/notes.js';
import { INSTRUMENTS } from '../audio/engine.js';
import { difficultyLevel, recordRound, recordAttempt, getStats, accuracy, avgResponseMs } from './stats.js';
import { rollRarity, awardForPerformance, addCreature, checkAchievements, ACHIEVEMENTS, RARITY_MULTIPLIER } from './rewards.js';
import { patternForLevel, bpmForLevel, scoreTapBack, scoreSteadyBeat, gradeOf } from './rhythm.js';

const $ = (sel) => document.querySelector(sel);
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const NOTE_POOL_BY_LEVEL = [
  ['piano', 'flute'],
  ['piano', 'flute', 'bell'],
  ['piano', 'flute', 'bell', 'pluck'],
  ['piano', 'flute', 'bell', 'pluck', 'voice'],
  INSTRUMENTS.filter((i) => i !== 'click'),
];
const OCTAVES_BY_LEVEL = [[4, 5], [3, 5], [3, 6], [2, 6], [2, 7]];
const PAR_MS = [7000, 6000, 4500, 3200, 2400];
const SING_TOL_CENTS = 50;
const SING_HOLD_MS = [900, 900, 1000, 1100, 1200];

export function startChallenge(creature, ctx) {
  const { engine, state, save, toast } = ctx;
  const overlay = $('#challenge-overlay');
  const body = $('#ch-body');
  const title = $('#ch-title');
  title.textContent = `${creature.emoji} ${creature.name}`;
  overlay.classList.remove('hidden');
  ctx.setFrozen(true);

  const level = difficultyLevel(state, creature.challenge.type);
  const rounds = creature.challenge.rounds;
  let roundIdx = 0;
  let correct = 0;
  let responseMsTotal = 0;
  let responseCount = 0;
  let finished = false;

  const closeBtn = $('#ch-close');
  const onClose = () => { cleanup(); overlay.classList.add('hidden'); ctx.setFrozen(false); ctx.onChallengeEnd?.(); };
  closeBtn.onclick = onClose;

  function cleanup() {
    ctx.stopMic?.();
    closeBtn.onclick = null;
  }

  function dots() {
    const d = el('div', 'ch-rounds');
    for (let i = 0; i < rounds; i++) {
      const dot = el('span', 'dot');
      if (i < roundIdx) dot.classList.add('ok');
      if (i === roundIdx) dot.classList.add('now');
      d.appendChild(dot);
    }
    return d;
  }

  function feedback(text, cls = '') {
    const f = body.querySelector('.ch-feedback');
    if (f) { f.textContent = text; f.className = `ch-feedback ${cls}`; }
  }

  function endChallenge() {
    if (finished) return;
    finished = true;
    const type = creature.challenge.type;
    const acc = rounds > 0 ? correct / rounds : 0;
    const avg = responseCount > 0 ? responseMsTotal / responseCount : null;
    const speedFactor = avg == null ? 0.5 : (avg <= PAR_MS[level - 1] ? 1 : Math.max(0, 1 - (avg - PAR_MS[level - 1]) / (PAR_MS[level - 1] * 2)));
    const performance = Math.min(1, 0.65 * acc + 0.35 * speedFactor);
    const success = acc >= 0.6;
    recordAttempt(state, type, success);
    ctx.stopMic?.();

    body.innerHTML = '';
    body.appendChild(el('div', 'ch-instructions', success
      ? `<b>You befriended ${creature.name}!</b> 🎉<br/>Accuracy: ${Math.round(acc * 100)}%`
      : `Not quite this time — but every musician retries. 💪<br/>Accuracy: ${Math.round(acc * 100)}% — try again!`));

    if (success) {
      const rng = ctx.rng ?? Math.random;
      const rarity = rollRarity({ next: () => (typeof rng === 'function' ? rng() : rng.next()), weighted: (entries) => {
        const total = entries.reduce((s, [, w]) => s + w, 0);
        let r = (typeof rng === 'function' ? rng() : rng.next()) * total;
        for (const [v, w] of entries) { r -= w; if (r <= 0) return v; }
        return entries[entries.length - 1][0];
      } }, performance);
      const creatureEntry = addCreature(state.collection, {
        speciesId: creature.id, rarity, caughtAt: Date.now(), source: type, performance: Math.round(performance * 100) / 100,
      });
      const award = awardForPerformance(performance);
      const bonus = Math.round((RARITY_MULTIPLIER[rarity] - 1) * 3);
      state.resources.shards += award.shards + bonus;
      state.resources.notes += award.notes;
      const newAch = checkAchievements(state, new Set(state.collection.map((c) => c.speciesId)).size, ctx.allSpeciesCount());
      save();
      ctx.onRewards?.();
      const card = el('div', 'ch-instructions');
      card.innerHTML = `
        <div style="font-size:44px">${creature.emoji}</div>
        <div style="font-size:20px;font-weight:bold">${creature.name} joined your collection!</div>
        <div class="rarity-${rarity}" style="font-weight:bold;text-transform:capitalize">${rarity}</div>
        <div style="margin-top:6px">+${award.shards + bonus} ⭐ &nbsp; +${award.notes} 🎵</div>`;
      body.appendChild(card);
      const demoBtn = el('button', 'ch-btn', `🔊 Hear ${creature.name}'s sound`);
      demoBtn.onclick = () => ctx.playCreatureDemo(creature);
      body.appendChild(demoBtn);
      for (const a of newAch) toast(`🏆 Achievement: ${a}`, 'good');
      toast(`${creature.emoji} ${creature.name} (${rarity}) caught!`, 'good');
    } else {
      state.resources.shards += 2;
      state.resources.notes += 1;
      save();
      ctx.onRewards?.();
      body.appendChild(el('div', 'ch-instructions', '+2 ⭐ +1 🎵 for practicing'));
    }

    const actions = el('div', 'ch-actions');
    const again = el('button', 'ch-btn primary', success ? 'Play again' : 'Try again');
    again.onclick = () => { cleanup(); overlay.classList.add('hidden'); startChallenge(creature, ctx); };
    const leave = el('button', 'ch-btn', 'Keep exploring');
    leave.onclick = onClose;
    actions.append(again, leave);
    body.appendChild(actions);
  }

  function nextRound() {
    if (roundIdx >= rounds) { endChallenge(); return; }
    body.innerHTML = '';
    body.appendChild(dots());
    const instr = el('div', 'ch-instructions');
    body.appendChild(instr);
    const fb = el('div', 'ch-feedback');
    body.appendChild(fb);
    const type = creature.challenge.type;
    if (type === 'noteId') runNoteId(instr, fb);
    else if (type === 'rhythm') runRhythm(instr, fb);
    else if (type === 'singMatch') runSing(instr, fb, false);
    else if (type === 'singMemory') runSing(instr, fb, true);
  }

  function finishRound(ok, responseMs = null) {
    recordRound(state, creature.challenge.type, { correct: ok, responseMs });
    if (ok) correct++;
    if (responseMs != null) { responseMsTotal += responseMs; responseCount++; }
    save();
    roundIdx++;
    setTimeout(nextRound, ok ? 900 : 1600);
  }

  // ================= NOTE IDENTIFICATION =================
  function runNoteId(instr, fb) {
    const [lo, hi] = OCTAVES_BY_LEVEL[level - 1];
    const octave = lo + Math.floor(Math.random() * (hi - lo + 1));
    const pc = Math.floor(Math.random() * 12);
    const midi = octave * 12 + pc + 12; // midi = (octave+1)*12 + pc
    const instrument = NOTE_POOL_BY_LEVEL[level - 1][Math.floor(Math.random() * NOTE_POOL_BY_LEVEL[level - 1].length)];
    const replaysAllowed = level < 4;
    let playCount = 0;
    let playedAt = 0;

    instr.innerHTML = `Round ${roundIdx + 1}/${rounds} · Level ${level}<br/>
      🔊 Listen to the note, then choose its <b>name</b> and <b>octave</b>.<br/>
      <small>No reference note is played — trust your ears! 👂</small>`;

    const playBtn = el('button', 'play-btn', '▶ Play the note');
    const grid = el('div', 'note-grid');
    const octRow = el('div', 'octave-row hidden');
    let chosenPc = null;

    const play = () => {
      playCount++;
      playedAt = performance.now();
      engine.playNote(midi, { instrument, dur: 1.4, gain: 0.6 });
      if (!replaysAllowed) { playBtn.disabled = true; playBtn.textContent = '♪ played once'; }
      else playBtn.textContent = `▶ Hear it again (${Math.max(0, 3 - playCount)} left)`;
      if (playCount >= 3) playBtn.disabled = true;
    };
    playBtn.onclick = play;

    BOTH_NAMES.forEach((name, pcIdx) => {
      const b = el('button', 'note-btn', name);
      b.onclick = () => {
        chosenPc = pcIdx;
        grid.querySelectorAll('.note-btn').forEach((x) => (x.style.outline = ''));
        b.style.outline = '3px solid #ffd166';
        octRow.classList.remove('hidden');
      };
      grid.appendChild(b);
    });
    for (let o = lo; o <= hi; o++) {
      const b = el('button', 'octave-btn', `Octave ${o}`);
      b.onclick = () => {
        if (chosenPc == null) { fb.textContent = 'Pick a note name first!'; fb.className = 'ch-feedback bad'; return; }
        const resp = performance.now() - playedAt;
        const actualOctave = Math.floor(midi / 12) - 1;
        const pcOk = chosenPc === ((midi % 12) + 12) % 12;
        const octOk = o === actualOctave;
        grid.querySelectorAll('.note-btn').forEach((x, i) => {
          if (i === ((midi % 12) + 12) % 12) x.classList.add('correct');
        });
        b.classList.add(octOk ? 'correct' : 'wrong');
        if (pcOk && octOk) {
          fb.textContent = `✨ ${midiToName(midi)} — exactly right! (${(resp / 1000).toFixed(1)}s)`;
          fb.className = 'ch-feedback good';
          finishRound(true, resp);
        } else if (pcOk) {
          fb.textContent = `Close! ${midiToName(midi)} was right, but it was octave ${actualOctave}.`;
          fb.className = 'ch-feedback bad';
          finishRound(false, resp);
        } else {
          fb.textContent = `It was ${midiToName(midi)}. Listen for the letter name! 👂`;
          fb.className = 'ch-feedback bad';
          finishRound(false, resp);
        }
        grid.querySelectorAll('button').forEach((x) => (x.disabled = true));
        octRow.querySelectorAll('button').forEach((x) => (x.disabled = true));
        playBtn.disabled = true;
      };
      octRow.appendChild(b);
    }

    body.append(playBtn, grid, octRow);
    play(); // auto-play once per round (the note IS the challenge; no reference before it)
  }

  // ================= RHYTHM =================
  function runRhythm(instr, fb) {
    const lvl = Math.max(1, level);
    const steadyMode = lvl >= 3 && roundIdx % 2 === 1; // alternate "keep the beat" rounds at higher levels
    const bpm = bpmForLevel(lvl);
    const pattern = patternForLevel(lvl, { pick: (arr) => arr[Math.floor(Math.random() * arr.length)] });
    const beat = 60 / bpm;

    instr.innerHTML = steadyMode
      ? `Round ${roundIdx + 1}/${rounds} · ${bpm} BPM<br/>▶ Follow the steady beat — tap the pad <b>in time</b> with each tick (8 taps).`
      : `Round ${roundIdx + 1}/${rounds} · ${bpm} BPM<br/>▶ Listen to the rhythm (with a 4-beat count-in), then <b>tap it back</b>.`;

    const playBtn = el('button', 'play-btn', '▶ Play the rhythm');
    const pad = el('div', 'tap-pad hidden', steadyMode ? '🥁 Tap in time!' : '🥁 Tap it back!');
    const dotsRow = el('div', 'beat-dots');
    body.append(playBtn, dotsRow, pad);

    let refTimes = null;
    let tapTimes = [];
    let listening = false;
    let timeoutId = null;

    playBtn.onclick = () => {
      playBtn.disabled = true;
      tapTimes = [];
      pad.classList.remove('hidden');
      // 4-beat count-in, then the pattern.
      for (let i = 0; i < 4; i++) engine.playTick({ when: 0.4 + i * beat, high: i === 0, gain: 0.35 });
      const start = 0.4 + 4 * beat;
      let acc = start;
      refTimes = [];
      if (steadyMode) {
        for (let i = 0; i < 8; i++) {
          engine.playTick({ when: acc + i * beat, high: i % 4 === 0, gain: 0.5 });
          refTimes.push(engine.perfTimeFor(engine.now() + acc + i * beat));
        }
        listening = true;
        pad.textContent = '🥁 Tap in time!';
        timeoutId = setTimeout(evaluate, (start + 8 * beat + 2.5) * 1000);
      } else {
        for (let i = 0; i < pattern.length; i++) {
          engine.playTick({ when: acc, high: i === 0, gain: 0.5 });
          refTimes.push(engine.perfTimeFor(engine.now() + acc));
          acc += pattern[i] * beat;
        }
        const totalMs = (acc - start) * 1000;
        setTimeout(() => {
          listening = true;
          pad.textContent = `🥁 Your turn! (${pattern.length} taps)`;
          timeoutId = setTimeout(evaluate, totalMs * 1.6 + 3000);
        }, (acc - start + 0.35) * 1000);
      }
    };

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!listening) return;
      const t = performance.now() - (state.settings.inputLatencyMs || 0);
      tapTimes.push(t);
      pad.classList.add('hit');
      setTimeout(() => pad.classList.remove('hit'), 90);
      // Light the corresponding beat dot.
      const idx = tapTimes.length - 1;
      if (dotsRow.children[idx]) dotsRow.children[idx].classList.add('lit');
      if (!steadyMode && tapTimes.length >= pattern.length) setTimeout(evaluate, 250);
    });

    function evaluate() {
      if (!listening) return;
      listening = false;
      clearTimeout(timeoutId);
      if (tapTimes.length < 2) {
        fb.textContent = 'Tap along with the pad! Try again.';
        fb.className = 'ch-feedback bad';
        finishRound(false);
        return;
      }
      let res;
      if (steadyMode) res = scoreSteadyBeat(tapTimes, bpm, { inputLatencyMs: state.settings.inputLatencyMs });
      else res = scoreTapBack(refTimes, tapTimes, { inputLatencyMs: state.settings.inputLatencyMs });
      const g = gradeOf(res.score);
      fb.textContent = `${g.label} (score ${Math.round(res.score * 100)}%)`;
      fb.className = `ch-feedback ${g.cls}`;
      finishRound(res.score >= 0.6, null);
    }
  }

  // ================= SINGING (mic) =================
  async function runSing(instr, fb, fromMemory) {
    const range = state.settings.vocalRange;
    const lo = Math.max(45, range.low), hi = Math.min(96, range.high);
    const target = lo + Math.floor(Math.random() * (hi - lo + 1));
    const levelHold = SING_HOLD_MS[level - 1] ?? 1000;

    instr.innerHTML = fromMemory
      ? `Round ${roundIdx + 1}/${rounds} · Level ${level}<br/>
         🎼 The note is <b style="font-size:30px;color:#ffd166">${midiToName(target, 'both')}</b><br/>
         <small>Sing it <b>from memory</b> — no reference is played — and hold it steady. No peeking at a piano! 😉</small>`
      : `Round ${roundIdx + 1}/${rounds} · Level ${level}<br/>
         🔊 First <b>listen</b> to the note, then <b>sing it back</b> and hold it steady.`;

    const hearBtn = el('button', 'play-btn', '▶ Hear the note');
    const singBtn = el('button', 'ch-btn primary hidden', '🎙️ Sing it now');
    const meterWrap = el('div', 'meter-wrap hidden');
    const label = el('div', 'meter-label', '—');
    const meter = el('div', 'meter');
    const targetZone = el('div', 'meter-target');
    const needle = el('div', 'meter-needle');
    meter.append(targetZone, needle);
    const holdBar = el('div', 'hold-bar');
    const holdFill = el('div', 'hold-fill');
    holdBar.appendChild(holdFill);
    meterWrap.append(label, meter, holdBar);
    body.append(hearBtn, singBtn, meterWrap);

    if (fromMemory) {
      hearBtn.classList.add('hidden');
      singBtn.classList.remove('hidden');
    } else {
      hearBtn.onclick = () => {
        engine.playNote(target, { instrument: 'flute', dur: 1.6, gain: 0.6 });
        hearBtn.textContent = '▶ Hear it again';
        singBtn.classList.remove('hidden');
      };
      engine.playNote(target, { instrument: 'flute', dur: 1.6, gain: 0.6 });
    }

    singBtn.onclick = async () => {
      singBtn.disabled = true;
      const tracker = await ctx.ensureMic();
      if (!tracker) {
        // Permission denied / unsupported: fallback activity is shown by ctx.
        fb.textContent = 'Microphone unavailable — the piano playground is open instead.';
        fb.className = 'ch-feedback bad';
        finishRound(false);
        return;
      }
      meterWrap.classList.remove('hidden');
      singBtn.classList.add('hidden');
      const targetFreq = midiToFreq(target);
      let holdMs = 0;
      let lastT = performance.now();
      let done = false;
      const startedAt = performance.now();

      tracker.onPitch = (p) => {
        if (done) return;
        const now = performance.now();
        const dt = now - lastT;
        lastT = now;
        if (!p) {
          label.textContent = '🎙️ sing…';
          needle.style.left = '50%';
          holdMs = Math.max(0, holdMs - dt * 0.5);
          holdFill.style.width = `${(holdMs / levelHold) * 100}%`;
          return;
        }
        const cents = centsBetween(targetFreq, p.rawFreq);
        const clamped = Math.max(-100, Math.min(100, cents));
        needle.style.left = `${50 + clamped / 2}%`;
        const inTune = Math.abs(cents) <= SING_TOL_CENTS;
        const verdict = inTune ? '✅ in tune!' : cents > 0 ? '🔺 a bit sharp' : '🔻 a bit flat';
        label.textContent = `${p.nameBoth} (${Math.round(cents)}¢) ${verdict}`;
        label.style.color = inTune ? '#6ee7a0' : cents > 0 ? '#ffd166' : '#7ec8ff';
        if (inTune) {
          holdMs += dt;
          if (holdMs >= levelHold) {
            done = true;
            fb.textContent = `✨ Beautiful ${midiToName(target)} — held steady! (${((now - startedAt) / 1000).toFixed(1)}s)`;
            fb.className = 'ch-feedback good';
            finishRound(true, now - startedAt);
            return;
          }
        } else {
          holdMs = Math.max(0, holdMs - dt * 1.5);
        }
        holdFill.style.width = `${Math.min(100, (holdMs / levelHold) * 100)}%`;
        if (now - startedAt > 12000 && !done) {
          done = true;
          fb.textContent = `So close! Aim for ${midiToName(target, 'both')} — listen for its color. Try again!`;
          fb.className = 'ch-feedback bad';
          finishRound(false, now - startedAt);
        }
      };
    };
  }

  nextRound();
}
