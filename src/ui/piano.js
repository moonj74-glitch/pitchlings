// A playable on-screen piano for the music-theory activities. Keys are real
// buttons (VoiceOver reads their names); marked keys show the spelled note
// name the activity uses (so C♯ shows as C♯ in A major and D♭ in A♭ major).
const BLACK = new Set([1, 3, 6, 8, 10]);
const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
// Minimum width of a white key in px: keeps every key thumb-tappable on a
// phone; the strip scrolls horizontally instead of shrinking keys.
export const MIN_WHITE_KEY_PX = 36;

export function keyLabel(midi) {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return BLACK.has(pc) ? `${SHARP[pc]}${oct} / ${FLAT[pc]}${oct}` : `${SHARP[pc]}${oct}`;
}

export function createPiano({ lo = 60, hi = 83, onPress = () => {}, ariaLabel = 'Piano keyboard' } = {}) {
  const el = document.createElement('div');
  el.className = 'piano';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', ariaLabel);
  const whites = [];
  for (let m = lo; m <= hi; m++) if (!BLACK.has(((m % 12) + 12) % 12)) whites.push(m);
  const w = 100 / whites.length;
  const keys = new Map();
  for (let m = lo; m <= hi; m++) {
    const black = BLACK.has(((m % 12) + 12) % 12);
    const b = document.createElement('button');
    b.className = `pkey ${black ? 'black' : 'white'}`;
    b.type = 'button';
    b.dataset.midi = String(m);
    b.setAttribute('aria-label', keyLabel(m));
    const tag = document.createElement('span');
    tag.className = 'pkey-tag';
    b.appendChild(tag);
    if (black) {
      const leftWhite = whites.filter((x) => x < m).length;
      b.style.left = `${leftWhite * w - w * 0.3}%`;
      b.style.width = `${w * 0.6}%`;
    } else {
      b.style.width = `${w}%`;
    }
    // Touch: a key plays when the finger lifts without having moved, so a
    // swipe to scroll the strip never adds or removes a chord note (the
    // browser sends pointercancel when it takes over a scroll). The
    // synthetic click that follows a touch is swallowed; mouse uses click.
    let touchAt = 0;
    let down = null;
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') down = { x: e.clientX ?? 0, y: e.clientY ?? 0 };
    });
    b.addEventListener('pointercancel', () => { down = null; });
    b.addEventListener('pointerup', (e) => {
      if (!down) return;
      const moved = Math.hypot((e.clientX ?? 0) - down.x, (e.clientY ?? 0) - down.y);
      down = null;
      if (moved > 10) return;
      touchAt = Date.now();
      onPress(m);
    });
    b.addEventListener('click', () => {
      if (Date.now() - touchAt < 600) return;
      onPress(m);
    });
    keys.set(m, b);
    el.appendChild(b);
  }
  el.style.minWidth = `${whites.length * MIN_WHITE_KEY_PX}px`;
  return {
    el,
    keys,
    // marks: Map<midi, { cls: string, label: string }>
    mark(marks) {
      for (const [m, b] of keys) {
        const mk = marks.get(m);
        b.className = `pkey ${b.classList.contains('black') ? 'black' : 'white'}${mk ? ` on ${mk.cls ?? ''}` : ''}`;
        b.firstChild.textContent = mk?.label ?? '';
        b.setAttribute('aria-pressed', mk ? 'true' : 'false');
      }
    },
    flash(midi) {
      const b = keys.get(midi);
      if (!b) return;
      b.classList.remove('flash');
      void b.offsetWidth;
      b.classList.add('flash');
    },
  };
}
