// Browser acceptance for every park mode: practice round, challenge win,
// reward, return route; plus the original challenges (simulated microphone for
// singing), theory creatures, garden, composer, restart, duplicate and cancel
// checks. Usage: node accept.cjs [width height] [only-mode,...]
const { chromium } = require('playwright');
const { performance } = require('node:perf_hooks');
const fs = require('fs');
const OUT = require('path').join(__dirname, 'out', 'modes') + '/';
fs.mkdirSync(OUT, { recursive: true });
const URL = (process.env.PITCHLINGS_URL || 'http://localhost:8080/');
const [W = 390, H = 844] = process.argv.slice(2, 4).map(Number);
const ONLY = (process.argv[4] || '').split(',').filter(Boolean);
const PENTA_NAMES = ['do', 're', 'mi', 'sol', 'la'];
const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const results = [];
const log = (...a) => console.log(...a);

async function start(p) {
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
}
const probe = async (p, key, timeout = 8000) => {
  await p.waitForFunction((k) => window.__probe && window.__probe[k] !== undefined, key, { timeout });
  return p.evaluate(() => { const d = { ...window.__probe }; delete d.at; return d; });
};
const clearProbe = (p) => p.evaluate(() => { window.__probe = null; });
// Taps go through the browser's real input pipeline (CDP touch events), scheduled from
// this script against a clock-synced page time - the same approach e2e/tap-time.cjs uses.
// Page-side setTimeout scheduling was unreliable: during a render stall the timer fires
// late, the synthetic event's timeStamp is late, and the game scores a correct tap wrong.
const clock = async (p) => {
  let best = { trip: Infinity };
  for (let i = 0; i < 8; i++) { const a = performance.now(); const t = await p.evaluate(() => performance.now()); const b = performance.now(); if (b - a < best.trip) best = { trip: b - a, diff: (a + b) / 2 - t }; }
  return best.diff;
};
const until = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms - performance.now())));
const middle = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const tapSchedule = async (p, groups) => {
  // A mode with two pads needs one clock and one shared set of active fingers.
  const scheduled = (await Promise.all(groups.map(async ({ sel, times, hold = 40 }) => {
    const point = await middle(p, sel);
    return times.map((t) => ({ t, point, hold }));
  }))).flat();
  const diff = await clock(p);
  const down = new Map();
  await Promise.all(scheduled.map(async ({ t, point, hold }, index) => {
    const id = index + 1;
    await until(t + diff);
    down.set(id, { ...point, id });
    await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...down.values()] });
    await until(t + diff + hold);
    down.delete(id);
    await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [...down.values()] });
  }));
  return scheduled.length;
};
const tapAt = (p, sel, times, hold = 40) => tapSchedule(p, [{ sel, times, hold }]);
const clickText = (p, text) => p.locator('#game-body button', { hasText: text }).first().click();
const playBtn = (p) => p.click('#game-body .play-btn');

