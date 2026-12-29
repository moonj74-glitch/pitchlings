// Home Settlement scene (presentation shell): an illustrated isometric
// garden on a floating island. All rules live in game/settlement.js; this
// file only draws and turns taps into calls.
import {
  GRID, BUILDABLES, buy, place, move, remove, paletteStatus, itemAt, visiblePlacements, storedPlacements,
} from '../game/settlement.js';
import { buildableById } from '../game/data/buildables.js';
import { itemSvg } from '../art/items.js';
import { cottage } from '../art/landmarks.js';

// Tile geometry in SVG units. The svg is rendered at >= VB.w CSS px (see
// .st-svg min-width in styles.css), so on a phone every tile is a real
// TW x TH (~96 x 48) px tap target — no scaled-down diamonds, no invisible
// hitboxes. The 7x7 model and all rules stay in game/settlement.js.
export const TW = 96, TH = 48, OX = 400, OY = 250;
export const VB = { x: 30, y: 120, w: 740, h: 620 };
export const tileCenter = (c, r) => ({ x: OX + (c - r) * (TW / 2), y: OY + (c + r) * (TH / 2) + TH / 2 });
export const tilePoly = (c, r) => {
  const { x, y } = tileCenter(c, r);
  return `${x},${y - TH / 2} ${x + TW / 2},${y} ${x},${y + TH / 2} ${x - TW / 2},${y}`;
};

// A genuine tap vs a scroll/drag: small movement, short duration.
export function isTap(down, up, maxDist = 12, maxMs = 600) {
  if (!down || !up) return false;
  return Math.hypot(up.x - down.x, up.y - down.y) <= maxDist && up.t - down.t <= maxMs;
}

// Should a click on the garden act? Only a positively observed drag or long
// press is rejected; a click with no recorded pointer-down (VoiceOver,
// Switch Control, scripted activation) is a deliberate activation.
export const acceptClick = (down, up) => !down || isTap(down, up);

// Nearest garden cell to a point in viewBox coordinates (used when a tap
// lands between diamonds). Returns null when farther than ~3/4 of a tile.
export function nearestCell(vx, vy, grid = GRID, tw = TW, th = TH) {
  let best = null, bd = Infinity;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const { x, y } = tileCenter(c, r);
      const d = Math.hypot(x - vx, y - vy);
      if (d < bd) { bd = d; best = { c, r }; }
    }
  }
  return bd <= Math.max(tw, th) * 0.75 ? best : null;
}

