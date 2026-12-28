// One keyboard-only trip under reduced motion, including station focus and Escape.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const GL = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const URL = (process.env.PITCHLINGS_URL || 'http://localhost:8080/');
const report = {};
const log = (k, v) => { report[k] = v; console.log(k, JSON.stringify(v)); };

async function start(p) {
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start', { timeout: 90000 });
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  if (await p.evaluate(() => !!__pitchlings.world.tutorial)) await p.click('.w-prompt .wp-skip');
}
(async () => {
  const b = await chromium.launch(GL);
  const errors = [];
  // Only this reduced-motion page participates in the keyboard check.

  // ---------- Keyboard in the world + reduced motion ----------
  const ctx4 = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const p4 = await ctx4.newPage();
  p4.on('pageerror', e => errors.push('keyboard: ' + e.message));
  await start(p4);
  await p4.focus('body');
  const arrived = station => p4.waitForFunction(id => {
    const w = __pitchlings.world;
    return w.station === id && !w.moving;
  }, station, { polling: 200, timeout: 120000 });
  for (const station of ['bandstand', 'garden']) {
    await p4.keyboard.down('ArrowDown');
    try { await arrived(station); } finally { await p4.keyboard.up('ArrowDown'); }
  }
  const kStation = await p4.evaluate(() => __pitchlings.world.station);
  console.log('walked-down-to', JSON.stringify(await p4.evaluate(() => ({ s: __pitchlings.world.station, n: __pitchlings.world.node, m: __pitchlings.world.moving }))));
  await p4.keyboard.press('Enter');
  await p4.waitForTimeout(500);
  await p4.waitForSelector('#settlement-view:not(.hidden)');
  const kGarden = await p4.isVisible('#settlement-view');
  await p4.click('.st-back');
  await p4.waitForTimeout(600);
  assert.equal(await p4.evaluate(() => __pitchlings.world.walkTo('note-names')), true);
  await arrived('note-names');
  await p4.focus('body');
  await p4.keyboard.press('Enter');
  await p4.waitForTimeout(500);
  await p4.waitForSelector('#challenge-overlay:not(.hidden)');
  const kOverlay = await p4.evaluate(() => [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id));
  const kFocusInside = await p4.evaluate(() => !!document.activeElement.closest('.overlay'));
  await p4.keyboard.press('Escape');
  await p4.waitForTimeout(500);
  log('keyboard-world', { walkedDownTo: kStation, enterOpensGarden: kGarden, enterOpens: kOverlay, focusInside: kFocusInside,
    escapeClosed: await p4.evaluate(() => !document.querySelector('.overlay:not(.hidden)')), stillAt: await p4.evaluate(() => __pitchlings.world.station) });
  assert.equal(kStation, 'garden');
  assert.ok(kGarden && kOverlay.includes('challenge-overlay') && kFocusInside);
  assert.ok(report['keyboard-world'].escapeClosed);
  assert.equal(report['keyboard-world'].stillAt, 'note-names');
  await ctx4.close();

  log('errors', errors);
  assert.deepEqual(errors, []);
  await b.close();
})();