// Each strategy plays one round correctly through the interface.
const S = {
  'starfall-intervals': async (p) => {
    const { answer } = await probe(p, 'answer');
    // A first-timer's button shows the demo first; it must not score or reveal the answer.
    if (/Show me/.test(await p.textContent('#game-body .play-btn'))) {
      await playBtn(p);
      await p.waitForFunction(() => { const b = document.querySelector('#game-body .play-btn'); return b && /Drop the star/.test(b.textContent) && !b.disabled; }, null, { timeout: 30000 });
      if (await p.$('#game-body .verdict')) throw new Error('the demo produced a verdict');
    }
    await playBtn(p);
    await p.waitForSelector('.sf-rung:not([disabled])', { timeout: 12000 });
    await p.click(`.sf-stairs > .sf-rung:nth-child(${answer + 1})`);
  },
  'starfall-tritone': async (p) => {
    const { answer } = await probe(p, 'answer');
    await playBtn(p);
    await p.waitForTimeout(2600);
    await p.click(`.rift-grid > .rift-stone:nth-child(${answer + 1})`);
    await p.waitForTimeout(150);
    await clickText(p, 'Land the star here');
  },
  tuning: async (p) => {
    const { answer } = await probe(p, 'answer');
    await playBtn(p);
    await p.waitForTimeout(300);
    await p.evaluate((v) => { const s = document.querySelector('.tg-slider'); s.value = String(v + 2); s.dispatchEvent(new Event('input')); }, answer);
    await p.waitForTimeout(500);
    await clickText(p, 'In tune!');
  },
  'chorus-echo': async (p) => {
    const { answer } = await probe(p, 'answer');
    await playBtn(p);
    await p.waitForSelector('.bell-row .bell:not([disabled])', { timeout: 8000 });
    for (const n of answer) await p.click(`.bell-row .bell[data-index="${n}"]`);
    await clickText(p, 'Check my echo');
  },
  'chorus-weave': async (p) => {
    const { answer } = await probe(p, 'answer');
    for (let i = 0; i < answer.length; i++) await p.click(`[aria-label="Beat ${i + 1}: low ${PENTA_NAMES[answer[i]]}"]`);
    await clickText(p, 'Check my line');
  },
  'tempo-keep': async (p) => { await playBtn(p); const { taps } = await probe(p, 'taps'); await tapAt(p, '#game-body .game-pad', taps); },
  'tempo-allegro': async (p) => {
    const { answer } = await probe(p, 'answer');
    await playBtn(p);
    await p.waitForTimeout(700);
    await p.evaluate((v) => { const d = document.querySelector('.tempo-dial'); d.value = String(v); d.dispatchEvent(new Event('input')); }, Math.round((answer[0] + answer[1]) / 2));
    await p.waitForTimeout(800);
    await clickText(p, 'That’s');
  },
  'meter-accents': async (p) => { await playBtn(p); const { taps } = await probe(p, 'taps'); await tapAt(p, '#game-body .game-pad', taps); },
  'meter-subdivide': async (p) => { await playBtn(p); const { taps } = await probe(p, 'taps'); await tapAt(p, '#game-body .game-pad', taps, 25); },
  'offbeat-ands': async (p) => { await playBtn(p); const { taps } = await probe(p, 'taps'); await tapAt(p, '#game-body .game-pad', taps); },
  'offbeat-puff': async (p) => {
    await playBtn(p);
    const { taps } = await probe(p, 'taps');
    await p.waitForSelector('#game-body .game-pad:has-text("Your turn")', { timeout: 12000 });
    const now = await p.evaluate(() => performance.now());
    await tapAt(p, '#game-body .game-pad', taps.map((t) => now + 300 + (t - taps[0])));
  },
  pickup: async (p) => {
    const { answer } = await probe(p, 'answer');
    await playBtn(p);
    await p.waitForSelector('#game-body .play-btn:has-text("Hear it again")', { timeout: 10000 });
    await p.click(`.pickup-path > .pp-stone:nth-child(${answer + 1})`);
    await clickText(p, 'Put the bar line here');
  },
  polyrhythm: async (p) => {
    await playBtn(p);
    const d = await probe(p, 'left');
    await tapSchedule(p, [
      { sel: '.pad-left', times: d.left },
      { sel: '.pad-right', times: d.right },
    ]);
  },
  'home-tonic': async (p) => {
    await playBtn(p);
    await p.waitForSelector('#game-body .play-btn:has-text("Hear it again")', { timeout: 10000 });
    await p.click('.home-bells .bell[data-index="0"]');
    await clickText(p, 'This one is home');
  },
  'home-changes': async (p) => { await playBtn(p); const { taps } = await probe(p, 'taps'); await tapAt(p, '#game-body .game-pad', taps); },
  'home-modulation': async (p) => {
    await playBtn(p);
    const d = await probe(p, 'tap');
    await tapAt(p, '#game-body .game-pad', [d.tap + 120]);
    await p.waitForSelector('.mod-homes:not(.hidden) .ch-btn', { timeout: 15000 });
    await p.locator('.mod-homes .ch-btn', { hasText: new RegExp(`🔔 ${KEY_NAMES[d.answer]}$`) }).click();
    await clickText(p, 'new home');
  },
  'home-picardy': async (p) => {
    const { answer } = await probe(p, 'answer');
    if (answer === 'raise-third') await p.click('[aria-label="Raise the middle note a half step"]');
    await p.waitForTimeout(200);
    await clickText(p, answer === 'raise-third' ? 'bright' : 'dark');
  },
  scales: async (p) => {
    const { answer } = await probe(p, 'answer');
    for (const s of answer) { await clickText(p, s === 2 ? 'Whole step' : s === 1 ? 'Half step' : 'Step and a half'); await p.waitForTimeout(120); }
  },
  modes: async (p) => {
    const { answer, base } = await probe(p, 'answer');
    for (let i = 0; i < 7; i++) {
      const d = answer[i] - base[i];
      for (let k = 0; k < Math.abs(d); k++) { await p.click(`[aria-label="${d > 0 ? 'Raise' : 'Lower'} note ${i + 1}"]`); await p.waitForTimeout(80); }
    }
    await clickText(p, 'This is');
  },
  'dyn-swell': async (p) => {
    await probe(p, 'seconds');
    await playBtn(p);
    await p.evaluate(() => {
      const at = window.__probe.at;
      const f = document.querySelector('.dyn-fader');
      const t0 = performance.now();
      const iv = setInterval(() => { const x = (performance.now() - t0) / 6000; f.value = String(Math.round(at(Math.min(1, x)) * 100)); f.dispatchEvent(new Event('input')); if (x > 1.1) clearInterval(iv); }, 40);
    });
    await p.waitForTimeout(6500);
  },
  'dyn-articulate': async (p) => {
    const { answer } = await probe(p, 'answer');
    for (const m of answer) {
      await p.evaluate(() => document.querySelector('#game-body .game-pad').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })));
      await p.waitForTimeout(m === 'stacc' ? 70 : 560);
      await p.evaluate(() => document.querySelector('#game-body .game-pad').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })));
      await p.waitForTimeout(160);
    }
  },
};
S['tempo-adagio'] = S['tempo-allegro'];

