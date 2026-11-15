// The music park (presentation): a fixed park view with six big zone
// entrances on short paths, zone views with large activity stations, and an
// "All activities" list for direct launch. Travel is a brief, skippable hop.
// No game rules live here — launching hands off to main.js.
import { ZONES, zoneById, activitiesInZone, ACTIVITIES, activityById } from '../park/catalog.js';
import { creatureById } from '../game/data/creatures.js';
import { firstSentence } from '../world/follow.js';
import { chunkyCreature, zoneLandmark, travellerSvg, propSvg } from '../art/chunky.js';

const MASCOT = {
  'pitch-grove': 'arpeggio', 'rhythm-valley': 'staccato', 'harmony-highlands': 'tonic',
  'scale-caverns': 'dorian-grayfox', 'composition-kingdom': 'crescendo', settlement: 'legato',
};
const PROP_FOR = {
  meter: 'metronome', circle: 'arrowUp', 'crystal-stairs': 'stairs', composer: 'twoLines', garden: 'flower',
  hall: 'chord', workshop: 'chord',
};

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function createParkView({ root, isBefriended, onLaunch, onDemo, onZone, getContinue }) {
  let zoneId = null; // null = the park overview
  let travel = null;
  let fromGate = null;

  root.innerHTML = `
    <section class="park-home" aria-labelledby="park-title">
      <div class="park-hero">
        <h1 id="park-title">Pitchlings Park</h1>
        <p>Tap a place to visit, or pick any activity from <b>All activities</b>.</p>
        <button class="continue-btn hidden" type="button"></button>
      </div>
      <div class="park-map">
        <svg class="park-paths" aria-hidden="true"></svg>
        <div class="park-grid"></div>
        <div class="traveller" aria-hidden="true">${travellerSvg()}</div>
      </div>
    </section>
    <section class="zone-view hidden" aria-live="polite"></section>`;
  const home = root.querySelector('.park-home');
  const grid = root.querySelector('.park-grid');
  const paths = root.querySelector('.park-paths');
  const mapBox = root.querySelector('.park-map');
  const traveller = root.querySelector('.traveller');
  const zoneEl = root.querySelector('.zone-view');
  const continueBtn = root.querySelector('.continue-btn');

  function mascot(zone) {
    const def = creatureById(MASCOT[zone.id]);
    return def ? chunkyCreature(def, { mood: isBefriended(def.id) ? 'awake' : 'asleep', prop: false }) : '';
  }

  function renderHome() {
    grid.innerHTML = ZONES.map((z) => {
      const acts = activitiesInZone(z.id);
      const hosts = acts.flatMap((a) => a.modes.map((m) => m.creature).filter(Boolean));
      const friends = hosts.filter((id) => isBefriended(id)).length;
      return `<button type="button" class="zone-gate" data-zone="${z.id}" style="--zc:${z.color};--zd:${z.deep};--zl:${z.light}">
        <span class="gate-art">${zoneLandmark(z.id)}<span class="gate-mascot">${mascot(z)}</span></span>
        <span class="gate-label"><span class="gate-name">${z.icon} ${esc(z.name)}</span>
        <span class="gate-sub">${acts.length} ${acts.length === 1 ? 'activity' : 'activities'}${hosts.length ? ` · ${friends}/${hosts.length} friends` : ''}</span></span>
      </button>`;
    }).join('');
    grid.querySelectorAll('.zone-gate').forEach((b) => { b.onclick = () => goZone(b.dataset.zone, b); });
    const cont = getContinue?.();
    if (cont) {
      continueBtn.classList.remove('hidden');
      continueBtn.textContent = `▶ Continue: ${cont.title}`;
      continueBtn.onclick = () => onLaunch(cont.activity, cont.mode);
    } else continueBtn.classList.add('hidden');
    requestAnimationFrame(drawPaths);
  }

  // Short dotted paths between neighbouring entrances (row and column).
  function centers() {
    const box = mapBox.getBoundingClientRect();
    return [...grid.children].map((g) => {
      const r = g.getBoundingClientRect();
      return { id: g.dataset.zone, x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height * 0.42, top: r.top - box.top };
    });
  }
  function drawPaths() {
    if (home.classList.contains('hidden')) return;
    const c = centers();
    if (!c.length) return;
    const box = mapBox.getBoundingClientRect();
    paths.setAttribute('viewBox', `0 0 ${Math.round(box.width)} ${Math.round(box.height)}`);
    const segs = [];
    for (let i = 0; i < c.length; i++) {
      for (let j = i + 1; j < c.length; j++) {
        const dx = Math.abs(c[i].x - c[j].x);
        const dy = Math.abs(c[i].y - c[j].y);
        const sameRow = dy < 20;
        const sameCol = dx < 20;
        const neighbour = (sameRow && dx < box.width * 0.6) || (sameCol && dy < box.height * 0.55);
        if (neighbour) {
          const mx = (c[i].x + c[j].x) / 2 + (sameRow ? 0 : 14);
          const my = (c[i].y + c[j].y) / 2 + (sameRow ? 16 : 0);
          segs.push(`M${c[i].x} ${c[i].y} Q${mx} ${my} ${c[j].x} ${c[j].y}`);
        }
      }
    }
    paths.innerHTML = `<path class="path-bed" d="${segs.join(' ')}"/><path class="path-dots" d="${segs.join(' ')}"/>`;
    placeTraveller(fromGate ?? c[c.length - 1].id, false);
  }
  function placeTraveller(id, animate) {
    const c = centers().find((p) => p.id === id);
    if (!c) return;
    traveller.style.transition = animate && !reducedMotion() ? 'transform .3s cubic-bezier(.4,1.4,.6,1)' : 'none';
    traveller.style.transform = `translate(${c.x - 20}px, ${c.top + 4}px)`;
  }

  // Brief, skippable travel: the marker hops to the entrance (~0.3 s), then the
  // zone opens. Tapping again, or any key, arrives at once.
  function goZone(id, gateEl) {
    if (travel) { finishTravel(); return; }
    if (reducedMotion() || !gateEl) { showZone(id); return; }
    gateEl.classList.add('pressed');
    placeTraveller(id, true);
    fromGate = id;
    const done = () => { gateEl.classList.remove('pressed'); showZone(id); };
    travel = { done, timer: setTimeout(() => finishTravel(), 320) };
    const skip = (e) => { if (e.type === 'keydown' || e.target !== gateEl) finishTravel(); };
    travel.skip = skip;
    document.addEventListener('pointerdown', skip, { capture: true, once: true });
    document.addEventListener('keydown', skip, { capture: true, once: true });
  }
  function finishTravel() {
    if (!travel) return;
    const t = travel;
    travel = null;
    clearTimeout(t.timer);
    document.removeEventListener('pointerdown', t.skip, { capture: true });
    document.removeEventListener('keydown', t.skip, { capture: true });
    t.done();
  }

  function stationArt(activity) {
    const host = activity.modes.find((m) => m.creature);
    const def = host ? creatureById(host.creature) : null;
    if (def) return chunkyCreature(def, { mood: isBefriended(def.id) ? 'awake' : 'asleep' });
    return `<svg class="station-prop" viewBox="-30 -30 60 60" aria-hidden="true"><circle r="27" class="ck-badge"/>${propSvg(PROP_FOR[activity.id] ?? 'chord')}</svg>`;
  }

  function showZone(id) {
    const zone = zoneById(id);
    if (!zone) return;
    zoneId = id;
    fromGate = id;
    onZone?.(id);
    const acts = activitiesInZone(id);
    zoneEl.style.setProperty('--zc', zone.color);
    zoneEl.style.setProperty('--zd', zone.deep);
    zoneEl.style.setProperty('--zl', zone.light);
    zoneEl.innerHTML = `
      <div class="zone-head">
        <button type="button" class="back-btn" aria-label="Back to the park">‹ Park</button>
        <div><h2>${zone.icon} ${esc(zone.name)}</h2><p>${esc(zone.tagline)}</p></div>
      </div>
      <ol class="stations">${acts.map((a) => {
        const chips = a.modes.map((m) => {
          const def = m.creature ? creatureById(m.creature) : null;
          const friend = def && isBefriended(def.id);
          return `<button type="button" class="mode-chip${friend ? ' friend' : ''}" data-act="${a.id}" data-mode="${m.id}">${def ? (friend ? '💚' : '💤') : '▶'} ${esc(m.title)}${def ? ` <small>${esc(def.name)}</small>` : ''}</button>`;
        }).join('');
        return `<li class="station" data-act="${a.id}">
          <div class="sta-art">${stationArt(a)}</div>
          <div class="sta-info">
            <h3>${a.icon} ${esc(a.title)}</h3>
            <p>${esc(a.teaches)}</p>
            <div class="sta-modes">${a.modes.length > 1 ? chips : ''}</div>
            <div class="sta-actions">
              <button type="button" class="sta-play" data-act="${a.id}">▶ ${a.engine === 'garden' ? 'Open' : 'Play'}</button>
              <button type="button" class="sta-hear" data-act="${a.id}" aria-label="Hear and see what ${esc(a.title)} teaches">🔊 Hear it</button>
            </div>
          </div>
        </li>`;
      }).join('')}</ol>`;
    zoneEl.querySelector('.back-btn').onclick = () => showHome();
    zoneEl.querySelectorAll('.sta-play').forEach((b) => { b.onclick = () => onLaunch(b.dataset.act); });
    zoneEl.querySelectorAll('.mode-chip').forEach((b) => { b.onclick = () => onLaunch(b.dataset.act, b.dataset.mode); });
    zoneEl.querySelectorAll('.sta-hear').forEach((b) => {
      b.onclick = () => {
        const st = b.closest('.station');
        st.classList.remove('demoing');
        void st.offsetWidth;
        st.classList.add('demoing');
        setTimeout(() => st.classList.remove('demoing'), 3200);
        onDemo?.(b.dataset.act);
      };
    });
    home.classList.add('hidden');
    zoneEl.classList.remove('hidden');
    if (!reducedMotion()) { zoneEl.classList.remove('arrive'); void zoneEl.offsetWidth; zoneEl.classList.add('arrive'); }
    root.scrollTop = 0;
    zoneEl.querySelector('.back-btn').focus({ preventScroll: true });
  }

  function showHome() {
    finishTravel();
    zoneId = null;
    zoneEl.classList.add('hidden');
    home.classList.remove('hidden');
    renderHome();
    root.scrollTop = 0;
    const gate = fromGate && grid.querySelector(`[data-zone="${fromGate}"]`);
    gate?.focus({ preventScroll: true });
  }

  function refresh() {
    if (zoneId) {
      const y = root.scrollTop;
      showZone(zoneId);
      root.scrollTop = y;
    } else renderHome();
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !zoneId || root.classList.contains('hidden')) return;
    if (document.querySelector('.overlay:not(.hidden)') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) return;
    e.preventDefault();
    showHome();
  });
  globalThis.addEventListener?.('resize', () => requestAnimationFrame(drawPaths));

  return {
    showHome, showZone, refresh,
    get zone() { return zoneId; },
    show() { root.classList.remove('hidden'); refresh(); },
    hide() { root.classList.add('hidden'); },
  };
}

