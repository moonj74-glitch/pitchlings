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

export function installOverlayFocus({ overlays, background }) {
  let returnTo = null;
  let wasOpen = false;
  const sync = () => {
    const top = topOverlay(overlays);
    for (const el of background) {
      if (top) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    }
    if (top && !top.contains(document.activeElement)) {
      if (!wasOpen) returnTo = document.activeElement;
      const target = top.querySelector('.close-btn') ?? top.querySelector(FOCUSABLE);
      target?.focus?.({ preventScroll: true });
    }
    if (!top && wasOpen && returnTo?.isConnected) returnTo.focus?.({ preventScroll: true });
    wasOpen = !!top;
  };
  const mo = new MutationObserver(sync);
  for (const o of overlays) mo.observe(o, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const top = topOverlay(overlays);
    const close = top?.querySelector('.close-btn');
    if (close) { e.preventDefault(); close.click(); }
  });
  sync();
  return { sync, disconnect: () => mo.disconnect() };
}
