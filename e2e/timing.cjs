// Tap timing check in Settings: a player who taps 200 ms after every click gets
// about 200 ms saved; closing Settings part-way stops the clicks and saves nothing;
// a timing game still wins with the allowance in place.
const { chromium } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const fail = [];
const expect = (name, ok, detail) => { if (!ok) { fail.push(name); console.log('  ✗', name, JSON.stringify(detail ?? '')); } };
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});

  // 1. Tap 200 ms after each click lights up (the light is shown when the click is heard).
  await p.click('#btn-settings');
  await p.waitForSelector('#set-lat');
  log('before', await p.textContent('#set-lat-now'));
  await p.click('#set-lat');
  await p.waitForSelector('.lat-pad');
  await p.evaluate(() => {
    const pad = document.querySelector('.lat-pad');
    const tap = () => { pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })), 40); };
    new MutationObserver((list) => { for (const m of list) if (m.target.classList?.contains('on') && !m.target.dataset.done) { m.target.dataset.done = 1; setTimeout(tap, 200); } })
      .observe(document.querySelector('.lat-dots'), { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await p.waitForSelector('#set-lat-box .good, #set-lat-box .bad', { timeout: 30000 });
  const saved = await p.evaluate(() => __pitchlings.state.settings.inputLatencyMs);
  const msg = (await p.textContent('#set-lat-box')).trim();
  log('calibrated', { saved, msg, now: await p.textContent('#set-lat-now') });
  await p.screenshot({ path: require('path').join(__dirname, 'out', 'timing-done.png') }).catch(() => {});
  // The browser's timers are coarse under software rendering; allow a wide margin.
  expect('about 200 ms saved', saved >= 150 && saved <= 290, saved);

  // 2. Start again, close Settings part-way: clicks stop, the saved value stays.
  await p.click('#set-lat');
  await p.waitForSelector('.lat-pad');
  await p.waitForTimeout(2500);
  const playing = await p.evaluate(() => __pitchlings.engine.voices.size);
  await p.click('#settings-overlay .close-btn');
  await p.waitForTimeout(600);
  const after = await p.evaluate(() => ({ voices: __pitchlings.engine.voices.size, saved: __pitchlings.state.settings.inputLatencyMs }));
  await p.waitForTimeout(9000);
  const late = await p.evaluate(() => ({ voices: __pitchlings.engine.voices.size, saved: __pitchlings.state.settings.inputLatencyMs, toast: document.querySelector('#toast-area').textContent }));
  log('closed-midway', { playing, after, late });
  expect('closing stops the clicks and keeps the old value', after.voices === 0 && late.voices === 0 && late.saved === saved, { after, late });

  // 3. A timing game still wins when the player taps that late.
  await p.evaluate(() => __pitchlings.launch('tempo', 'tempo-keep', { start: 'challenge' }));
  await p.waitForSelector('#game-overlay:not(.hidden) .ch-rounds');
  const results = [];
  for (let i = 0; i < 6; i++) {
    await p.evaluate(() => { window.__probe = null; });
    await p.click('#game-body .play-btn');
    await p.waitForFunction(() => window.__probe && window.__probe.taps, null, { timeout: 15000 });
    await p.evaluate((lat) => {
      const pad = document.querySelector('#game-body .game-pad');
      for (const t of window.__probe.taps) setTimeout(() => { pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })), 40); }, Math.max(0, t + lat - performance.now()));
    }, saved);
    await p.waitForSelector('#game-body .verdict', { timeout: 25000 });
    results.push(await p.$eval('#game-body .verdict', (v) => v.className));
    const next = await p.textContent('#game-body .verdict-next');
    await p.click('#game-body .verdict-next');
    if (/results/i.test(next)) break;
  }
  await p.waitForSelector('#game-body .results');
  const res = await p.$eval('#game-body .results', (r) => r.className);
  log('tempo-with-late-taps', { results, res });
  expect('late tapper wins the tempo challenge with the allowance', /win/.test(res), { results, res });
  log('errors', errors);
  console.log(fail.length ? `FAILED ${fail.join(' | ')}` : 'ALL PASSED');
  await b.close();
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 4).join('\n')); process.exit(1); });