// The All-activities sheet: every activity grouped by zone, one tap launches.
export function renderActivityList(container, { isBefriended, onLaunch, starsFor = () => null }) {
  container.innerHTML = ZONES.map((z) => `
    <section class="al-zone" style="--zc:${z.color};--zl:${z.light}">
      <h3>${z.icon} ${esc(z.name)}</h3>
      <div class="al-list">${activitiesInZone(z.id).map((a) => {
        const hosts = a.modes.filter((m) => m.creature);
        const friends = hosts.filter((m) => isBefriended(m.creature)).length;
        return `<button type="button" class="al-item" data-act="${a.id}"><span class="al-icon">${a.icon}</span>
          <span class="al-text"><b>${esc(a.title)}</b><small>${esc(firstSentence(a.teaches))}</small></span>
          ${(() => { const st = starsFor(a); return st ? `<span class="al-stars" aria-label="${st.earned} of ${st.total} stars">⭐ ${st.earned}/${st.total}</span>` : ''; })()}
          ${hosts.length ? `<span class="al-friends" aria-label="${friends} of ${hosts.length} creature friends">${'💚'.repeat(friends)}${'💤'.repeat(hosts.length - friends)}</span>` : ''}</button>`;
      }).join('')}</div>
    </section>`).join('');
  container.querySelectorAll('.al-item').forEach((b) => { b.onclick = () => onLaunch(b.dataset.act); });
}

export { ACTIVITIES, activityById };