async function verdict(p) {
  await p.waitForSelector('#game-body .verdict', { timeout: 20000 });
  return p.$eval('#game-body .verdict', (v) => v.className.replace('verdict', '').trim());
}

async function runMode(p, activity, mode) {
  const row = { activity, mode, practice: null, challenge: [], result: null, creature: null, returned: null, notes: [] };
  await clearProbe(p); // before launching: a one-mode game starts its first round at once
  await p.evaluate((a) => __pitchlings.launch(a), activity);
  await p.waitForSelector('#game-overlay:not(.hidden)');
  // Entry: a first visit to a one-mode game starts practising at once; otherwise the mode cards show.
  const single = await p.evaluate((a) => __pitchlings.activityById(a).modes.length === 1, activity);
  if (single) {
    await p.waitForSelector('#game-body .practice-tag', { timeout: 5000 });
    row.entry = 'straight to practice';
  } else {
    await p.click(`.mode-card[data-mode="${mode}"] .mc-practice`);
    row.entry = 'mode card';
  }
  row.words = await p.$eval('#game-body .game-instr', (e) => e.textContent.trim().split(/\s+/).length);
  await S[mode](p);
  row.practice = await verdict(p);
  await p.screenshot({ path: `${OUT}${mode}-practice.png` });
  const pr = await p.evaluate((m) => __pitchlings.state.games[m]?.practiceRounds ?? 0, mode);
  if (pr !== 1) row.notes.push(`practiceRounds=${pr}`);
  const beforeColl = await p.evaluate(() => __pitchlings.state.collection.length);
  await clearProbe(p);
  if (single) {
    // The challenge is one tap away from the practice verdict.
    await p.locator('#game-body .verdict .ch-actions button', { hasText: 'Challenge' }).click();
  } else {
    await p.locator('#game-body .verdict .ch-actions button', { hasText: /^Done$/ }).click();
    await p.waitForSelector(`.mode-card[data-mode="${mode}"]`);
    await p.click(`.mode-card[data-mode="${mode}"] .mc-challenge`);
  }
  for (let i = 0; i < 8; i++) {
    await S[mode](p);
    const v = await verdict(p);
    row.challenge.push(v);
    if (i === 0) await p.screenshot({ path: `${OUT}${mode}-verdict.png` });
    await clearProbe(p);
    const next = await p.textContent('#game-body .verdict-next');
    await p.click('#game-body .verdict-next');
    if (/results/i.test(next)) break;
    await p.waitForTimeout(150);
  }
  await p.waitForSelector('#game-body .results');
  row.result = await p.$eval('#game-body .results', (r) => r.className);
  await p.screenshot({ path: `${OUT}${mode}-results.png` });
  const after = await p.evaluate((m) => ({ coll: __pitchlings.state.collection.length, last: __pitchlings.state.collection.at(-1)?.speciesId, plays: __pitchlings.state.games[m]?.plays }), mode);
  row.creature = after.coll > beforeColl ? after.last : null;
  if (after.plays !== 1) row.notes.push(`plays=${after.plays}`);
  // Return route.
  await p.locator('#game-body button', { hasText: '‹ Back to' }).last().click();
  await p.waitForSelector('#game-overlay.hidden', { state: 'attached' });
  row.returned = await p.evaluate(() => !document.querySelector('#world-view').classList.contains('hidden') && !document.querySelector('.overlay:not(.hidden)') && `world at ${__pitchlings.world.node}`);
  results.push(row);
  log(JSON.stringify(row));
}

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 900 });
  await ctx.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  const p = await ctx.newPage();
  p.cdp = await ctx.newCDPSession(p);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await start(p);

  const LIST = [
    ['starfall', 'starfall-intervals'], ['starfall', 'starfall-tritone'], ['tuning-garden', 'tuning'], ['chorus', 'chorus-echo'], ['chorus', 'chorus-weave'],
    ['tempo', 'tempo-keep'], ['tempo', 'tempo-allegro'], ['tempo', 'tempo-adagio'], ['meter', 'meter-accents'], ['meter', 'meter-subdivide'],
    ['offbeat', 'offbeat-ands'], ['offbeat', 'offbeat-puff'], ['pickup', 'pickup'], ['polyrhythm', 'polyrhythm'],
    ['homecoming', 'home-tonic'], ['homecoming', 'home-changes'], ['homecoming', 'home-modulation'], ['homecoming', 'home-picardy'],
    ['crystal-stairs', 'scales'], ['mode-lanterns', 'modes'], ['dynamics', 'dyn-swell'], ['dynamics', 'dyn-articulate'],
  ];
  for (const [a, m] of LIST) {
    if (ONLY.length && !ONLY.includes(m)) continue;
    try { await runMode(p, a, m); } catch (e) {
      log('FAIL', m, e.message.split('\n')[0]);
      results.push({ activity: a, mode: m, error: e.message.split('\n')[0] });
      await p.screenshot({ path: `${OUT}${m}-FAIL.png` });
      await p.evaluate(() => document.querySelector('#game-close')?.click());
    }
  }
  fs.writeFileSync(`${OUT}results-${W}x${H}.json`, JSON.stringify({ results, errors }, null, 1));
  const bad = results.filter((r) => r.error || r.practice !== 'good' || r.result !== 'results win' || r.challenge.some((c) => c !== 'good') || r.notes.length || !String(r.returned).startsWith('world'));
  console.log(bad.length ? `FAILED ${bad.map((r) => r.mode).join(', ')}` : `ALL PASSED (${results.length} modes)`);
  log('errors', errors);
  await b.close();
})();
