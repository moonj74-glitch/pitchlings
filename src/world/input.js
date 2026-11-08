// Unified input: WASD/arrows on desktop, virtual joystick + camera drag on touch.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.joy = { x: 0, y: 0, active: false }; // -1..1
    this.camDrag = { dx: 0, dy: 0 };         // accumulated camera drag delta
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // ---- touch joystick ----
    const zone = document.getElementById('joystick-zone');
    const knob = document.getElementById('joystick-knob');
    let joyId = null;
    const R = 45;
    const setKnob = (dx, dy) => {
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };
    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      joyId = t.identifier;
      this.joy.active = true;
    }, { passive: false });
    zone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        const rect = zone.getBoundingClientRect();
        let dx = t.clientX - (rect.left + rect.width / 2);
        let dy = t.clientY - (rect.top + rect.height / 2);
        const len = Math.hypot(dx, dy);
        if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
        setKnob(dx, dy);
        this.joy.x = dx / R;
        this.joy.y = dy / R;
      }
    }, { passive: false });
    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        joyId = null;
        this.joy.active = false;
        this.joy.x = 0; this.joy.y = 0;
        setKnob(0, 0);
      }
    };
    zone.addEventListener('touchend', endJoy);
    zone.addEventListener('touchcancel', endJoy);

    // ---- camera drag on the canvas (right-half or any drag that isn't joystick) ----
    let camId = null;
    let lastX = 0, lastY = 0;
    canvas.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (camId === null) { camId = t.identifier; lastX = t.clientX; lastY = t.clientY; }
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (this.buildMode) return; // in build mode, taps place objects instead of orbiting
      for (const t of e.changedTouches) {
        if (t.identifier !== camId) continue;
        this.camDrag.dx += t.clientX - lastX;
        this.camDrag.dy += t.clientY - lastY;
        lastX = t.clientX; lastY = t.clientY;
      }
    }, { passive: true });
    const endCam = (e) => {
      for (const t of e.changedTouches) if (t.identifier === camId) camId = null;
    };
    canvas.addEventListener('touchend', endCam);
    canvas.addEventListener('touchcancel', endCam);

    // Mouse drag for desktop camera orbit.
    let mouseDown = false;
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) { mouseDown = true; lastX = e.clientX; lastY = e.clientY; } });
    window.addEventListener('mouseup', () => { mouseDown = false; });
    window.addEventListener('mousemove', (e) => {
      if (!mouseDown || this.buildMode) return;
      this.camDrag.dx += e.clientX - lastX;
      this.camDrag.dy += e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
    });
  }

  // Movement vector in screen/camera space: x right, y forward (positive = forward).
  moveVector() {
    let x = 0, y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.joy.active) { x += this.joy.x; y -= this.joy.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, moving: len > 0.12 };
  }

  consumeCamDrag() {
    const d = { ...this.camDrag };
    this.camDrag.dx = 0; this.camDrag.dy = 0;
    return d;
  }
}
