// Interval Ladder — directive M: a player-visible ear-training progression
// climbing from unison upward, one rung per semitone, with difficulty growing
// by level (see core/practice.js ladderPool).
//
// DRAFT — awaiting Jason's confirmation: the rung names are player-facing
// strings and carry the repo's DRAFT marker convention (code comments here and
// in core/practice.js; any voice-range display shows the visible DRAFT tag via
// voiceTypeLabels). The DRAFT VOICE_RANGES values themselves are not touched.
//
// listen variant ("Name the interval"): hear the home note, then the upper
//   note; tap the interval's name. No microphone.
// sing variant ("Sing the upper note"): hear the home note, then SING the
//   upper note of the named interval. Microphone input arrives via
//   r.ensureMic — the same verified pitch detector (YIN + PitchSmoother) the
//   Sing It Back challenge uses. HONESTY NOTE: the live mic path is NOT
//   covered by in-game browser tests (the e2e suite is not run for this
//   build); every scoring rule is unit-tested in tests/practice.test.js, and
//   microphone/device failure is never scored (retry instead, as in runSing).
import { waitForModel, captureLive, releaseCapture, el, button, esc, starts, instruct, stamp, advanced } from './kit.js';
import { midiToName } from '../../core/notes.js';
import {
  LADDER_RUNGS, rungBySemitones, ladderPool, ladderChoices, fitHome,
  judgeSungNote, voiceTypeLabels,
} from '../../core/practice.js';
import { STARTER_RANGE, ANY_OCTAVE_NOTE, comfortRange, foldToTarget, octaveSaid } from '../../core/comfort.js';

// The visible ladder: all thirteen rungs, with this level's pool highlighted.
// DRAFT — awaiting Jason's confirmation (rung names are player-facing DRAFT
// strings; see the marker convention in core/practice.js).
function ladderStrip(pool, highlight = null) {
  const strip = el('div', 'ladder-strip');
  strip.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;justify-content:center;margin:8px 0';
  for (const rung of LADDER_RUNGS) {
    const inPool = pool.includes(rung.semitones);
    const s = el('span', '', esc(rung.name));
    const hot = highlight === rung.semitones;
    s.style.cssText = `font-size:11px;padding:2px 6px;border-radius:8px;border:1px solid #ffffff33;`
      + (hot ? 'background:#ffd166;color:#1f3b36;font-weight:bold'
        : inPool ? 'background:#ffd16633;color:#ffd166' : 'opacity:.35');
    strip.appendChild(s);
  }
  return strip;
}

// Notes for the listening variant: it only plays them, so any comfortable span will do.
const PLAY_FALLBACK = STARTER_RANGE;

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

function listenRound(stage, r) {
  const { engine } = r;
  const range = comfortRange(r.settings);
  const pool = ladderPool(r.level);
  let rung;
  do { rung = pool[Math.floor(r.rng() * pool.length)]; } while (pool.length > 1 && rung === r.shared.lastLadder);
  r.shared.lastLadder = rung;
  const home = fitHome(rung, range, r.rng) ?? PLAY_FALLBACK.low;
  const target = home + rung;
  const name = rungBySemitones(rung).name;
  r.probe({ answer: rung, home, target });

  // DRAFT — awaiting Jason's confirmation (player-facing interval names).
  instruct(stage, '<b>Name the interval</b> you hear.',
    `You hear the home note <b>${esc(midiToName(home, 'both'))}</b>, then a second note above it. `
    + `Tap the interval between them. The highlighted rungs are this level's set; the ladder climbs from unison to the octave.`);
  stage.appendChild(ladderStrip(pool));

  const play = button('▶ Play the two notes', 'play-btn');
  const choices = el('div', 'ch-actions');
  const buttons = ladderChoices(rung, r.level, r.rng).map((s) => {
    const b = button(esc(rungBySemitones(s).name), 'ch-btn');
    b.disabled = true;
    b.onclick = () => answer(s);
    choices.appendChild(b);
    return b;
  });
  stage.append(play, choices);
  let played = false;

  play.onclick = async () => {
    if (!(await r.audio(play))) return;
    engine.stopAll();
    const s = stamp(engine);
    engine.playNote(home, { instrument: 'bell', when: 0.05, dur: 0.8, gain: 0.55 });
    engine.playNote(target, { instrument: 'bell', when: 0.95, dur: 1.0, gain: 0.55 });
    play.disabled = true;
    play.textContent = '👂 Listen…';
    r.scope.later(() => {
      if (!advanced(engine, s, 1.6)) {
        r.feedback('Sound did not play. Tap Play again. Nothing was scored.');
        play.disabled = false;
        play.textContent = '▶ Play the two notes';
        return;
      }
      played = true;
      play.disabled = false;
      play.textContent = '🔁 Play again';
      buttons.forEach((b) => { b.disabled = false; });
    }, 1800);
  };

  function answer(s) {
    if (!played || !r.scope.active) return;
    buttons.forEach((b) => { b.disabled = true; });
    const ok = s === rung;
    const heard = rungBySemitones(s).name;
    r.done({
      ok,
      title: ok ? `Yes — a ${name}!` : 'Not quite',
      detail: ok
        ? `${esc(midiToName(home, 'both'))} up to ${esc(midiToName(target, 'both'))} is a <b>${esc(name)}</b> (${rung} semitone${rung === 1 ? '' : 's'}).`
        : `That was a <b>${esc(heard)}</b>. The two notes were ${esc(midiToName(home, 'both'))} and ${esc(midiToName(target, 'both'))} — a <b>${esc(name)}</b>.`,
      listen: [{
        label: '🔊 Hear it again',
        play: () => {
          engine.stopAll();
          engine.playNote(home, { instrument: 'bell', when: 0.05, dur: 0.8, gain: 0.55 });
          engine.playNote(target, { instrument: 'bell', when: 0.95, dur: 1.0, gain: 0.55 });
        },
      }],
    });
  }
}

