// Holding Space or Enter past the last tap of a round must not press the button that appears. Real key events.
const { chromium } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const fail = [];
const expect = (name, ok, detail) => { console.log(ok ? '  ✓' : '  ✗', name, ok ? '' : JSON.stringify(detail ?? '')); if (!ok) fail.push(name); };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  await p.goto(URL); await p.waitForSelector('#btn-start:not([disabled])'); await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  const cdp = await p.context().newCDPSession(p);
  const KEY = { Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' } };
  const send = (type, k, more) => cdp.send('Input.dispatchKeyEvent', { type, ...KEY[k], ...more });
  const press = async (k) => { await send('keyDown', k); await send('keyUp', k); };
  const showing = () => p.evaluate(() => ({ verdict: !!document.querySelector('#game-body .verdict'), focus: document.activeElement?.className, round: window.__probe?.round }));
  async function start(challenge) {
    await p.evaluate(() => { document.querySelector('#game-overlay:not(.hidden) #game-close')?.click(); window.__probe = null; __pitchlings.launch('tempo'); });
    await p.waitForSelector('#game-overlay:not(.hidden)');
    await p.locator(`.mode-card[data-mode="tempo-keep"] ${challenge ? '.mc-challenge' : '.mc-practice'}`).click();
  }
  /* Eight taps; the last key stays down and repeats, as a keyboard does. */
  async function playHolding(k) {
    await p.evaluate(() => { window.__probe = null; });
    await p.click('#game-body .play-btn'); await p.waitForFunction(() => window.__probe?.taps);
    // Any steady start counts in this game, so begin once the pad is surely listening.
    await p.waitForSelector('#game-body .game-pad:has-text("Your turn")', { timeout: 20000 });
    const taps = await p.evaluate(() => { const t = window.__probe.taps, from = performance.now() + 300; return t.map((x) => from + x - t[0]); });
    for (let i = 0; i < taps.length; i++) {
      const wait = taps[i] - await p.evaluate(() => performance.now()); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (i < taps.length - 1) await press(k);
    }
    await send('keyDown', k);
    for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 35)); await send('keyDown', k, { autoRepeat: true }); }
    const during = await showing(); await send('keyUp', k); await p.waitForTimeout(150);
    return { during, after: await showing() };
  }
  for (const k of ['Space', 'Enter']) {
    await start(false);
    const s = await playHolding(k);
    expect(`practice: the result stays while ${k} is held and after it is let go`, s.during.verdict && s.after.verdict && /verdict-next/.test(s.after.focus), s);
    await press(k); await p.waitForTimeout(150);
    expect(`practice: a new ${k} press goes on`, !(await showing()).verdict);
  }
  await start(false); await playHolding('Space'); await p.tap('#game-body .verdict-next'); await p.waitForTimeout(150);
  expect('a tap on the button works straight away', !(await showing()).verdict);
  await start(true);
  const c = await playHolding('Enter');
  expect('challenge: the result stays', c.after.verdict && c.after.round === 0, c);
  for (let r = 1; r < 4; r++) { await press('Enter'); await p.waitForTimeout(150); await playHolding('Space'); }
  // "See results", pressed with a key that is held: the results must stay too.
  await send('keyDown', 'Enter'); for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 35)); await send('keyDown', 'Enter', { autoRepeat: true }); } await send('keyUp', 'Enter'); await p.waitForTimeout(200);
  const end = await p.evaluate(() => document.querySelector('#game-body').textContent.slice(0, 200));
  expect('challenge: the results screen stays', !/Round|quiet\. Tap/.test(end) && !(await p.locator('#game-body .play-btn').count()), end);
  expect('no page errors', !errors.length, errors);
  await b.close();
  console.log(fail.length ? 'FAILED ' + fail.join(' | ') : 'ALL PASSED'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message.split('\n')[0]); process.exit(1); });
