// When a round ends, focus moves to the button that goes on. If the player is
// still holding Space or Enter from the last tap, the browser would press that
// button for them and the result would flash past. So the button waits for a
// key that went down after it appeared. Touch, mouse and new key presses work
// at once.
export function focusFresh(button, options) {
  let fresh = false;
  const pressKey = (e) => e.key === ' ' || e.key === 'Enter';
  button.addEventListener('keydown', (e) => {
    if (!pressKey(e)) return;
    if (!e.repeat) fresh = true;
    else if (!fresh) e.preventDefault();
  });
  button.addEventListener('keyup', (e) => { if (pressKey(e) && !fresh) e.preventDefault(); });
  button.focus?.(options);
}
