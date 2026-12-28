// Vocal Technique — directive M: player-visible technique practice modes built
// on the existing pitch core. Targets come from core/comfort.js: starter notes that count in any
// octave, or the player's own comfortable range if they chose to set one (never required).
//
// DRAFT — awaiting Jason's confirmation: all player-facing wording in these
// modes carries the repo's DRAFT marker convention — code comments here and in
// core/practice.js, and a visible DRAFT tag on every voice-range display
// (voiceTypeLabels). The DRAFT VOICE_RANGES values and names are not altered.
//
// sustain variant ("Hold it steady"): hold one note in tune until the bar
//   fills — scoreSustain, same hold rules as the Sing It Back challenge.
// slide variant ("Slide between notes"): glide from one note to another,
//   in tune at both ends — scoreSlide.
// breath variant ("One breath timing"): keep one note going on a single
//   breath, gapless and steady — scoreBreath.
//
// Microphone input arrives via r.ensureMic — the same verified pitch detector
// (YIN + PitchSmoother) the Sing It Back challenge uses. HONESTY NOTE: the
// live mic path is NOT covered by in-game browser tests (the e2e suite is not
// run for this build); every scoring rule is unit-tested in
// tests/practice.test.js, and microphone/device failure is never scored
// (retry instead, as in runSing).
import { waitForModel, captureLive, releaseCapture, el, button, esc, starts, instruct } from './kit.js';
import { midiToName } from '../../core/notes.js';
import {
  pickInRange, slidePair, voiceTypeLabels,
  scoreSustain, scoreSlide, scoreBreath,
  holdMsForLevel, slideStepsForLevel, breathMsForLevel,
} from '../../core/practice.js';
import { STARTER_RANGE, ANY_OCTAVE_NOTE, comfortRange, foldToTarget, octaveSaid, distanceThatFits } from '../../core/comfort.js';

// What to say under a target: the personal range's voice types (DRAFT labels), or simply that any octave is fine.
const targetNote = (range, midi) => (range.personal ? `in your range: ${esc(voiceTypeLabels(midi).join(', ')) || 'your own notes'}` : ANY_OCTAVE_NOTE);
// Starter notes count in any octave; a personal range is matched exactly.
const heard = (range, frames, midi, anchor) => (range.personal ? { frames, octaves: 0 } : foldToTarget(frames, midi, anchor));

// A personal range too small for this exercise is fine: offer the starter notes for this round instead of a dead end.
function offerStarter(stage, r, title, start) {
  instruct(stage, `<b>${title}</b>`, 'You can play this round with the starter notes, in whichever octave feels easy. Your own range stays as you set it.');
  const go = button('🎵 Use the starter notes', 'ch-btn primary');
  go.onclick = () => {
    if (!r.scope.active) return;
    r.feedback('');
    stage.replaceChildren();
    start({ ...STARTER_RANGE, personal: false });
    stage.querySelector('.play-btn')?.focus?.();
    r.say?.(stage.querySelector('.game-instr')?.textContent + ' ' + ANY_OCTAVE_NOTE);
  };
  const settings = button('🎙️ Change my range (optional)', 'ch-btn');
  settings.onclick = () => r.openMicDialog?.();
  stage.append(go, settings);
  r.feedback('Nothing has been scored.');
}

