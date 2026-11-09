// The illustrated world map (presentation shell). Draws the storybook page,
// lays real HTML buttons over each place (tappable, VoiceOver-readable),
// animates the avatar along the winding paths, and shows a place card with
// one button to start that place's activity. No game rules live here: it
// only calls back into main.js (onArrive / onAction).
import { MAP_W, MAP_H, PLACES, placeById, findRoute, pointAlong, travelSeconds } from '../map/places.js';
import { mapSvg } from '../art/mapScene.js';
import { creaturePortrait } from '../art/creatures.js';

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// Pure: which creature ids are newly befriended (for the celebration burst).
export function newlyCaughtIds(prev, next) {
  const out = [];
  for (const id of next) if (!prev.has(id)) out.push(id);
  return out;
}

export function createMapView({ root, creatures, getCaught, getItemIcons, onArrive, onAction }) {
  root.innerHTML = `<div id="map-scroll"><div id="map-page"><div id="map-art"></div></div></div>
    <section id="place-card" aria-live="polite">
      <div class="pc-art" aria-hidden="true"></div>
      <div class="pc-text"><div class="pc-region"></div><h2 class="pc-title"></h2><p class="pc-blurb"></p></div>
      <button class="pc-action" type="button"></button>
    </section>`;
  const scroll = root.querySelector('#map-scroll');
  // Pins are positioned in % of #map-art, which is exactly the artwork's box.
  const page = root.querySelector('#map-art');
  const card = root.querySelector('#place-card');
  let current = null;
  let travel = null; // { to, route, start, dur, raf }
  let avatar = null;

  let lastCaught = new Set(getCaught());
  function render() {
    const caughtNow = getCaught();
    const celebrate = new Set(newlyCaughtIds(lastCaught, caughtNow));
    lastCaught = new Set(caughtNow);
    page.innerHTML = mapSvg({ creatures, caught: caughtNow, itemIcons: getItemIcons(), celebrate });
    avatar = page.querySelector('#map-avatar');
    for (const p of PLACES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `place-pin kind-${p.kind}`;
      b.dataset.place = p.id;
      b.style.left = `${(p.x / MAP_W) * 100}%`;
      b.style.top = `${(p.y / MAP_H) * 100}%`;
      const caught = p.creatureId && getCaught().has(p.creatureId);
      b.innerHTML = `<span class="pin-hit" aria-hidden="true"></span><span class="pin-label">${p.icon} ${shortName(p)}${caught ? ' <b>✓</b>' : ''}</span>`;
      b.setAttribute('aria-label', `${p.name}${caught ? ', befriended' : ''}`);
      b.onclick = () => tapPlace(p.id);
      page.appendChild(b);
    }
    markPins();
    if (current && !travel) placeAvatar(standAt(placeById(current)));
  }
  const shortName = (p) => (p.kind === 'habitat' ? p.name.replace(/’s .*/, '') : p.name.replace(' Observatory', ''));

  function markPins() {
    for (const b of page.querySelectorAll('.place-pin')) {
      b.classList.toggle('here', b.dataset.place === current && !travel);
      b.classList.toggle('going', travel?.to === b.dataset.place);
      if (b.dataset.place === current && !travel) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current');
    }
  }

  // Standing at a place, the avatar steps to one side so it never hides
  // the creature or landmark it came to visit.
  const standAt = (p) => ({ x: p.x + (p.x > 700 ? -78 : 78), y: p.y + 8 });
  function placeAvatar(pt, angle = 0) {
    if (!avatar || !pt) return;
    const flip = Math.cos(angle) < -0.2 ? -1 : 1;
    avatar.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) scale(${flip} 1)`);
  }

  // Keep a map point comfortably on screen (smoothly unless told otherwise).
  function follow(pt, smooth = true) {
    const scale = page.clientWidth / MAP_W;
    const y = page.offsetTop + pt.y * scale - scroll.clientHeight * 0.42;
    if (Math.abs(scroll.scrollTop - y) > scroll.clientHeight * 0.18 || !smooth) {
      scroll.scrollTo?.({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  function showCard() {
    const p = placeById(travel ? travel.to : current);
    if (!p) return;
    card.className = `region-${p.region}${travel ? ' traveling' : ''}`;
    const def = p.creatureId ? creatures.find((c) => c.id === p.creatureId) : null;
    const caught = def && getCaught().has(def.id);
    card.querySelector('.pc-art').innerHTML = def ? creaturePortrait(def, caught ? 'awake' : 'shy') : `<span class="pc-icon">${p.icon}</span>`;
    card.querySelector('.pc-region').textContent = travel ? 'On the way…' : (def ? (caught ? 'Befriended ✓' : 'Not befriended yet') : '');
    card.querySelector('.pc-title').textContent = p.name;
    card.querySelector('.pc-blurb').textContent = travel ? `Tap ${shortName(p)} again to arrive now.` : p.blurb;
    const btn = card.querySelector('.pc-action');
    btn.textContent = p.action ?? '';
    btn.hidden = !!travel || !p.action;
    btn.onclick = () => { if (!travel) onAction(p.id); };
  }

  // A soft sparkle where the avatar steps (transform/opacity only).
  function sparkle(pt) {
    const svg = page.querySelector('svg');
    if (!svg?.appendChild) return;
    let fx = page.querySelector('#trail-fx');
    if (!fx) {
      fx = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      fx.id = 'trail-fx';
      svg.insertBefore(fx, avatar ?? null); // behind the avatar, not over it
    }
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', pt.x.toFixed(1));
    c.setAttribute('cy', (pt.y + 4).toFixed(1));
    c.setAttribute('r', '7');
    c.setAttribute('class', 'fx-spark');
    fx.appendChild(c);
    setTimeout(() => c.remove(), 750);
  }

  function tapPlace(id) {
    if (travel) {
      finish(); // second tap arrives now; a different place sets off from there
      if (id !== current) startTravel(id);
      return;
    }
    if (id === current) { card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse'); return; }
    startTravel(id);
  }

  function startTravel(to) {
    const route = findRoute(current, to);
    if (!route) return;
    if (reducedMotion()) { travel = { to, route }; finish(); return; }
    travel = { to, route, start: performance.now(), dur: travelSeconds(route.length) * 1000 };
    markPins();
    showCard();
    const step = (now) => {
      if (!travel) return;
      const t = Math.min(1, (now - travel.start) / travel.dur);
      const eased = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
      const pt = pointAlong(travel.route.points, eased);
      placeAvatar(pt, pt.angle);
      avatar?.classList.add('walking');
      // About 14 sparkles a second (not one per frame) keeps the DOM light.
      if (!reducedMotion() && now - (travel.lastSpark ?? 0) > 70) { travel.lastSpark = now; sparkle(pt); }
      follow(pt);
      if (t >= 1) finish(); else travel.raf = requestAnimationFrame(step);
    };
    travel.raf = requestAnimationFrame(step);
  }
  function finish() {
    if (!travel) return;
    cancelAnimationFrame(travel.raf);
    const to = travel.to;
    travel = null;
    current = to;
    avatar?.classList.remove('walking');
    placeAvatar(standAt(placeById(to)));
    follow(placeById(to));
    markPins();
    showCard();
    onArrive?.(to);
  }

  return {
    render,
    setPlace(id, { scroll: doScroll = true } = {}) { current = id; travel = null; placeAvatar(standAt(placeById(id))); markPins(); showCard(); if (doScroll) follow(placeById(id), false); },
    get current() { return current; },
    get traveling() { return !!travel; },
    goTo: tapPlace,
    refresh() { render(); showCard(); },
    show() { root.classList.remove('hidden'); follow(placeById(current), false); },
    hide() { root.classList.add('hidden'); },
  };
}
