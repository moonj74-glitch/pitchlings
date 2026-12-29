// Home-screen install and offline play: the manifest and icons load, the offline
// worker installs, and after going offline a reload still starts the game, walks
// the world and opens an activity. Progress made offline is still there online.
const { chromium } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const fail = [];
const expect = (name, ok, detail) => { if (!ok) { fail.push(name); console.log('  ✗', name, JSON.stringify(detail ?? '')); } };
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'allow' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  const man = await p.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]');
    const m = await (await fetch(link.href)).json();
    const icons = await Promise.all(m.icons.map(async (i) => { const r = await fetch(new URL(i.src, link.href)); return { src: i.src, ok: r.ok, type: r.headers.get('content-type') }; }));
    const touch = await fetch(document.querySelector('link[rel=apple-touch-icon]').href);
    return { name: m.name, display: m.display, start: m.start_url, icons, touch: touch.ok };
  });
  log('manifest', man);
  expect('manifest and icons load', man.name === 'Pitchlings' && man.display === 'standalone' && man.icons.every((i) => i.ok && i.type === 'image/png') && man.touch, man);
  // The offline worker registers once the game code has loaded (after the title screen appears).
  await p.waitForSelector('#btn-start:not([disabled])');
  const sw = await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then((reg) => ({ scope: reg.scope, active: !!reg.active })), new Promise((r) => setTimeout(() => r({ timeout: true }), 15000))]));
  log('worker', sw);
  expect('offline worker installs', sw.active === true, sw);
  if (sw.timeout) { console.log('FAILED worker never became ready'); await b.close(); process.exit(1); }
  // Let the worker finish caching, then reload so it controls the page.
  await p.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith('pitchlings-')), null, { timeout: 15000 });
  await p.waitForTimeout(1500);
  const cached = await p.evaluate(async () => { const k = (await caches.keys()).find((x) => x.startsWith('pitchlings-')); return (await (await caches.open(k)).keys()).length; });
  log('cached-files', cached);
  expect('every game file cached', cached >= 10, cached);
  // Play a little online so there is progress to keep.
  await p.reload();
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.click('.w-prompt .wp-skip');
  await p.waitForFunction(() => __pitchlings.state.world.greeted &&
    JSON.parse(localStorage.getItem('pitchlings.save.v1'))?.world?.greeted === true);
  const before = await p.evaluate(() => ({ greeted: __pitchlings.state.world.greeted, controlled: !!navigator.serviceWorker.controller }));
  log('online', before);
  expect('worker controls the page', before.controlled);
  // Offline from here.
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForSelector('#btn-start:not([disabled])', { timeout: 20000 });
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  const off = await p.evaluate(() => ({ online: navigator.onLine, world: !!__pitchlings.world, greeted: __pitchlings.state.world.greeted, guide: __pitchlings.world.tutorial }));
  log('offline-start', off);
  expect('the game and the 3D world start offline, with progress kept', off.online === false && off.world && off.greeted === true && off.guide === null, off);
  await p.evaluate(() => __pitchlings.world.walkTo('chorus'));
  await p.waitForFunction(() => __pitchlings.world.station === 'chorus' && !__pitchlings.world.moving,
    null, { polling: 200, timeout: 120000 });
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('#game-overlay:not(.hidden) .mode-card', { timeout: 10000 });
  await p.click('.mode-card .mc-practice');
  await p.waitForSelector('#game-body .game-instr', { timeout: 10000 });
  const game = (await p.textContent('#game-body .game-instr')).trim();
  log('offline-game', game);
  expect('an activity opens offline', game.length > 5);
  await p.click('#game-close');
  await p.screenshot({ path: require('path').join(__dirname, 'out', 'offline.png') }).catch(() => {});
  await ctx.setOffline(false);
  log('errors', errors);
  expect('no page errors', errors.length === 0, errors);
  console.log(fail.length ? `FAILED ${fail.join(' | ')}` : 'ALL PASSED');
  await b.close();
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 4).join('\n')); process.exit(1); });
