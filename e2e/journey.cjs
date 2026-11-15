// One continuous 3D journey through the real interface.
// node journey3d.cjs [width height]
const { chromium } = require('playwright');
const OUT = require('path').join(__dirname, 'out', 'journey') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const [W = 1280, H = 800] = process.argv.slice(2).map(Number);
const tag = `${W}x${H}`;
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 900 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const start = async () => {
    await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
    await p.waitForSelector('#btn-start:not([disabled])');
    await p.click('#btn-start');
    await p.waitForFunction(() => window.__pitchlings?.world || !document.querySelector('#park-view').classList.contains('hidden'), null, { timeout: 20000 });
    await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
    await p.waitForTimeout(1500);
  };
  const W3 = () => p.evaluate(() => { const w = __pitchlings.world; return w && { node: w.node, pos: w.pos, point: w.point, station: w.station, moving: w.moving, camera: w.camera }; });
  await start();
  log('start', { world: await W3(), worldVisible: await p.isVisible('#world-view'), parkHidden: await p.isHidden('#park-view') });
  await p.screenshot({ path: `${OUT}${tag}-1-start.png` });
  // Walk left with the keyboard until the avatar stops (the West Fork asks).
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(Math.round(n / 2)); }; requestAnimationFrame(f); }));
  log('fps', fps);
  // Hold a direction until the avatar stops on its own (a junction or station).
  const holdUntilStop = async (key, maxMs = 40000) => {
    await p.keyboard.down(key);
    const t0 = Date.now();
    await p.waitForTimeout(600);
    while (Date.now() - t0 < maxMs) {
      const w = await W3();
      if (w.node && !w.moving) break;
      await p.waitForTimeout(250);
    }
    await p.keyboard.up(key);
    await p.waitForTimeout(400);
  };
  await p.focus('body');
  await holdUntilStop('ArrowLeft');
  const fork = await W3();
  const ways = await p.$$eval('.w-way', (b) => b.map((x) => x.textContent.trim()));
  log('at-fork', { node: fork.node, ways });
  await p.screenshot({ path: `${OUT}${tag}-2-junction.png` });
  // Choose a direction: up (towards Pitch Grove), walk until the station stops us.
  await holdUntilStop('ArrowUp');
  await p.waitForTimeout(600);
  const st = await W3();
  log('at-station', { node: st.node, station: st.station, prompt: await p.isVisible('.w-prompt:not(.hidden)'), promptText: (await p.textContent('.w-prompt')).replace(/\s+/g, ' ').slice(0, 90) });
  await p.screenshot({ path: `${OUT}${tag}-3-station.png` });
  for (let k = 0; k < 40; k++) { const c1 = (await W3()).camera; await p.waitForTimeout(500); const c2 = (await W3()).camera; if (Math.hypot(c1.x - c2.x, c1.y - c2.y, c1.z - c2.z) < 0.01) break; }
  const camBefore = (await W3()).camera;
  // Play: Arpeggio's Note Names with the repaired answer flow.
  await p.evaluate(() => { window.__rnd = Math.random; Math.random = () => 0; });
  await p.click('.wp-play');
  await p.waitForSelector('#challenge-overlay:not(.hidden)');
  for (let r = 0; r < 5; r++) {
    await p.waitForSelector('.note-btn:not([disabled])', { timeout: 8000 });
    await p.locator('.note-btn', { hasText: /^C$/ }).click();
    await p.locator('.octave-btn', { hasText: 'Octave 4' }).click();
    if (r === 0) await p.screenshot({ path: `${OUT}${tag}-4-answer.png` });
    await p.click('.check-btn');
    await p.waitForSelector('#ch-body .verdict');
    if (r === 0) await p.screenshot({ path: `${OUT}${tag}-5-verdict.png` });
    await p.click('.verdict-next');
  }
  await p.evaluate(() => { Math.random = window.__rnd; });
  await p.waitForSelector('text=joined your collection');
  await p.screenshot({ path: `${OUT}${tag}-6-reward.png` });
  await p.locator('#ch-body button', { hasText: '‹ Back to walking' }).click();
  await p.waitForTimeout(1500);
  const back = await W3();
  log('returned', { node: back.node, sameCamera: Math.hypot(back.camera.x - camBefore.x, back.camera.y - camBefore.y, back.camera.z - camBefore.z) < 0.05, overlayClosed: await p.isHidden('#challenge-overlay'), befriended: await p.evaluate(() => __pitchlings.state.collection.map((c) => c.speciesId)) });
  await p.screenshot({ path: `${OUT}${tag}-7-back-walking.png` });
  // Keep walking: continue up the branch.
  await holdUntilStop('ArrowUp');
  log('walked-on', { node: (await W3()).node, station: (await W3()).station });
  // Reload: progress and position kept.
  await p.waitForTimeout(400);
  await start();
  const after = await W3();
  log('after-reload', { node: after.node, station: after.station, collection: await p.evaluate(() => __pitchlings.state.collection.map((c) => c.speciesId)), saved: await p.evaluate(() => __pitchlings.state.world) });
  await p.screenshot({ path: `${OUT}${tag}-8-reload.png` });
  log('errors', errors);
  await b.close();
})();
