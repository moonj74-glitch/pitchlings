// Starfall: staircase fits the screen, the first-timer demo runs, a round can be answered.
// node starfall.cjs [portrait|se|landscape]
const { chromium, devices } = require('playwright');
const which = process.argv[2] || 'portrait';
const OUT = require('path').join(__dirname, 'out', 'starfall') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const opts = which === 'landscape' ? devices['iPhone 13 landscape'] : which === 'se' ? { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : devices['iPhone 13'];
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.addInitScript(() => { window.__probe = []; window.__pitchlingsProbe = (d) => window.__probe.push(d); });
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  await p.click('.w-prompt .wp-skip');
  await p.evaluate(() => __pitchlings.launch('starfall'));
  await p.waitForSelector('#game-overlay:not(.hidden) .mode-card');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}starfall-${which}-0-modes.png` });
  await p.click('.mode-card[data-mode="starfall-intervals"] .mc-practice');
  await p.waitForSelector('#game-overlay:not(.hidden) .sf-stairs');
  await p.waitForTimeout(400);
  const fold = () => p.evaluate(() => {
    const body = document.querySelector('#game-body').getBoundingClientRect();
    const panel = document.querySelector('#game-overlay .game-panel, #game-overlay > div').getBoundingClientRect();
    const rungs = [...document.querySelectorAll('.sf-rung')].map((r) => r.getBoundingClientRect());
    const play = document.querySelector('.play-btn').getBoundingClientRect();
    const vis = (r) => r.top >= 0 && r.bottom <= innerHeight && r.bottom <= panel.bottom + 0.5;
    return { vh: innerHeight, panelBottom: Math.round(panel.bottom), bodyBottom: Math.round(body.bottom), allRungsVisible: rungs.every(vis), playVisible: vis(play),
      rungW: Math.round(rungs[0].width), rungH: [Math.round(rungs[0].height), Math.round(rungs[7].height)], stairsBottom: Math.round(Math.max(...rungs.map((r) => r.bottom))),
      scroll: document.querySelector('#game-body').scrollHeight - document.querySelector('#game-body').clientHeight,
      words: document.querySelector('.game-instr').textContent.trim().split(/\s+/).length, btn: document.querySelector('.play-btn').textContent };
  });
  log('first', await fold());
  await p.screenshot({ path: `${OUT}starfall-${which}-1-first.png` });
  await p.click('.play-btn'); // Show me
  await p.waitForTimeout(1700);
  await p.screenshot({ path: `${OUT}starfall-${which}-2-demo.png` });
  await p.waitForTimeout(1900);
  await p.screenshot({ path: `${OUT}starfall-${which}-3-demo-tap.png` });
  await p.waitForFunction(() => document.querySelector('.play-btn')?.textContent.includes('Drop the star') && !document.querySelector('.play-btn').disabled, null, { timeout: 15000 });
  log('after-demo', { caption: await p.textContent('.sf-caption'), probeCount: await p.evaluate(() => window.__probe.length), practiceRounds: await p.evaluate(() => __pitchlings.state.park?.modes?.['starfall-intervals']?.practiceRounds ?? JSON.stringify(Object.keys(__pitchlings.state.park ?? {}))) });
  await p.click('.play-btn'); // Drop the star
  await p.waitForFunction(() => [...document.querySelectorAll('.sf-rung')].some((r) => !r.disabled), null, { timeout: 30000 });
  const answer = await p.evaluate(() => window.__probe.at(-1).answer);
  await p.screenshot({ path: `${OUT}starfall-${which}-4-ready.png` });
  await p.click(`.sf-rung:nth-child(${answer + 1})`);
  await p.waitForSelector('.verdict');
  await p.waitForTimeout(700);
  log('verdict', { text: (await p.textContent('.verdict')).replace(/\s+/g, ' ').trim().slice(0, 120), answer });
  await p.screenshot({ path: `${OUT}starfall-${which}-5-verdict.png` });
  // Another round: no demo this time.
  await p.click('.verdict-next');
  await p.waitForSelector('.sf-stairs');
  log('second', await fold());
  log('errors', errors);
  await b.close();
})();