export function createSettlementView({ root, state, save, toast, onRewards, onBack }) {
  root.innerHTML = `
    <header class="st-head"><button class="st-back" type="button">‹ Back</button><h2>🏡 Home Settlement</h2></header>
    <div class="st-scene"></div>
    <p class="st-hint" aria-live="polite"></p>
    <div class="st-actions hidden">
      <button class="st-move" type="button">✋ Move</button><button class="st-remove" type="button">🗑️ Remove</button><button class="st-done" type="button">✖ Done</button>
    </div>
    <div class="st-stored"></div>
    <div class="st-tray" role="group" aria-label="Decorations"></div>`;
  const scene = root.querySelector('.st-scene');
  const hint = root.querySelector('.st-hint');
  const actions = root.querySelector('.st-actions');
  const tray = root.querySelector('.st-tray');
  const storedEl = root.querySelector('.st-stored');
  let mode = 'idle'; // idle | placing | selected | moving
  let placingItem = null;
  let selectedId = null;

  root.querySelector('.st-back').onclick = () => { reset(); onBack(); };
  root.querySelector('.st-move').onclick = () => { if (selectedId) { mode = 'moving'; draw(); } };
  root.querySelector('.st-remove').onclick = () => {
    if (!selectedId) return;
    const p = state.placed.find((x) => x.id === selectedId);
    remove(state, selectedId);
    save();
    toast(`${buildableById(p?.itemId)?.emoji ?? ''} Removed — its blueprint is still yours`);
    reset();
  };
  root.querySelector('.st-done').onclick = () => reset();

  function reset() { mode = 'idle'; placingItem = null; selectedId = null; draw(); }

  function sceneSvg() {
    const tiles = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const empty = !itemAt(state.placed, c, r);
        const open = empty && (mode === 'placing' || mode === 'moving');
        const shade = (c + r) % 2 ? 'a' : 'b';
        tiles.push(`<polygon class="tile t-${shade}${open ? ' open' : ''}" points="${tilePoly(c, r)}" data-c="${c}" data-r="${r}" role="button" tabindex="0" aria-label="Garden spot ${c + 1}, ${r + 1}${empty ? ', empty' : `, ${buildableById(itemAt(state.placed, c, r).itemId)?.name}`}"/>`);
      }
    }
    const items = visiblePlacements(state.placed).map((p) => {
      const { x, y } = tileCenter(...p.cell);
      const item = buildableById(p.itemId);
      return `<g class="s-item${p.id === selectedId ? ' sel' : ''}" data-id="${p.id}" transform="translate(${x} ${y + 6})" role="button" tabindex="0" aria-label="${item.name}">`
        + `${p.id === selectedId ? `<ellipse class="s-ring" cx="0" cy="0" rx="40" ry="18"/>` : ''}${itemSvg(p.itemId)}</g>`;
    }).join('');
    const top = tileCenter(0, 0), right = tileCenter(GRID - 1, 0), bottom = tileCenter(GRID - 1, GRID - 1), left = tileCenter(0, GRID - 1);
    const N = { x: top.x, y: top.y - TH / 2 - 8 }, E = { x: right.x + TW / 2 + 8, y: right.y }, S = { x: bottom.x, y: bottom.y + TH / 2 + 8 }, W = { x: left.x - TW / 2 - 8, y: left.y };
    const fence = [];
    for (let i = 0; i <= GRID * 2; i++) {
      const t = i / (GRID * 2);
      const a = { x: N.x + (W.x - N.x) * t, y: N.y + (W.y - N.y) * t }, b = { x: N.x + (E.x - N.x) * t, y: N.y + (E.y - N.y) * t };
      fence.push(`<rect x="${(a.x - 3).toFixed(1)}" y="${(a.y - 22).toFixed(1)}" width="6" height="24" rx="2"/><rect x="${(b.x - 3).toFixed(1)}" y="${(b.y - 22).toFixed(1)}" width="6" height="24" rx="2"/>`);
    }
    // Cropped to the floating island so the garden fills a phone screen; the
    // sky is the view's own background (no seam).
    return `<svg viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" xmlns="http://www.w3.org/2000/svg" class="st-svg" role="group" aria-label="Your garden">
      <defs>
        <linearGradient id="st-earth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a77c52"/><stop offset="1" stop-color="#6b4a2c"/></linearGradient>
      </defs>
      <g class="st-clouds"><g class="atm-cloud" style="animation-duration:60s"><ellipse cx="120" cy="90" rx="80" ry="20"/><ellipse cx="160" cy="76" rx="44" ry="20"/></g>
        <g class="atm-cloud" style="animation-duration:80s;animation-delay:-30s"><ellipse cx="620" cy="130" rx="90" ry="22"/><ellipse cx="670" cy="114" rx="50" ry="20"/></g></g>
      <path d="M0 330 q120 -70 240 -10 q120 -60 260 0 q140 -60 300 10 V420 H0 Z" fill="#b8a6f0" opacity="0.45"/>
      <path d="M${W.x} ${W.y} L${S.x} ${S.y} L${E.x} ${E.y} L${E.x} ${E.y + 70} L${S.x} ${S.y + 110} L${W.x} ${W.y + 70} Z" fill="url(#st-earth)"/>
      <path d="M${S.x} ${S.y + 110} L${S.x - 40} ${S.y + 150} L${S.x + 30} ${S.y + 135} Z" fill="#6b4a2c"/>
      <polygon points="${N.x},${N.y} ${E.x},${E.y} ${S.x},${S.y} ${W.x},${W.y}" fill="#7cc77d"/>
      <g class="st-house" transform="translate(${N.x} ${N.y - 6}) scale(0.9)">${cottage({ roof: '#ff8f6b', w: 120 })}</g>
      <g class="st-fence" fill="#ffe9a8">${fence.join('')}</g>
      <g class="tiles">${tiles.join('')}</g>
      <g class="items">${items}</g>
    </svg>`;
  }

  function drawTray() {
    tray.innerHTML = '';
    for (const item of BUILDABLES) {
      const status = paletteStatus(state, item);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `st-item s-${status}${placingItem === item.id ? ' on' : ''}`;
      const tag = { owned: 'owned ✓', buyable: `⭐ ${item.cost}`, expensive: `⭐ ${item.cost}`, locked: '🔒 earn it' }[status];
      b.innerHTML = `<svg viewBox="-45 -95 90 105" aria-hidden="true">${itemSvg(item.id)}</svg><span>${item.name}</span><small>${tag}</small>`;
      b.onclick = () => {
        const res = buy(state, item.id);
        if (!res.ok) { toast(res.reason); return; }
        if (res.bought) { save(); onRewards(); toast(`${item.emoji} ${item.name} bought! Tap a glowing spot to place it`, 'good'); }
        mode = 'placing'; placingItem = item.id; selectedId = null;
        draw();
      };
      tray.appendChild(b);
    }
  }

  function drawStored() {
    const stored = storedPlacements(state.placed);
    storedEl.innerHTML = '';
    if (!stored.length) return;
    storedEl.append(Object.assign(document.createElement('span'), { textContent: '📦 In storage: ' }));
    for (const p of stored) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'st-stored-item';
      b.textContent = `${buildableById(p.itemId)?.emoji ?? '?'} ${buildableById(p.itemId)?.name ?? p.itemId}`;
      b.onclick = () => { selectedId = p.id; mode = 'moving'; draw(); };
      storedEl.appendChild(b);
    }
  }

  function draw() {
    const active = root.ownerDocument?.activeElement;
    const target = active && root.contains(active) && active.matches('.tile,.st-item,.s-item') ? active : null;
    const selector = target && '.' + target.classList[0];
    const position = target ? [...root.querySelectorAll(selector)].indexOf(target) : -1;
    scene.innerHTML = sceneSvg();
    actions.classList.toggle('hidden', mode !== 'selected');
    hint.textContent = {
      idle: visiblePlacements(state.placed).length ? 'Tap a decoration to move or remove it, or pick a new one below.' : 'Pick a decoration below, then tap a spot in your garden.',
      placing: `Tap a glowing spot to place ${buildableById(placingItem)?.name}. Tap more spots to place more.`,
      selected: 'Move it, remove it, or tap Done.',
      moving: 'Tap a glowing spot to move it there.',
    }[mode];
    drawTray();
    drawStored();
    if (position >= 0) (root.querySelectorAll(selector)[position] ?? root.querySelector('.st-back')).focus();
  }

  function tapCell(c, r) {
    const here = itemAt(state.placed, c, r);
    if (mode === 'placing') {
      const res = place(state, placingItem, c, r);
      if (!res.ok) { if (here) { selectedId = here.id; mode = 'selected'; draw(); } else toast(res.reason); return; }
      save();
      toast(`${buildableById(placingItem).emoji} Placed!`, 'good');
      draw();
      return;
    }
    if (mode === 'moving') {
      const res = move(state, selectedId, c, r);
      if (!res.ok) { toast(res.reason); return; }
      save();
      toast('Moved!', 'good');
      mode = 'selected';
      draw();
      return;
    }
    if (here) { selectedId = here.id; mode = 'selected'; draw(); }
  }

  const onTap = (target) => {
    const it = target.closest?.('[data-id]');
    if (it && mode !== 'placing' && mode !== 'moving') { selectedId = it.dataset.id; mode = 'selected'; draw(); return true; }
    if (it && (mode === 'placing' || mode === 'moving')) {
      const p = state.placed.find((x) => x.id === it.dataset.id);
      if (p?.cell) tapCell(...p.cell);
      return true;
    }
    const t = target.closest?.('[data-c]');
    if (t) { tapCell(Number(t.dataset.c), Number(t.dataset.r)); return true; }
    return false;
  };
  // Track pointer-down so a pan/scroll of the garden never becomes a placement.
  // A click is rejected only when we positively saw a drag; clicks without a
  // recorded pointer-down (assistive technology, scripted activation) count.
  let sceneDown = null;
  scene.addEventListener('pointerdown', (e) => {
    sceneDown = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  scene.addEventListener('pointercancel', () => { sceneDown = null; }); // the browser took over a scroll
  scene.addEventListener('click', (e) => {
    const down = sceneDown;
    sceneDown = null;
    if (!acceptClick(down, { x: e.clientX, y: e.clientY, t: performance.now() })) return; // was a pan
    if (onTap(e.target)) return;
    // Tapped between diamonds: select the nearest real tile (selection
    // behaviour, not an invisible overlay — the tiles themselves are big).
    const svg = scene.querySelector('svg');
    if (!svg?.getBoundingClientRect) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const vx = VB.x + ((e.clientX - rect.left) / rect.width) * VB.w;
    const vy = VB.y + ((e.clientY - rect.top) / rect.height) * VB.h;
    const cell = nearestCell(vx, vy);
    if (cell) tapCell(cell.c, cell.r);
  });
  scene.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(e.target); } });

  return {
    open() {
      reset();
      root.classList.remove('hidden');
      root.querySelector('.st-back').focus();
      // On a narrow phone the garden is wider than the screen: start centred
      // on the cottage and the middle of the plot, not at the left edge.
      scene.scrollLeft = Math.max(0, (scene.scrollWidth - scene.clientWidth) / 2);
      scene.scrollTop = Math.max(0, (scene.scrollHeight - scene.clientHeight) / 2); // short phones: show the plot, not only the cottage
    },
    close() { root.classList.add('hidden'); },
    draw,
  };
}
