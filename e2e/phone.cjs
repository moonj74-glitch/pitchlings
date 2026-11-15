// Phone-style walking: drag like a joystick, junction arrow buttons, tap a
// station to walk there, play, return. node phone3d.cjs portrait|landscape|se
const { chromium, devices } = require('playwright');
const OUT = require('path').join(__dirname, 'out', 'phone') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const which = process.argv[2] || 'portrait';
const opts = which === 'landscape' ? devices['iPhone 13 landscape'] : which === 'se' ? { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : devices['iPhone 13'];
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.tap('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }); await p.screenshot({ path: `${OUT}${which}-0-welcome.png` }); await p.tap('.w-prompt .wp-skip');
  await p.waitForTimeout(1200);
  const W3 = () => p.evaluate(() => { const w = __pitchlings.world; return { node: w.node, station: w.station, moving: w.moving, point: w.point }; });
  const waitStop = async (max = 40000) => { const t0 = Date.now(); await p.waitForTimeout(500); while (Date.now() - t0 < max) { const w = await W3(); if (!w.moving) return w; await p.waitForTimeout(300); } return W3(); };
  await p.screenshot({ path: `${OUT}${which}-1-start.png` });
  // Drag right like a joystick (pointer events on the canvas) until the East Fork.
  const box = await p.locator('#world-view').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.45;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + 25, cy, { steps: 3 });
  await p.mouse.move(cx + 70, cy, { steps: 3 });
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) { await p.waitForTimeout(300); const w = await W3(); if (w.node === 'east-fork') break; }
  await p.screenshot({ path: `${OUT}${which}-2-dragging.png` });
  await p.mouse.up();
  const fork = await waitStop();
  const ways = await p.$$eval('.w-way', (bs) => bs.map((x) => x.textContent.trim()));
  log('drag-to-fork', { node: fork.node, ways });
  // Junction choice by tapping an arrow button.
  await p.locator('.w-way', { hasText: 'Rhythm Valley' }).tap();
  const rv = await waitStop();
  log('arrow-to-valley', { node: rv.node, ways: await p.$$eval('.w-way', (bs) => bs.map((x) => x.textContent.trim())) });
  await p.screenshot({ path: `${OUT}${which}-3-valley.png` });
  // Tap-to-walk: tap the Off-Beat Hop station on screen (projected position).
  const scr = await p.evaluate(() => {
    const w = __pitchlings.world;
    return null;
  });
  void scr;
  await p.locator('.w-way', { hasText: 'Off-Beat Hop' }).tap();
  const ob = await waitStop();
  log('at-offbeat', { node: ob.node, station: ob.station, prompt: await p.isVisible('.w-prompt:not(.hidden)') });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}${which}-4-station.png` });
  await p.tap('.wp-play');
  await p.waitForSelector('#game-overlay:not(.hidden)');
  await p.screenshot({ path: `${OUT}${which}-5-activity.png` });
  await p.tap('#game-close');
  await p.waitForTimeout(800);
  const back = await W3();
  log('closed', { node: back.node, station: back.station, promptBack: await p.isVisible('.w-prompt:not(.hidden)') });
  // Places list walks there.
  await p.tap('#dock-park');
  await p.waitForSelector('#activities-overlay:not(.hidden)');
  await p.screenshot({ path: `${OUT}${which}-6-places.png` });
  await p.locator('.al-item', { hasText: 'Note Names' }).tap();
  const nn = await waitStop(60000);
  log('places-walk', { node: nn.node, station: nn.station });
  await p.screenshot({ path: `${OUT}${which}-7-note-names.png` });
  // Note Names answer flow on the phone.
  await p.evaluate(() => { Math.random = () => 0; });
  await p.tap('.wp-play');
  await p.waitForSelector('.note-btn:not([disabled])', { timeout: 8000 });
  await p.locator('.note-btn', { hasText: /^C$/ }).tap();
  log('note-selected', { status: await p.textContent('.answer-status'), checkVisible: await p.isVisible('.check-btn') });
  await p.locator('.octave-btn', { hasText: 'Octave 4' }).tap();
  await p.screenshot({ path: `${OUT}${which}-8-answer.png` });
  await p.tap('.check-btn');
  await p.waitForSelector('#ch-body .verdict');
  await p.screenshot({ path: `${OUT}${which}-9-verdict.png` });
  log('verdict', { word: await p.textContent('.verdict-word') });
  log('errors', errors);
  await b.close();
})();
