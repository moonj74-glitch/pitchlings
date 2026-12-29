// Dialog behaviour for every overlay (challenge, theory, collection, mic,
// modal), applied in one place: when an overlay opens, focus moves into it
// and the world + HUD behind it become inert (keyboard and screen readers
// cannot wander underneath); Escape closes it; focus returns where it was.
// Presentation only — it watches the overlays' existing `hidden` class.

const FOCUSABLE = 'button:not([disabled]), [href], select, input, [tabindex]:not([tabindex="-1"])';
const TAB_STOPS = 'button:not([disabled]), [href], select:not([disabled]), input:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function topOverlay(overlays) {
  const open = overlays.filter((o) => !o.classList.contains('hidden'));
  return open.length ? open[open.length - 1] : null;
}

// A selector that finds the same control again if the view behind the overlay
// re-rendered while it was open (e.g. a park station refreshed after a win).
export function restoreKey(el) {
  if (!el || el === globalThis.document?.body || !el.classList?.length) return null;
  const cls = `.${[...el.classList].filter((c) => /^[a-z][\w-]*$/i.test(c))[0]}`;
  for (const attr of ['data-act', 'data-mode', 'data-zone']) {
    const v = el.getAttribute?.(attr);
    if (v) return `${cls}[${attr}="${v}"]`;
  }
  return el.id ? `#${el.id}` : null;
}

// Tab and Shift+Tab stay inside the open dialog, also where a browser has no
// `inert` (GREV v3, Vibe C8). Returns the control to move to, or null to let
// the browser move focus as usual.
// `inside` says whether focus is already somewhere in the dialog.
export function trapTarget(focusables, active, shift, inside = false) {
  const list = focusables.filter(Boolean);
  if (!list.length) return null;
  const i = list.indexOf(active);
  if (i === -1) return inside ? null : (shift ? list[list.length - 1] : list[0]);
  if (shift && i === 0) return list[list.length - 1];
  if (!shift && i === list.length - 1) return list[0];
  return null;
}

const shown = (el) => !el.closest?.('.hidden') && el.getClientRects?.().length !== 0;

export function installOverlayFocus({ overlays, background }) {
  let returnTo = null;
  let returnKey = null;
  let wasOpen = false;
  let previous = null;
  const nested = new WeakMap();
  const sync = () => {
    const top = topOverlay(overlays);
    for (const el of background) {
      if (top) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    }
    if (top && !top.contains(document.activeElement)) {
      if (!wasOpen) { returnTo = document.activeElement; returnKey = restoreKey(returnTo); }
      if (previous && previous !== top && previous.contains(document.activeElement)) {
        nested.set(previous, document.activeElement);
      }
      const prior = nested.get(top);
      nested.delete(top);
      const target = prior && top.contains(prior) && !prior.disabled && shown(prior)
        ? prior : top.querySelector('.close-btn') ?? top.querySelector(FOCUSABLE);
      target?.focus?.({ preventScroll: true });
    }
    if (!top && wasOpen) {
      const target = returnTo?.isConnected ? returnTo : (returnKey && document.querySelector(returnKey));
      target?.focus?.({ preventScroll: true });
    }
    previous = top;
    wasOpen = !!top;
  };
  const mo = new MutationObserver(sync);
  for (const o of overlays) mo.observe(o, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const top = topOverlay(overlays);
      if (!top) return;
      const active = document.activeElement;
      const target = trapTarget([...top.querySelectorAll(TAB_STOPS)].filter(shown), active, e.shiftKey, top.contains(active));
      if (target) { e.preventDefault(); target.focus?.({ preventScroll: true }); }
      return;
    }
    if (e.key !== 'Escape') return;
    const top = topOverlay(overlays);
    const close = top?.querySelector('.close-btn, [data-escape]'); // PL-7: a box whose way out is a Done button
    if (close) { e.preventDefault(); close.click(); }
  });
  sync();
  return { sync, disconnect: () => mo.disconnect() };
}
