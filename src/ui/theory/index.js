// Shared host for the music-theory activities (Chord Workshop, Harmony Hall,
// Circle of Fifths). It owns the overlay, pauses the world while open, stops
// sound on close, and lets activities link to each other via ctx.open(kind).
// Each activity module exports mount(body, ctx) -> cleanup().
import { mountWorkshop } from './workshop.js';
import { mountHall } from './hall.js';
import { mountCircle } from './circle.js';

const ACTIVITIES = {
  workshop: { title: '🎹 Chord Workshop', mount: mountWorkshop },
  hall: { title: '🏛️ Harmony Hall', mount: mountHall },
  circle: { title: '🔭 Circle of Fifths', mount: mountCircle },
};

let active = null; // { kind, cleanup, ctx }

export function openTheory(kind, ctx) {
  const def = ACTIVITIES[kind];
  if (!def) return false;
  closeTheory();
  const overlay = document.getElementById('theory-overlay');
  const body = document.getElementById('theory-body');
  document.getElementById('theory-title').textContent = def.title;
  body.innerHTML = '';
  overlay.classList.remove('hidden');
  ctx.setFrozen?.(true);
  const cleanup = def.mount(body, ctx) ?? (() => {});
  active = { kind, cleanup, ctx };
  document.getElementById('theory-close').onclick = () => closeTheory();
  return true;
}

export function closeTheory() {
  if (!active) return;
  const { cleanup, ctx } = active;
  active = null;
  try { cleanup(); } finally {
    ctx.engine?.stopAll?.();
    document.getElementById('theory-overlay')?.classList.add('hidden');
    ctx.setFrozen?.(false);
    ctx.save?.();
    ctx.onClose?.(); // the park refreshes friends and checks theory goals
  }
}

export const activeTheory = () => active?.kind ?? null;
