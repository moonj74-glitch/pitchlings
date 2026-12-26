// Browser check of the repaired Note Names answer flow at 320x568 and
// emulated iPhone portrait/landscape: selection text, Check answer in view,
// incomplete check, verdict in view.
const { chromium, devices } = require('playwright');
const OUT = require('path').join(__dirname, 'out', 'answer') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const inView = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.height > 0; });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const sizes = [
    ['320x568', { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true }],
    ['iphone-portrait', devices['iPhone 13']],
    ['iphone-landscape', devices['iPhone 13 landscape']],
  ];
  for (const [tag, opts] of sizes) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
    await p.waitForSelector('#btn-start:not([disabled])');
    await p.click('#btn-start');
    await p.waitForTimeout(800);
    await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
    await p.evaluate(() => { Math.random = () => 0; __pitchlings.launch('note-names'); });
    await p.waitForSelector('#challenge-overlay:not(.hidden)');
    await p.waitForSelector('.note-btn:not([disabled])', { timeout: 5000 }).catch(async () => { await p.click('#ch-body .play-btn'); await p.waitForSelector('.note-btn:not([disabled])'); });
    const r = { tag };
    await p.click('.check-btn');
    r.incomplete = await p.textContent('.answer-status');
    await p.locator('.note-btn', { hasText: /^C$/ }).click();
    r.afterNote = await p.textContent('.answer-status');
    r.checkInViewAfterNote = await inView(p, '.check-btn');
    r.statusInView = await inView(p, '.answer-status');
    await p.screenshot({ path: `${OUT}${tag}-1-selected.png` });
    await p.locator('.octave-btn', { hasText: 'Octave 4' }).click();
    r.afterOctave = await p.textContent('.answer-status');
    r.verdictBeforeCheck = await p.isVisible('#ch-body .verdict');
    await p.screenshot({ path: `${OUT}${tag}-2-answer.png` });
    await p.click('.check-btn');
    await p.waitForSelector('#ch-body .verdict');
    await p.waitForTimeout(500);
    r.verdictWord = await p.textContent('.verdict-word');
    r.verdictInView = await inView(p, '.verdict-word');
    r.nextInView = await inView(p, '.verdict-next');
    await p.screenshot({ path: `${OUT}${tag}-3-verdict.png` });
    // A wrong answer next round (guided): persistent incorrect text.
    await p.click('.verdict-next');
    await p.waitForSelector('.note-btn:not([disabled])', { timeout: 5000 });
    await p.locator('.note-btn', { hasText: /^D$/ }).click();
    await p.locator('.octave-btn', { hasText: 'Octave 4' }).click();
    await p.click('.check-btn');
    await p.waitForTimeout(300);
    r.wrongStatus = await p.textContent('.answer-status');
    r.wrongFeedback = await p.textContent('#ch-body .ch-feedback');
    await p.screenshot({ path: `${OUT}${tag}-4-wrong.png` });
    r.errors = errors;
    console.log(JSON.stringify(r));
    const wrong = ['checkInViewAfterNote', 'statusInView', 'verdictInView', 'nextInView'].filter((k) => r[k] !== true).concat(r.verdictBeforeCheck ? ['verdictBeforeCheck'] : []);
    if (wrong.length) { console.log(`FAILED ${tag}: ${wrong.join(', ')}`); process.exitCode = 1; }
    await ctx.close();
  }
  await b.close();
})();
