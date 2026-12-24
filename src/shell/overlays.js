// Dialog behaviour for every overlay (challenge, theory, collection, mic,
// modal), applied in one place: when an overlay opens, focus moves into it
// and the world + HUD behind it become inert (keyboard and screen readers
// cannot wander underneath); Escape closes it; focus returns where it was.
// Presentation only — it watches the overlays' existing `hidden` class.

const FOCUSABLE = 'button:not([disabled]), [href], select, input, [tabindex]:not([tabindex="-1"])';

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

export function installOverlayFocus({ overlays, background }) {
  let returnTo = null;
  let returnKey = null;
  let wasOpen = false;
  const sync = () => {
    const top = topOverlay(overlays);
    for (const el of background) {
      if (top) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    }
    if (top && !top.contains(document.activeElement)) {
      if (!wasOpen) { returnTo = document.activeElement; returnKey = restoreKey(returnTo); }
      const target = top.querySelector('.close-btn') ?? top.querySelector(FOCUSABLE);
      target?.focus?.({ preventScroll: true });
    }
    if (!top && wasOpen) {
      const target = returnTo?.isConnected ? returnTo : (returnKey && document.querySelector(returnKey));
      target?.focus?.({ preventScroll: true });
    }
    wasOpen = !!top;
  };
  const mo = new MutationObserver(sync);
  for (const o of overlays) mo.observe(o, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const top = topOverlay(overlays);
    const close = top?.querySelector('.close-btn, [data-escape]'); // PL-7: a box whose way out is a Done button
    if (close) { e.preventDefault(); close.click(); }
  });
  sync();
  return { sync, disconnect: () => mo.disconnect() };
}
