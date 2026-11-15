// One picture of each region, to show that each has its own look. node regions.cjs [portrait|desktop]
const { chromium, devices } = require('playwright');
const which = process.argv[2] || 'portrait';
const OUT = require('path').join(__dirname, 'out', 'regions') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const opts = which === 'desktop' ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } : devices['iPhone 13'];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(opts);
  // A player with a few friends, so creatures are awake and one walks along.
  await ctx.addInitScript(() => {
    if (localStorage.getItem('pitchlings.save.v1')) return;
    localStorage.setItem('pitchlings.save.v1', JSON.stringify({ version: 1, seenIntro: true, resources: { shards: 40, notes: 9 }, world: { greeted: true, gift: true },
      collection: ['pentatonic', 'tempo', 'tonic', 'dorian-grayfox', 'crescendo'].map((s, i) => ({ speciesId: s, rarity: 'common', caughtAt: 1000 + i, source: 'park', performance: 0.9 })) }));
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/') + '?quality=high');
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  for (const [name, to] of [['1-pitch-grove', 'grove'], ['2-rhythm-valley', 'valley'], ['3-harmony-highlands', 'highlands'], ['4-scale-caverns', 'st-crystal-stairs'], ['5-composition-kingdom', 'st-composer'], ['6-home', 'garden']]) {
    await p.evaluate((t) => __pitchlings.world.walkTo(t), to);
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}${which}-${name}-walking.png` });
    for (let i = 0; i < 300; i++) { await p.waitForTimeout(300); if (!(await p.evaluate(() => __pitchlings.world.moving))) break; }
    await p.waitForTimeout(4000);
    await p.screenshot({ path: `${OUT}${which}-${name}.png` });
    console.log(name, JSON.stringify(await p.evaluate(() => ({ node: __pitchlings.world.node, labels: __pitchlings.world.labels, comp: __pitchlings.world.companion }))));
  }
  console.log('errors', JSON.stringify(errors));
  await b.close();
})();