// Shared microphone runner for the three technique variants. `cfg`:
//   reference  — MIDI notes played as the model (hear button + listen-back)
//   score      — frames => result object from core/practice.js
//   deadlineMs — hard stop for the listening window
//   earlyWin   — optional result => true to finish early on success
//   onTick     — optional result => void, live feedback while singing
//   probe      — data for the automated-test probe hook
//   titles     — { ok, bad } verdict titles; details built from the result
function micRound(stage, r, cfg) {
  const { engine } = r;
  const hearBtn = button('▶ Hear the note', 'play-btn');
  const singBtn = button('🎙️ Sing now', 'ch-btn primary');
  singBtn.disabled = true;
  const settingsBtn = button('🎙️ Microphone settings', 'ch-btn hidden');
  settingsBtn.onclick = () => r.openMicDialog?.();
  const label = el('div', 'game-note', '—');
  const bar = el('div', 'hold-bar');
  const fill = el('div', 'hold-fill');
  bar.appendChild(fill);
  bar.style.display = 'none';
  stage.append(hearBtn, singBtn, settingsBtn, label, bar);
  r.probe(cfg.probe);

  let frames = [];
  let finished = false;
  let tracker = null;
  const onPitch = (p) => {
    if (finished || !r.scope.active) return;
    if (p && Number.isFinite(p.midi) && Number.isFinite(p.rawFreq) && p.rawFreq > 0) {
      frames.push({ t: performance.now(), midi: p.midi, cents: p.cents, rawFreq: p.rawFreq });
      label.textContent = `${p.nameBoth} ${Math.round(p.cents)}¢`;
    } else {
      label.textContent = '♪ sing…';
    }
  };
  const detach = () => releaseCapture(r, tracker, onPitch);

  const retry = (message) => {
    if (!r.scope.active) return;
    finished = true;
    detach();
    bar.style.display = 'none';
    r.feedback(`${message} This round was not scored.`);
    singBtn.disabled = false;
    singBtn.textContent = '🎙️ Try the microphone again';
    hearBtn.disabled = false;
    settingsBtn.classList.remove('hidden');
  };

  const finish = () => {
    if (finished || !r.scope.active) return;
    if (!captureLive(tracker, onPitch)) { retry('Microphone capture was interrupted. Reconnect when ready.'); return; }
    const res = cfg.score(frames);
    if (res.enough === false || (res.frames ?? 0) < 3) {
      retry('No clear sung note was measured. Check the microphone and try again.');
      return;
    }
    finished = true;
    detach();
    bar.style.display = 'none';
    r.done({
      ok: res.ok,
      title: res.ok ? cfg.titles.ok : cfg.titles.bad,
      detail: res.ok ? cfg.detailOk(res) : cfg.detailBad(res),
      listen: [{
        label: '🔊 Hear the model',
        play: () => {
          engine.stopAll();
          cfg.reference.forEach((m, i) => engine.playNote(m, { instrument: 'flute', when: 0.05 + i * 0.9, dur: 1.2, gain: 0.5 }));
        },
      }],
    });
  };

  hearBtn.onclick = async () => {
    if (hearBtn.disabled || !(await r.audio(hearBtn)) || !r.scope.active) return;
    engine.stopAll();
    waitForModel(r, hearBtn, singBtn, 1.25 + (cfg.reference.length - 1) * 0.9, () => {
      cfg.reference.forEach((m, i) => engine.playNote(m, { instrument: 'flute', when: 0.05 + i * 0.9, dur: 1.2, gain: 0.5 }));
    });
    hearBtn.textContent = '🔁 Hear it again';
  };

  const newStart = starts(r); // a retry must not be ended by the deadline of the try before it
  singBtn.onclick = async () => {
    if (!r.scope.active || singBtn.disabled) return;
    singBtn.disabled = true;
    hearBtn.disabled = true;
    settingsBtn.classList.add('hidden');
    r.feedback('Connecting the microphone…');
    try { tracker = await r.ensureMic?.(); } catch { tracker = null; }
    if (!r.scope.active) return;
    if (!tracker) { retry('Microphone unavailable. Retry, or open the microphone settings.'); return; }
    frames = [];
    finished = false;
    label.textContent = '♪ sing…';
    bar.style.display = '';
    fill.style.width = '0%';
    tracker.onPitch = onPitch;
    const later = newStart();
    r.scope.onCleanup(detach);
    later(finish, cfg.deadlineMs);
    const poll = () => {
      if (finished || !r.scope.active) return;
      if (!captureLive(tracker, onPitch)) { retry('Microphone capture was interrupted. Reconnect when ready.'); return; }
      const res = cfg.score(frames);
      cfg.onTick?.(res, fill, label);
      if (cfg.earlyWin?.(res)) { finish(); return; }
      later(poll, 400);
    };
    later(poll, 400);
  };
}

function sustainRound(stage, r, range) {
  const target = pickInRange(range, r.rng);
  const holdMs = holdMsForLevel(r.level);
  const name = midiToName(target, 'both');
  instruct(stage, `<b>Hold ${esc(name)} steady</b> until the bar fills.`,
    `Hear the note, then sing it and keep it in tune. The bar fills while you hold it steady and drains when you drift. `
    + `The microphone measures your pitch locally — nothing is recorded.`);
  // Range display built from the DRAFT VOICE_RANGES — visible DRAFT marker.
  stage.appendChild(el('p', 'game-note',
    `Target ${esc(name)} — ${targetNote(range, target)}`));
  micRound(stage, r, {
    reference: [target],
    probe: { answer: target, holdMs },
    score: (frames) => { const h = heard(range, frames, target); return { ...scoreSustain(h.frames, target, { holdMs }), octaves: h.octaves }; },
    deadlineMs: 12000,
    earlyWin: (res) => res.ok,
    onTick: (res, fill) => { fill.style.width = `${Math.min(100, (res.heldMs / holdMs) * 100)}%`; },
    titles: { ok: `Held ${name} steady!`, bad: 'The note wobbled' },
    detailOk: (res) => `You held ${esc(name)} in tune for ${(res.heldMs / 1000).toFixed(1)} seconds.${octaveSaid(res.octaves)}`,
    detailBad: (res) => `You held ${esc(name)} in tune for ${(res.heldMs / 1000).toFixed(1)} of ${(holdMs / 1000).toFixed(1)} seconds. Keep the pitch steady and try again.`,
  });
}

