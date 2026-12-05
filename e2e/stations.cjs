// Every activity through the world: Places -> walk -> prompt -> Play -> the
// right panel -> close -> still at the station. node stations3d.cjs [w h]
const { chromium } = require('playwright');
const OUT = require('path').join(__dirname, 'out', 'stations') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const [W = 1280, H = 800] = process.argv.slice(2).map(Number);
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 900 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  const W3 = () => p.evaluate(() => { const w = __pitchlings.world; return { node: w.node, station: w.station, moving: w.moving, camera: w.camera }; });
  const acts = await p.evaluate(() => [...document.querySelectorAll('#activities-body .al-item')].length);
  void acts;
  const list = ['note-names', 'starfall', 'tuning-garden', 'chorus', 'sing-back', 'sing-memory', 'tap-back', 'tempo', 'meter', 'offbeat', 'pickup', 'polyrhythm',
    'workshop', 'homecoming', 'hall', 'circle', 'crystal-stairs', 'mode-lanterns', 'composer', 'dynamics', 'bandstand', 'garden'];
  const expect = (id) => (['note-names', 'sing-back', 'sing-memory', 'tap-back'].includes(id) ? '#challenge-overlay'
    : ['workshop', 'hall', 'circle'].includes(id) ? '#theory-overlay' : id === 'garden' ? '#settlement-view' : '#game-overlay');
  const rows = [];
  for (const id of list) {
    const row = { id };
    try {
      await p.click('#dock-park');
      await p.waitForSelector('#activities-overlay:not(.hidden)');
      const title = await p.evaluate((x) => __pitchlings.zoneById && document.querySelector(`.al-item[data-act="${x}"] b`).textContent, id);
      await p.click(`.al-item[data-act="${id}"]`);
      const t0 = Date.now();
      await p.waitForTimeout(600);
      let w;
      while (Date.now() - t0 < 90000) { w = await W3(); if (!w.moving) break; await p.waitForTimeout(400); }
      // let the follow camera settle (it eases in)
      for (let k = 0, calm = 0; k < 60 && calm < 2; k++) { const c1 = (await W3()).camera; await p.waitForTimeout(500); const c2 = (await W3()).camera; calm = Math.hypot(c1.x - c2.x, c1.z - c2.z, c1.y - c2.y) < 0.003 ? calm + 1 : 0; }
      w = await W3();
      row.walkedS = Math.round((Date.now() - t0) / 1000);
      row.station = w.station;
      row.prompt = (await p.textContent('.w-prompt .wp-title b').catch(() => '')).trim();
      row.promptMatches = row.prompt.includes(title);
      const cam = w.camera;
      await p.click('.wp-play');
      await p.waitForSelector(`${expect(id)}:not(.hidden)`, { timeout: 8000 });
      row.opened = expect(id);
      await p.waitForTimeout(300);
      if (id === 'garden') await p.click('.st-back'); else await p.click(`${expect(id)} .close-btn`);
      await p.waitForTimeout(1200);
      const after = await W3();
      row.backAt = after.station;
      row.cameraKept = Math.hypot(after.camera.x - cam.x, after.camera.z - cam.z, after.camera.y - cam.y) < 0.05;
      row.ok = row.station === id && row.promptMatches && row.backAt === id && row.cameraKept;
    } catch (e) { row.error = e.message.split('\n')[0]; await p.screenshot({ path: `${OUT}station-FAIL-${id}.png` }); }
    rows.push(row);
    log('station', row);
  }
  log('summary', { ok: rows.filter((r) => r.ok).length, of: rows.length });
  if (rows.some((r) => !r.ok)) console.log('FAILED', rows.filter((r) => !r.ok).map((r) => r.id).join(', '));
  log('errors', errors);
  await b.close();
})();
