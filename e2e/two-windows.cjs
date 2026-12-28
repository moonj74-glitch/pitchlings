// PL-1 in real windows: an older window never writes over newer progress, whether it hears of the other window at once
// or was asleep and never did. Made-up progress only.
const { chromium } = require('playwright');
const GL = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const KEY = 'pitchlings.save.v1';
let bad = 0;
const ok = (name, v) => { if (!v) bad++; console.log(`${v ? '✓' : '✗'} ${name}`); };
(async () => {
  const b = await chromium.launch(GL);
  for (const asleep of [false, true]) {
    const which = asleep ? 'a window that was asleep' : 'a window that is told';
    const ctx = await b.newContext({ viewport: { width: 1024, height: 768 } });
    const errors = [];
    const open = async (deaf) => {
      const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
      if (deaf) await p.addInitScript(() => addEventListener('storage', (e) => e.stopImmediatePropagation(), true));
      p.setDefaultTimeout(60000);
      await p.goto(URL); await p.waitForSelector('#btn-start:not([disabled])'); await p.click('#btn-start');
      await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 60000 }); // a computer without a graphics card needs long for the park
      return p;
    };
    const older = await open(asleep);
    const newer = await open(false);
    // Both windows sit open past the ten-second timer: neither writes, so neither stops the other.
    if (!asleep) {
      const at = await newer.evaluate((k) => localStorage.getItem(k), KEY);
      await newer.waitForTimeout(12000);
      ok('two idle windows: the save is untouched', at === await newer.evaluate((k) => localStorage.getItem(k), KEY));
      ok('two idle windows: neither has stopped saving', !(await older.locator('#other-tab-reload').isVisible()) && !(await newer.locator('#other-tab-reload').isVisible()));
    }
    // The newer window earns stars, and its save is written.
    await newer.evaluate(() => { const g = window.__pitchlings; g.state.resources.shards = 300; g.ui.ctx?.save?.(); g.ui.save?.(); });
    await newer.evaluate(() => dispatchEvent(new Event('pagehide'))); // leaving the page writes the save
    const stars = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).resources.shards, KEY);
    // pagehide requests an exclusive write. Dispatching a synthetic event
    // returns before that lock is granted. Observe the slot, not a timer.
    await newer.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.resources.shards === 300,
      KEY, { polling: 50, timeout: 5000 });
    ok(`${which}: the newer window's 300 stars are saved`, await stars(newer) === 300);
    await older.bringToFront();
    await older.evaluate(() => { window.__pitchlings.state.resources.shards = 1; dispatchEvent(new Event('pagehide')); }); // the older window tries to write its own
    await older.waitForTimeout(400);
    ok(`${which}: they are still there after the older window tries to save`, await stars(older) === 300);
    ok(`${which}: the older window says it has stopped saving`, await older.locator('#other-tab-reload').isVisible());
    await older.click('#other-tab-reload'); await older.waitForSelector('#btn-start:not([disabled])');
    ok(`${which}: after Reload it has the 300 stars`, await older.evaluate(() => window.__pitchlings.state.resources.shards) === 300);
    ok(`${which}: no page errors ${errors.join(' | ')}`, !errors.length);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `FAILED (${bad})` : 'All passed.');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message); process.exit(1); });