function singRound(stage, r, range = comfortRange(r.settings)) {
  const { engine } = r;
  // Only rungs that fit the singer's notes. With starter notes any octave counts, so the octave rung
  // (which would sound the same as singing the home note again) is left for players with their own range.
  const pool = ladderPool(r.level).filter((s) => s <= range.high - range.low && (range.personal || s !== 12));
  if (pool.length < 2) {
    offerStarter(stage, r, 'Sing the upper note', (starter) => singRound(stage, r, starter));
    return;
  }
  let rung;
  do { rung = pool[Math.floor(r.rng() * pool.length)]; } while (rung === r.shared.lastLadder);
  r.shared.lastLadder = rung;
  const home = fitHome(rung, range, r.rng);
  const target = home + rung;
  // DRAFT — awaiting Jason's confirmation (player-facing interval name).
  const name = rungBySemitones(rung).name;
  const homeName = midiToName(home, 'both');
  const targetName = midiToName(target, 'both');
  r.probe({ answer: target, home, rung });

  instruct(stage, `<b>Sing a ${esc(name)} above ${esc(homeName)}</b>`,
    `Hear the home note, then sing the note a <b>${esc(name)}</b> above it and hold it steady. `
    + `The microphone measures your pitch locally — nothing is recorded.`);
  stage.appendChild(ladderStrip(pool, rung));
  // Range display built from the DRAFT VOICE_RANGES — carries the visible
  // DRAFT marker on every label (core/practice.js voiceTypeLabels).
  stage.appendChild(el('p', 'game-note',
    `Target ${esc(targetName)} — ${range.personal ? `in your range: ${esc(voiceTypeLabels(target).join(', ')) || 'your own notes'}` : ANY_OCTAVE_NOTE}`));

  const hearBtn = button('▶ Hear the home note', 'play-btn');
  const singBtn = button('🎙️ Sing the upper note', 'ch-btn primary');
  singBtn.disabled = true;
  const settingsBtn = button('🎙️ Microphone settings', 'ch-btn hidden');
  settingsBtn.onclick = () => r.openMicDialog?.();
  const label = el('div', 'game-note', '—');
  stage.append(hearBtn, singBtn, settingsBtn, label);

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
    r.feedback(`${message} This round was not scored.`);
    singBtn.disabled = false;
    singBtn.textContent = '🎙️ Try the microphone again';
    hearBtn.disabled = false;
    settingsBtn.classList.remove('hidden');
  };

  const finish = () => {
    if (finished || !r.scope.active) return;
    if (!captureLive(tracker, onPitch)) { retry('Microphone capture was interrupted. Reconnect when ready.'); return; }
    const take = range.personal ? { frames, octaves: 0 } : foldToTarget(frames, target);
    const res = judgeSungNote(take.frames, target);
    if (!res.enough) { retry('No clear sung note was measured. Check the microphone and try again.'); return; }
    finished = true;
    detach();
    r.done({
      ok: res.ok,
      title: res.ok ? `Yes — ${targetName}!` : 'Not quite yet',
      detail: res.ok
        ? `You sang ${esc(targetName)} — a ${esc(name)} above ${esc(homeName)} — and held it steady.${octaveSaid(take.octaves)}`
        : res.mostFrequent == null
          ? `Aim for ${esc(targetName)}, a ${esc(name)} above ${esc(homeName)}.`
          : `You sang ${esc(midiToName(res.mostFrequent - 12 * take.octaves, 'both'))} most often. Aim for ${esc(targetName)}, a ${esc(name)} above ${esc(homeName)}.`,
      listen: [{
        label: '🔊 Hear the target',
        play: () => { engine.stopAll(); engine.playNote(target, { instrument: 'flute', dur: 1.4, gain: 0.5 }); },
      }],
    });
  };

  hearBtn.onclick = async () => {
    if (hearBtn.disabled || !(await r.audio(hearBtn)) || !r.scope.active) return;
    engine.stopAll();
    waitForModel(r, hearBtn, singBtn, 1.4, () => {
      engine.playNote(home, { instrument: 'flute', dur: 1.4, gain: 0.5 });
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
    tracker.onPitch = onPitch;
    const later = newStart();
    r.scope.onCleanup(detach);
    later(finish, 9000);
    const poll = () => {
      if (finished || !r.scope.active) return;
      if (!captureLive(tracker, onPitch)) { retry('Microphone capture was interrupted. Reconnect when ready.'); return; }
      const take = range.personal ? { frames, octaves: 0 } : foldToTarget(frames, target);
      const res = judgeSungNote(take.frames, target);
      if (res.enough && res.ok && res.frames >= 8) { finish(); return; }
      later(poll, 400);
    };
    later(poll, 400);
  };
}

function round(stage, r) {
  if (r.variant === 'sing') singRound(stage, r);
  else listenRound(stage, r);
}

export default {
  rounds: 4,
  how: (variant) => (variant === 'sing'
    ? 'Sing the upper note of each interval.'
    : 'Hear two notes and name the interval.'),
  round,
};
