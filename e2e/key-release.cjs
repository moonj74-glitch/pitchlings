const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const GL = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };

async function stoppedAt(page, station) {
  await page.waitForFunction(id => __pitchlings.world.station === id && !__pitchlings.world.moving,
    station, { timeout: 45000 });
}

async function rapidKeyRelease(page) {
  await page.evaluate(() => {
    for (const type of ['keyup', 'keydown']) {
      document.body.dispatchEvent(new KeyboardEvent(type, {
        key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true,
      }));
    }
  });
}

async function joystick(page, events) {
  await page.evaluate(types => {
    const canvas = document.querySelector('.w-canvas');
    for (const type of types) {
      canvas.dispatchEvent(new PointerEvent(type, {
        pointerId: 42, pointerType: 'touch', bubbles: true,
        clientX: 160, clientY: type === 'pointerdown' ? 300 : 220,
      }));
    }
  }, events);
}

(async () => {
  const browser = await chromium.launch(GL);
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(URL);
    await page.waitForSelector('#btn-start:not([disabled])', { timeout: 30000 });
    await page.click('#btn-start');
    await page.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
    await page.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then(skip => skip.click()).catch(() => {});
    await page.focus('body');

    await page.keyboard.down('ArrowDown');
    await stoppedAt(page, 'bandstand');
    // Releasing a second key must not bypass the stop while Down is still held.
    await page.keyboard.down('s');
    await page.keyboard.up('s');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => __pitchlings.world.station), 'bandstand');

    // A keyup and keydown can both occur between two rendering frames.
    await rapidKeyRelease(page);
    await page.waitForFunction(() => __pitchlings.world.point.z > 5.3, null, { timeout: 15000 });
    await stoppedAt(page, 'garden');
    await page.keyboard.up('ArrowDown');
    await page.focus('body');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#settlement-view:not(.hidden)', { timeout: 10000 });
    await page.click('.st-back');
    await page.waitForSelector('#settlement-view.hidden', { state: 'attached', timeout: 10000 });
    console.log('PASS keyboard: held second key preserves stop; same-frame release resumes; Garden opens and closes.');

    // Touch joystick reaches a station and must also accept a rapid release/repress.
    await joystick(page, ['pointerdown', 'pointermove']);
    await stoppedAt(page, 'bandstand');
    await joystick(page, ['pointerup', 'pointerdown', 'pointermove']);
    await page.waitForFunction(() => __pitchlings.world.point.z < 4.7, null, { timeout: 15000 });
    await joystick(page, ['pointerup']);
    console.log('PASS touch: same-frame joystick release resumes from the Bandstand.');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
