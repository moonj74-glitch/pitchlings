// Singing games for a player who never sets a range: an invented singer (no microphone) sings an octave
// below every starter note. Also: a tiny personal range, and a cancelled touch in the world.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
    const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL); await p.waitForSelector('#btn-start:not([disabled])', { timeout: 30000 }); await p.click('#btn-start');
    await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
    await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
    // The invented singer: follows window.__voice(ms since it began) -> MIDI number, or null for silence.
    await p.evaluate(() => {
      const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
      __pitchlings.ui.ctx.createMicTracker = () => {
        let timer = null; const t = { onPitch() {}, async start() { window.__sangFrom = performance.now(); timer = setInterval(() => {
          const m = window.__voice ? window.__voice(performance.now() - window.__sangFrom) : null; if (m == null) { t.onPitch(null); return; }
          const near = Math.round(m); t.onPitch({ midi: near, cents: (m - near) * 100, rawFreq: 440 * 2 ** ((m - 69) / 12), nameBoth: names[near % 12] + (Math.floor(near / 12) - 1), name: names[near % 12] });
        }, 40); return true; }, stop() { clearInterval(timer); timer = null; }, isActive: () => timer !== null, isHealthy: () => timer !== null };
        return t; };
    });
    const round = async (activity, mode, voice) => {
      await p.evaluate(() => { window.__probe = null; });
      await p.evaluate((a) => __pitchlings.launch(a), activity);
      await p.click(`.mode-card[data-mode="${mode}"] .mc-practice`);
      await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined, null, { timeout: 8000 });
      const probe = await p.evaluate(() => ({ ...window.__probe })); const words = await p.textContent('#game-body');
      await p.evaluate(({ probe, voice }) => { window.__voice = voice === 'slide' ? (ms) => probe.from - 12 + (probe.to - probe.from) * Math.min(1, Math.max(0, (ms - 300) / 1500)) : () => probe.answer - 12; }, { probe, voice });
      await p.click('#game-body .play-btn'); await p.locator('#game-body button', { hasText: '🎙️ Sing' }).first().click();
      await p.waitForSelector('#game-body .verdict', { timeout: 20000 });
      const out = { probe, words, ok: await p.$eval('#game-body .verdict', (v) => v.classList.contains('good') || /Smooth|Held|One breath|Yes/.test(v.textContent)), text: await p.textContent('#game-body .verdict') };
      await p.evaluate(() => { document.querySelector('#game-close, .game-close, #game-overlay .close')?.click(); }); return out;
    };
    for (const [activity, mode, voice] of [['vocal-technique', 'tech-sustain'], ['vocal-technique', 'tech-slide', 'slide'], ['vocal-technique', 'tech-breath'], ['interval-ladder', 'ladder-sing']]) {
      const r = await round(activity, mode, voice);
      assert.ok(r.ok, mode + ': ' + r.text); assert.match(r.text, /an octave lower, and that counts/); assert.match(r.words, /whichever octave/); assert.doesNotMatch(r.words, /DRAFT\)|Set your singing range/);
      assert.ok(r.probe.answer >= 60 && r.probe.answer <= 72, mode + ' target ' + r.probe.answer);
      console.log('PASS ' + mode + ': an unmeasured singer succeeds an octave down');
    }
    // A one-note personal range still has something to play.
    await p.evaluate(() => { Object.assign(__pitchlings.state.settings, { vocalRange: { low: 65, high: 65 }, micCalibrated: true }); __pitchlings.launch('vocal-technique'); });
    await p.click('.mode-card[data-mode="tech-slide"] .mc-practice'); await p.locator('#game-body button', { hasText: 'Use the starter notes' }).click();
    await p.waitForSelector('#game-body .play-btn'); console.log('PASS a tiny personal range offers the starter notes instead of a dead end');
    await p.evaluate(() => { __pitchlings.state.settings.micCalibrated = false; document.querySelector('#game-close, .game-close, #game-overlay .close')?.click(); });
    // A touch the phone cancels (an edge swipe) is not a tap.
    await p.reload(); await p.waitForSelector('#btn-start:not([disabled])', { timeout: 30000 }); await p.click('#btn-start'); await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
    await p.waitForSelector('.w-prompt .wp-skip', { timeout: 4000 }).then((h) => h.click()).catch(() => {}); await p.waitForTimeout(500);
    const walk = async (end) => { const before = await p.evaluate(() => ({ ...__pitchlings.world.point })); await p.evaluate((end) => { const c = document.querySelector('.w-canvas'); for (const type of ['pointerdown', end]) c.dispatchEvent(new PointerEvent(type, { pointerId: 9, isPrimary: true, pointerType: 'touch', bubbles: true, clientX: 195, clientY: 250 })); }, end); await p.waitForTimeout(1500); const a = await p.evaluate(() => ({ ...__pitchlings.world.point })); return Math.hypot(a.x - before.x, a.z - before.z); };
    assert.equal(await walk('pointercancel'), 0); assert.ok(await walk('pointerup') > 0.05); console.log('PASS a cancelled touch does not start a walk; a real tap does');
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
})().catch((e) => { console.error('FAILED', e); process.exitCode = 1; });
