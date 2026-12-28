// Small DOM + timing helpers shared by the park games.
import { tapTime } from '../../core/tapTime.js';

export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
// One short line says what to do. The longer explanation folds away under
// "How it works" for anyone who wants it (and stays out of everyone else's way).
export function instruct(stage, short, more = '') {
  stage.appendChild(el('p', 'game-instr', short));
  if (more) stage.appendChild(el('details', 'game-how', `<summary>How it works</summary><p>${more}</p>`));
}
export const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function button(label, cls = 'ch-btn', onClick) {
  const b = el('button', cls, label);
  b.type = 'button';
  if (onClick) b.onclick = onClick;
  return b;
}

// A big tap pad: pointer and keyboard (Space / Enter) both work. onDown gets
// the moment of the tap itself (core/tapTime.js, on the performance.now()
// clock), minus the player's latency setting. Times never run backwards.
export function tapPad(label, { onDown, onUp, latencyMs = 0, cls = '' } = {}) {
  const pad = el('div', `tap-pad game-pad ${cls}`, label);
  pad.tabIndex = 0;
  pad.setAttribute('role', 'button');
  let down = false;
  let last = -Infinity;
  const at = (e) => { last = Math.max(last, tapTime(e)); return last - latencyMs; };
  const press = (e) => {
    if (down) return;
    down = true;
    pad.classList.add('hit');
    onDown?.(at(e), e);
  };
  const release = (e) => {
    if (!down) return;
    down = false;
    pad.classList.remove('hit');
    onUp?.(at(e), e);
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { pad.setPointerCapture?.(e.pointerId); } catch { /* not a captured pointer */ }
    press(e);
  });
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);
  pad.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(e); }
  });
  pad.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(e); } });
  return pad;
}

// Timers for one start of a game. Starting again makes the timers of the start before it do nothing,
// so an old "finish" can never end and score the new try, and old lights never mix with new ones.
export function starts(r) {
  let latest = 0;
  return () => {
    const mine = ++latest;
    return (fn, ms) => r.scope.later(() => { if (mine === latest) fn(); }, ms);
  };
}

// Real time (performance.now) at which an audio-clock moment is heard.
export function heardAt(engine, audioTime) {
  const latency = 1000 * (Number(engine.ctx?.outputLatency) || Number(engine.ctx?.baseLatency) || 0);
  return engine.perfTimeFor(audioTime) + latency;
}
// Run fn when an audio-clock moment is heard (inside the round's scope).
export function atAudio(r, audioTime, fn) {
  const delay = Math.max(0, heardAt(r.engine, audioTime) - performance.now());
  return r.scope.later(fn, delay);
}

// Has the audio clock really advanced since `stamp`? Used before accepting
// answers, so suspended playback is never scored.
export function stamp(engine) { return { ctx: engine.ctx, t: engine.ctx?.currentTime ?? 0 }; }
// The audio clock can trail the wall clock on a busy device, so require most
// (not all) of the time to have played: a suspended or silent context stays near 0.
export function advanced(engine, s, seconds) {
  if (!engine.ctx) return typeof engine.start !== 'function';
  return engine.ctx === s.ctx && engine.ctx.state === 'running' && engine.ctx.currentTime - s.t >= Math.max(0, seconds * 0.7 - 0.1);
}

// Arm input only after the entire reference has played on the same clock.
export function waitForModel(r, hear, sing, seconds, play) {
  const { engine } = r;
  const start = stamp(engine);
  hear.disabled = sing.disabled = true;
  play();
  r.scope.later(() => {
    hear.disabled = false;
    const ok = !engine.muted && (!start.ctx ? typeof engine.start !== 'function'
      : engine.ctx === start.ctx && start.ctx.state === 'running'
        && start.ctx.currentTime - start.t >= seconds);
    if (ok) sing.disabled = false;
    else r.feedback('Audio was unavailable or interrupted. Tap Play to hear the whole note first. No round was scored.');
  }, seconds * 1000 + 150);
}

export function captureLive(tracker, callback) {
  return tracker && tracker.onPitch === callback && tracker.isActive?.() !== false && tracker.isHealthy?.() !== false;
}

export function releaseCapture(r, tracker, callback) {
  if (!tracker || tracker.onPitch !== callback) return;
  tracker.onPitch = () => {};
  if (!r.releaseMic?.(tracker)) tracker.stop?.();
}

// A row of tuned bells (buttons) that play when tapped.
export function bellRow(notes, { labels = [], colors = [], onTap, cls = '' } = {}) {
  const row = el('div', `bell-row ${cls}`);
  notes.forEach((midi, i) => {
    const b = button(`<span class="bell-cap"></span><span class="bell-label">${labels[i] ?? ''}</span>`, 'bell');
    if (!labels[i]) b.setAttribute('aria-label', String(i + 1));
    b.style.setProperty('--bell', colors[i % colors.length] ?? '#ffc24b');
    b.style.setProperty('--h', `${i}`);
    b.dataset.index = i;
    b.onclick = () => onTap?.(i, b);
    row.appendChild(b);
  });
  return row;
}
export const BELL_COLORS = ['#ff7a5c', '#ffc24b', '#7ed957', '#36c9a9', '#5fb8e0', '#8b72e8', '#e8738f', '#ff9f43'];

export function flash(node, cls = 'lit', ms = 260) {
  node?.classList.add(cls);
  setTimeout(() => node?.classList.remove(cls), ms);
}

export const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
