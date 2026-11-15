// What is on screen before any scrolling when each game's first practice round opens:
// the instruction, the start control, how far the round overflows, and the smallest tap target.
// node fold.cjs [portrait|se|landscape]
const { chromium, devices } = require('playwright');
const which = process.argv[2] || 'portrait';
const OUT = require('path').join(__dirname, 'out', 'fold') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const opts = which === 'landscape' ? devices['iPhone 13 landscape'] : which === 'se' ? { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : devices['iPhone 13'];
const LIST = [
  ['starfall', 'starfall-intervals'], ['starfall', 'starfall-tritone'], ['tuning-garden', 'tuning'], ['chorus', 'chorus-echo'], ['chorus', 'chorus-weave'],
  ['tempo', 'tempo-keep'], ['tempo', 'tempo-allegro'], ['tempo', 'tempo-adagio'], ['meter', 'meter-accents'], ['meter', 'meter-subdivide'],
  ['offbeat', 'offbeat-ands'], ['offbeat', 'offbeat-puff'], ['pickup', 'pickup'], ['polyrhythm', 'polyrhythm'],
  ['homecoming', 'home-tonic'], ['homecoming', 'home-changes'], ['homecoming', 'home-modulation'], ['homecoming', 'home-picardy'],
  ['crystal-stairs', 'scales'], ['mode-lanterns', 'modes'], ['dynamics', 'dyn-swell'], ['dynamics', 'dyn-articulate'],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  const rows = [];
  for (const [a, m] of LIST) {
    await p.evaluate(([a, m]) => __pitchlings.launch(a, m, { start: 'practice' }), [a, m]);
    await p.waitForSelector('#game-overlay:not(.hidden) .game-instr');
    await p.waitForTimeout(350);
    const row = await p.evaluate((m) => {
      const body = document.querySelector('#game-body');
      const br = body.getBoundingClientRect();
      const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= br.top - 0.5 && r.bottom <= Math.min(br.bottom, innerHeight) + 0.5; };
      const instr = body.querySelector('.game-instr');
      const start = body.querySelector('.play-btn') ?? body.querySelector('.ch-btn.primary:not([disabled])') ?? body.querySelector('button:not([disabled])');
      const controls = [...body.querySelectorAll('button, [role="button"], input, summary')].filter((e) => e.getBoundingClientRect().width > 0 && !e.disabled);
      const sizes = controls.map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 18) }; });
      const small = sizes.filter((s) => Math.min(s.w, s.h) < 44);
      const visible = controls.filter(inView).length;
      return { mode: m, words: instr.textContent.trim().split(/\s+/).length, instrSeen: inView(instr), startSeen: start ? inView(start) : null, start: start ? start.textContent.trim().slice(0, 22) : null,
        overflow: body.scrollHeight - body.clientHeight, controls: controls.length, controlsSeen: visible, small: small.slice(0, 4) };
    }, m);
    rows.push(row);
    console.log(JSON.stringify(row));
    await p.screenshot({ path: `${OUT}${which}-${m}.png` });
    await p.click('#game-close');
    await p.waitForSelector('#game-overlay.hidden', { state: 'attached' });
  }
  const worst = Math.max(...rows.map((r) => r.words));
  console.log('SUMMARY', JSON.stringify({ which, modes: rows.length, maxWords: worst, instrSeen: rows.filter((r) => r.instrSeen).length, startSeen: rows.filter((r) => r.startSeen).length,
    allControlsSeen: rows.filter((r) => r.controls === r.controlsSeen).length, withSmallTargets: rows.filter((r) => r.small.length).map((r) => r.mode), errors }));
  require('fs').writeFileSync(`${OUT}${which}.json`, JSON.stringify(rows, null, 1));
  await b.close();
})();
