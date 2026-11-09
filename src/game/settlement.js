// Home Settlement model: a bounded decorating grid. Pure module (no DOM) —
// unit-tested in Node. The illustrated settlement scene draws from this.
//
// Economy (unchanged from the 3D building system): buying an item unlocks a
// reusable blueprint; placing copies is free; removing a copy refunds nothing
// (refunds would mint unlimited shards). Theory items need their unlock first.
//
// SAVE MIGRATION (documented, see HANDOFF.md): saves from the 3D island store
// placements as { id, itemId, x, z, rotY } in world metres. Each placement
// gains `cell: [col, row]` on this GRID×GRID board:
//   1. inside the old Home Plot fence (centre -18,20; 16 × 14 m) → the cell at
//      the same relative position;
//   2. anywhere else on the old island → the free cell nearest the clamped
//      position;
//   3. if two items land on one cell, later ones move to the nearest free cell;
//   4. if the board is full, the item is kept with `stored: true` (shown in the
//      tray, placeable later) — nothing is ever deleted.
// The original x, z and rotY are left untouched in the save.
import { BUILDABLES, buildableById, isUnlocked } from './data/buildables.js';

export const GRID = 7;
export const OLD_PLOT = { x: -18, z: 20, w: 16, d: 14 };

const key = (c, r) => `${c},${r}`;
const inBounds = (c, r) => Number.isInteger(c) && Number.isInteger(r) && c >= 0 && r >= 0 && c < GRID && r < GRID;
const occupied = (placed, exceptId = null) => new Set(placed.filter((p) => p.id !== exceptId && p.cell && !p.stored).map((p) => key(...p.cell)));

export function nearestFreeCell(placed, c, r, exceptId = null) {
  const taken = occupied(placed, exceptId);
  let best = null, bd = Infinity;
  for (let rr = 0; rr < GRID; rr++) {
    for (let cc = 0; cc < GRID; cc++) {
      if (taken.has(key(cc, rr))) continue;
      const d = Math.hypot(cc - c, rr - r) + (rr * GRID + cc) * 1e-6; // stable tie-break
      if (d < bd) { bd = d; best = [cc, rr]; }
    }
  }
  return best;
}

// Old world metres → board cell (before collision handling).
export function cellFromWorld(x, z) {
  const fx = (x - (OLD_PLOT.x - OLD_PLOT.w / 2)) / OLD_PLOT.w;
  const fz = (z - (OLD_PLOT.z - OLD_PLOT.d / 2)) / OLD_PLOT.d;
  const clamp = (v) => Math.max(0, Math.min(GRID - 1, Math.floor(v * GRID)));
  return [clamp(fx), clamp(fz)];
}

export function migratePlacements(placed) {
  const out = [];
  for (const p of placed ?? []) {
    if (!p || !buildableById(p.itemId)) { if (p) out.push({ ...p }); continue; }
    const next = { ...p };
    let want = Array.isArray(p.cell) && inBounds(p.cell[0], p.cell[1]) ? p.cell : null;
    if (!want && Number.isFinite(p.x) && Number.isFinite(p.z)) want = cellFromWorld(p.x, p.z);
    if (!want) want = [Math.floor(GRID / 2), Math.floor(GRID / 2)];
    if (p.stored) { next.stored = true; delete next.cell; out.push(next); continue; }
    const free = occupied(out).has(key(...want)) ? nearestFreeCell(out, ...want) : want;
    if (free) { next.cell = free; delete next.stored; } else { next.stored = true; delete next.cell; }
    out.push(next);
  }
  return out;
}

let seq = 0;
const newId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

export const itemAt = (placed, c, r) => placed.find((p) => !p.stored && p.cell && p.cell[0] === c && p.cell[1] === r) ?? null;
export const owns = (state, itemId) => (state.inventory?.[itemId] ?? 0) > 0;

// Palette entry status for the tray.
export function paletteStatus(state, item) {
  if (!isUnlocked(item, state)) return 'locked';
  if (owns(state, item.id)) return 'owned';
  return state.resources.shards >= item.cost ? 'buyable' : 'expensive';
}

export function buy(state, itemId) {
  const item = buildableById(itemId);
  if (!item) return { ok: false, reason: 'Unknown item.' };
  const status = paletteStatus(state, item);
  if (status === 'locked') return { ok: false, reason: `🔒 ${item.name}: ${item.how}` };
  if (status === 'owned') return { ok: true, bought: false };
  if (status === 'expensive') return { ok: false, reason: `Need ⭐ ${item.cost} — play challenges and theory activities to earn shards!` };
  state.resources.shards -= item.cost;
  state.inventory[itemId] = (state.inventory[itemId] ?? 0) + 1;
  return { ok: true, bought: true };
}

export function place(state, itemId, c, r) {
  if (!inBounds(c, r)) return { ok: false, reason: 'Place it on the garden.' };
  if (!owns(state, itemId)) return { ok: false, reason: 'Buy the blueprint first.' };
  if (itemAt(state.placed, c, r)) return { ok: false, reason: 'That spot is taken — pick an empty one.' };
  const p = { id: newId(), itemId, cell: [c, r] };
  state.placed.push(p);
  return { ok: true, placed: p };
}

export function move(state, id, c, r) {
  const p = state.placed.find((x) => x.id === id);
  if (!p) return { ok: false, reason: 'Nothing selected.' };
  if (!inBounds(c, r)) return { ok: false, reason: 'Place it on the garden.' };
  const other = itemAt(state.placed, c, r);
  if (other && other.id !== id) return { ok: false, reason: 'That spot is taken — pick an empty one.' };
  p.cell = [c, r];
  delete p.stored;
  return { ok: true };
}

export function remove(state, id) {
  const before = state.placed.length;
  state.placed = state.placed.filter((p) => p.id !== id);
  return { ok: state.placed.length < before };
}

export const visiblePlacements = (placed) => placed.filter((p) => !p.stored && p.cell && buildableById(p.itemId))
  .sort((a, b) => (a.cell[0] + a.cell[1]) - (b.cell[0] + b.cell[1]) || a.cell[1] - b.cell[1]);
export const storedPlacements = (placed) => placed.filter((p) => p.stored);

export { BUILDABLES };
