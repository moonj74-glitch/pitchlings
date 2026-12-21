// When did the finger (or key) really go down? Pure module — unit-testable in Node.
//
// A handler runs when the page gets round to it. On a busy or slow device that can be 100 ms or more after the tap, and
// a player who kept perfect time would be told the beat wobbled. The browser stamps each event with the moment it
// happened, so rhythm games use that. The answer is always on the performance.now() clock, like everything they score.

// A stamp older than this is not believed (a clock that slipped while the phone slept, or an old event sent again).
export const MAX_TAP_DELAY_MS = 1000;
const ROUNDING_MS = 2; // browsers round the two clocks separately, so a stamp can look very slightly ahead

export function tapTime(e, now = performance.now(), wallNow = Date.now()) {
  let t = e?.timeStamp;
  if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0) return now;
  if (t > now + ROUNDING_MS) t = now - (wallNow - t); // some older browsers count from 1970, not from page load
  if (t > now + ROUNDING_MS || t < now - MAX_TAP_DELAY_MS) return now;
  return Math.min(t, now);
}
