// The player lets go of the key about a meter before the bandstand: its card is there, so its songs must play too, and
// go on playing (code check, December 26, 2026). Claude, Opus 5.6 (claude-opus-5-6).
const { chromium, devices } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext(devices['iPhone 13'])).newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let real = 0, shown = 0; window.__slow = 1; window.requestAnimationFrame = (fn) => raf((t) => { if (t > real) { shown += (t - real) * window.__slow; real = t; } fn(shown); }); });
  await p.goto(`${URL}?quality=low`); await p.waitForSelector('#btn-start:not([disabled])'); await p.click('#btn-start'); await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  // From the bandstand, one frame's step on slowed frames: the card still shows, and the player stands on no path point.
  const at = await p.evaluate(async () => {
    const w = __pitchlings.world, frame = () => new Promise(requestAnimationFrame), key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k, bubbles: true }));
    w.walkTo('bandstand'); for (let i = 0; i < 900 && !(w.station === 'bandstand' && w.node && !w.moving); i++) await frame();
    window.__slow = 0.15; key('keydown', 'ArrowUp'); for (let i = 0; i < 40 && w.node; i++) await frame(); key('keyup', 'ArrowUp'); window.__slow = 1; for (let i = 0; i < 6; i++) await frame();
    return { station: w.station, node: w.node, moving: w.moving };
  });
  console.log('stopped', JSON.stringify(at)); let bad = '';
  if (at.station !== 'bandstand' || at.moving || at.node != null) bad = 'the test did not stop just short of the bandstand';
  await p.click('.w-prompt .wp-play'); await p.waitForSelector('#game-overlay:not(.hidden) .bs-song'); await p.locator('.bs-song').first().locator('button').click();
  await p.waitForTimeout(2500); const show = await p.evaluate(() => __pitchlings.world.performance); console.log('show', JSON.stringify(show)); if (!bad && !show) bad = 'no song plays';
  if (errors.length) bad = errors[0]; if (bad) { console.log('FAILED ' + bad); process.exitCode = 1; } else console.log('ok'); await b.close();
})();
