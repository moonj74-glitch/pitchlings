// How much the 3D world asks of the graphics chip: draw calls and triangles per
// frame at a few places (software rendering, so frame times are not meaningful).
const { chromium, devices } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(devices['iPhone 13']);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  await p.waitForTimeout(1500);
  const info = () => p.evaluate(() => { const r = __pitchlings.world.renderer; const i = r.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length, pixelRatio: r.getPixelRatio(), shadows: r.shadowMap.enabled, quality: __pitchlings.world.quality ?? null }; });
  const rows = {};
  rows.plaza = await info();
  for (const to of ['grove', 'highlands', 'valley']) {
    await p.evaluate((t) => __pitchlings.world.walkTo(t), to);
    for (let i = 0; i < 300; i++) { await p.waitForTimeout(300); if (!(await p.evaluate(() => __pitchlings.world.moving))) break; }
    await p.waitForTimeout(800);
    rows[to] = await info();
  }
  for (const [k, v] of Object.entries(rows)) console.log(k.padEnd(10), JSON.stringify(v));
  // The phone takes the graphics context away, then gives it back.
  const frame = () => p.evaluate(() => __pitchlings.world.renderer.info.render.frame);
  const ext = 'const e = __pitchlings.world.renderer.getContext().getExtension("WEBGL_lose_context");';
  await p.evaluate(`${ext} window.__lose = e; e.loseContext();`);
  await p.waitForTimeout(1500);
  const f1 = await frame(); await p.waitForTimeout(1500); const f2 = await frame();
  const lost = await p.evaluate(() => __pitchlings.world.quality.lost);
  await p.evaluate(() => window.__lose.restoreContext());
  await p.waitForTimeout(2500);
  const f3 = await frame(); await p.waitForTimeout(2000); const f4 = await frame();
  const back = await p.evaluate(() => ({ lost: __pitchlings.world.quality.lost, card: !document.querySelector('.w-lost').classList.contains('hidden') }));
  // And once more without giving it back: after a few seconds a reload card appears.
  await p.evaluate(() => window.__lose.loseContext());
  await p.waitForTimeout(5500);
  const card = await p.evaluate(() => !document.querySelector('.w-lost').classList.contains('hidden'));
  await p.screenshot({ path: require('path').join(__dirname, 'out', 'context-lost.png') }).catch(() => {});
  const result = { lostSeen: lost, drawingStopped: f2 === f1, drawingResumed: f4 > f3, recovered: back, reloadCardWhenNotBack: card };
  console.log('context-loss', JSON.stringify(result));
  const ok = lost && f2 === f1 && f4 > f3 && !back.lost && !back.card && card;
  console.log(ok && !errors.length ? 'ALL PASSED' : 'FAILED context loss or page errors');
  console.log('errors', JSON.stringify(errors));
  await b.close();
})();
