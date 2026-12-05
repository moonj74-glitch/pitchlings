// Acceptance part 2: original challenges (simulated microphone for singing),
// mic denial, theory creatures, garden, composer, wrong answers, duplicate
// awards, cancel and background, restart, backup/restore, legacy save,
// keyboard, reduced motion and touch-target sizes.
const { chromium } = require('playwright');
const GL = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const fs = require('fs');
const OUT = require('path').join(__dirname, 'out', 'keyboard') + '/';
fs.mkdirSync(OUT, { recursive: true });
const URL = (process.env.PITCHLINGS_URL || 'http://localhost:8080/');
const report = {};
const log = (k, v) => { report[k] = v; console.log(k, JSON.stringify(v)); };

async function start(p) {
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
}
const st = (p) => p.evaluate(() => JSON.parse(JSON.stringify(__pitchlings.state)));
const tapAt = (p, sel, times, hold = 40) => p.evaluate(({ sel, times, hold }) => {
  const pad = document.querySelector(sel);
  for (const t of times) setTimeout(() => {
    pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
    setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })), hold);
  }, Math.max(0, t - performance.now()));
}, { sel, times, hold });

(async () => {
  const b = await chromium.launch(GL);
  const errors = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true });
  await ctx.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await start(p);

  // ---------- Keyboard in the world + reduced motion ----------
  const ctx4 = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const p4 = await ctx4.newPage();
  await start(p4);
  await p4.focus('body');
  await p4.keyboard.down('ArrowDown');
  for (let i = 0; i < 400; i++) { await p4.waitForTimeout(250); const w = await p4.evaluate(() => ({ s: __pitchlings.world.station, m: __pitchlings.world.moving })); if (w.s === 'garden' && !w.m) break; if (!w.m && w.s) { await p4.keyboard.up('ArrowDown'); await p4.keyboard.down('ArrowDown'); await p4.waitForFunction(() => __pitchlings.world.moving, null, { timeout: 10000 }).catch(() => {}); } } // the Bandstand stops the walk on the way
  await p4.keyboard.up('ArrowDown');
  const kStation = await p4.evaluate(() => __pitchlings.world.station);
  console.log('walked-down-to', JSON.stringify(await p4.evaluate(() => ({ s: __pitchlings.world.station, n: __pitchlings.world.node, m: __pitchlings.world.moving }))));
  await p4.keyboard.press('Enter');
  await p4.waitForTimeout(500);
  const kGarden = await p4.isVisible('#settlement-view');
  await p4.click('.st-back');
  await p4.waitForTimeout(600);
  await p4.evaluate(() => __pitchlings.world.walkTo('note-names'));
  for (let i = 0; i < 500; i++) { await p4.waitForTimeout(300); if (!(await p4.evaluate(() => __pitchlings.world.moving))) break; }
  await p4.focus('body');
  await p4.keyboard.press('Enter');
  await p4.waitForTimeout(500);
  const kOverlay = await p4.evaluate(() => [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id));
  const kFocusInside = await p4.evaluate(() => !!document.activeElement.closest('.overlay'));
  await p4.keyboard.press('Escape');
  await p4.waitForTimeout(500);
  log('keyboard-world', { walkedDownTo: kStation, enterOpensGarden: kGarden, enterOpens: kOverlay, focusInside: kFocusInside,
    escapeClosed: await p4.evaluate(() => !document.querySelector('.overlay:not(.hidden)')), stillAt: await p4.evaluate(() => __pitchlings.world.station) });
  await ctx4.close();

  log('errors', errors);
  await b.close();
})();