function slideRound(stage, r, range) {
  // A smaller personal range gets a shorter slide, never a refusal and never notes outside it.
  const steps = distanceThatFits(range, slideStepsForLevel(r.level));
  const pair = steps ? slidePair(range, steps, r.rng) : null;
  if (!pair) {
    offerStarter(stage, r, 'Slide between two notes', (starter) => slideRound(stage, r, starter));
    return;
  }
  const up = pair.to > pair.from;
  const fromName = midiToName(pair.from, 'both');
  const toName = midiToName(pair.to, 'both');
  instruct(stage, `<b>Slide from ${esc(fromName)} ${up ? 'up' : 'down'} to ${esc(toName)}</b>`,
    `Hear both notes, then sing the first and glide smoothly to the second — no gap in the middle. `
    + `The microphone measures your pitch locally — nothing is recorded.`);
  stage.appendChild(el('p', 'game-note',
    `Slide ${esc(fromName)} → ${esc(toName)} — ${targetNote(range, pair.to)}`));
  micRound(stage, r, {
    reference: [pair.from, pair.to],
    probe: { answer: pair.to, from: pair.from, to: pair.to },
    score: (frames) => { const h = heard(range, frames, pair.from, 'first'); return { ...scoreSlide(h.frames, pair.from, pair.to), octaves: h.octaves }; },
    deadlineMs: 10000,
    earlyWin: (res) => res.ok && res.frames >= 5,
    onTick: (res, fill) => {
      const span = Math.abs(pair.to - pair.from) || 1;
      const moved = res.endMidi != null && res.startMidi != null ? Math.abs(res.endMidi - res.startMidi) : 0;
      fill.style.width = `${Math.min(100, (moved / span) * 100)}%`;
    },
    titles: { ok: `Smooth slide to ${toName}!`, bad: 'The slide did not land' },
    detailOk: (res) => `You slid from ${esc(fromName)} to ${esc(toName)} and landed in tune.${octaveSaid(res.octaves)}`,
    detailBad: (res) => !res.continuous || !res.directed || !res.hasIntermediate
      ? `Hear both notes, then sing the first and glide smoothly to the second — no gap in the middle.`
      : `Start on ${esc(fromName)} and glide to ${esc(toName)} — you began on ${res.startMidi != null ? esc(midiToName(res.startMidi - 12 * res.octaves, 'both')) : 'another note'} and ended on ${res.endMidi != null ? esc(midiToName(res.endMidi - 12 * res.octaves, 'both')) : 'another note'}.`,
  });
}

function breathRound(stage, r, range) {
  const target = pickInRange(range, r.rng);
  const minMs = breathMsForLevel(r.level);
  const name = midiToName(target, 'both');
  instruct(stage, `<b>Keep ${esc(name)} going</b> on one breath.`,
    `Hear the note, then sing it on a single steady breath — no breaks, no wobble — until the bar fills. `
    + `The microphone measures your pitch locally — nothing is recorded.`);
  stage.appendChild(el('p', 'game-note',
    `Target ${esc(name)} — ${targetNote(range, target)}`));
  micRound(stage, r, {
    reference: [target],
    probe: { answer: target, minMs },
    score: (frames) => {
      const h = heard(range, frames, target);
      const result = scoreBreath(h.frames, target, { minMs });
      // Too few matching frames is not the same as too few voiced frames.
      if (!result.enough && frames.length >= 3) return { ...result, enough: true, frames: frames.length, steady: false, heldMs: 0 };
      return { ...result, octaves: h.octaves };
    },
    deadlineMs: minMs + 6000,
    earlyWin: (res) => res.ok,
    onTick: (res, fill) => { fill.style.width = `${Math.min(100, (res.heldMs / minMs) * 100)}%`; },
    titles: { ok: `One breath, ${name} held!`, bad: 'The breath broke' },
    detailOk: (res) => `You kept ${esc(name)} going for ${(res.heldMs / 1000).toFixed(1)} seconds on one steady breath.${octaveSaid(res.octaves)}`,
    detailBad: (res) => res.steady === false
      ? `The pitch wandered or the breath broke. Keep ${esc(name)} steady and continuous.`
      : `You kept ${esc(name)} for ${(res.heldMs / 1000).toFixed(1)} of ${(minMs / 1000).toFixed(1)} seconds. Take a calm breath and try again.`,
  });
}

function round(stage, r) {
  const range = comfortRange(r.settings);
  if (r.variant === 'slide') slideRound(stage, r, range);
  else if (r.variant === 'breath') breathRound(stage, r, range);
  else sustainRound(stage, r, range);
}

export default {
  rounds: 3,
  how: (variant) => (variant === 'slide'
    ? 'Slide your voice smoothly between two notes.'
    : variant === 'breath'
      ? 'Keep one note going on a single breath.'
      : 'Hold one note steady until the bar fills.'),
  round,
};
