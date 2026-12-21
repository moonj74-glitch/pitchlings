// A tap counts from when the finger landed. Real browser input (touch, mouse, keyboard), while the page is frozen on purpose
// at chosen taps, the way a slow phone freezes. Someone who keeps time passes; someone who does not still misses; nothing is
// counted twice; the timing check and a saved allowance keep working. No microphone. Usage: node tap-time.cjs [only,...]
const { chromium } = require('playwright');
const { performance } = require('node:perf_hooks');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const ONLY = (process.argv[2] || '').split(',').filter(Boolean);
const fail = [];
const expect = (name, ok, detail) => { console.log(ok ? '  ✓' : '  ✗', name, ok && !detail ? '' : JSON.stringify(detail ?? '')); if (!ok) fail.push(name); };
const FREEZE = 230;

async function open(b, saved) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__pitchlingsProbe = (d) => { window.__probe = d; };
    window.__seen = [];
    for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, (e) => { if (type !== 'keydown' || !e.repeat) window.__seen.push(Math.round(performance.now() - e.timeStamp)); }, true);
  });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  if (saved != null) await p.evaluate((ms) => { __pitchlings.state.settings.inputLatencyMs = ms; }, saved);
  p.cdp = await ctx.newCDPSession(p);
  return p;
}
// Page time and this script's time run at the same speed; find the difference with the quickest of a few round trips.
async function clock(p) {
  let best = { trip: Infinity };
  for (let i = 0; i < 8; i++) { const a = performance.now(); const t = await p.evaluate(() => performance.now()); const b = performance.now(); if (b - a < best.trip) best = { trip: b - a, diff: (a + b) / 2 - t }; }
  return best.diff;
}
const until = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms - performance.now())));
const freeze = (p, times, ms = FREEZE) => p.evaluate(({ times, ms }) => {
  for (const t of times) setTimeout(() => { const end = performance.now() + ms; while (performance.now() < end); }, Math.max(0, t - 20 - performance.now()));
}, { times, ms });
const middle = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const KEYS = { f: ['KeyF', 70], j: ['KeyJ', 74], ' ': ['Space', 32] };
// taps: [{ at: page time, how: 'touch' | 'mouse' | key, point, hold }]
async function play(p, taps) {
  const diff = await clock(p);
  const down = new Map();
  let id = 0;
  await p.evaluate(() => { window.__seen = []; });
  await Promise.all(taps.map(async (t) => {
    const me = ++id;
    await until(t.at + diff);
    if (t.how === 'touch') { down.set(me, { ...t.point, id: me }); p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...down.values()] }); }
    else if (t.how === 'mouse') p.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...t.point });
    else { const [code, vk] = KEYS[t.how]; p.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: t.how, code, windowsVirtualKeyCode: vk }); for (let i = 0; i < (t.repeats || 0); i++) { await until(performance.now() + 25); p.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', autoRepeat: true, key: t.how, code, windowsVirtualKeyCode: vk }); } }
    await until(t.at + diff + (t.hold || 40));
    if (t.how === 'touch') { down.delete(me); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [...down.values()] }); }
    else if (t.how === 'mouse') await p.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...t.point });
    else { const [code, vk] = KEYS[t.how]; await p.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: t.how, code, windowsVirtualKeyCode: vk }); }
  }));
  return Math.max(...await p.evaluate(() => window.__seen));
}
const practice = async (p, activity, mode) => {
  await p.evaluate(({ activity }) => { document.querySelector('#game-overlay:not(.hidden) #game-close')?.click(); window.__probe = null; __pitchlings.launch(activity); }, { activity });
  await p.waitForSelector('#game-overlay:not(.hidden)');
  const card = p.locator(`.mode-card[data-mode="${mode}"] .mc-practice`);
  if (await card.count()) await card.click();
  await p.waitForSelector('#game-body .practice-tag');
};
const probe = async (p, key) => { await p.waitForFunction((k) => window.__probe && window.__probe[k], key, { timeout: 15000 }); return p.evaluate(() => JSON.parse(JSON.stringify(window.__probe))); };
const verdict = async (p) => { const v = await p.waitForSelector('#game-body .verdict', { timeout: 25000 }); return { good: /good/.test(await v.getAttribute('class')), text: (await v.textContent()).replace(/\s+/g, ' ').trim().slice(0, 170) }; };
const rounds = (p, mode) => p.evaluate((m) => __pitchlings.state.games[m]?.practiceRounds ?? 0, mode);

const RUN = {
  async keep(p) {
    // The last Space tap is a short one: holding a key past the end of a round presses the button that appears (an older, separate matter).
    for (const [name, how, shift, good] of [['touch, on the beat', 'touch', () => 0, true], ['mouse, on the beat', 'mouse', () => 0, true], ['Space key, on the beat', ' ', () => 0, true],
      ['touch, 130 ms early and late by turns', 'touch', (i) => (i % 2 ? 130 : 0), false], ['touch, slowing down', 'touch', (i) => i * 75, false]]) {
      await practice(p, 'tempo', 'tempo-keep');
      const before = await rounds(p, 'tempo-keep');
      await p.click('#game-body .play-btn');
      const { taps } = await probe(p, 'taps');
      const point = await middle(p, '#game-body .game-pad');
      await freeze(p, [taps[2], taps[5]].map((t, k) => t + shift(k ? 5 : 2)));
      const late = await play(p, taps.map((t, i) => ({ at: t + shift(i), how, point, repeats: how === ' ' && i < 7 ? 2 : 0, hold: how === ' ' && i < 7 ? 90 : 40 })));
      const v = await verdict(p);
      expect(`keep the beat: ${name} ${good ? 'passes' : 'still misses'}`, v.good === good && late > 150 && await rounds(p, 'tempo-keep') === before + 1, { late, ...v });
    }
  },
  async drums(p) {
    for (const [name, keys, shift, good] of [['F and J keys', true, 0, true], ['F and J keys held down', true, 0, true, 3], ['two fingers', false, 0, true], ['F and J keys, a quarter second late', true, 250, false], ['two fingers, a fifth of a second early', false, -200, false]]) {
      await practice(p, 'polyrhythm', 'polyrhythm');
      await p.click('#game-body .play-btn');
      const { left, right } = await probe(p, 'left');
      const L = await middle(p, '#game-body .pad-left'), R = await middle(p, '#game-body .pad-right');
      await freeze(p, [left[1], left[2], right[4]].map((t) => t + shift));
      const late = await play(p, [...left.map((t) => ({ at: t + shift, how: keys ? 'f' : 'touch', point: L, repeats: /held/.test(name) ? 3 : 0, hold: /held/.test(name) ? 120 : 40 })), ...right.map((t) => ({ at: t + shift, how: keys ? 'j' : 'touch', point: R, repeats: /held/.test(name) ? 3 : 0, hold: /held/.test(name) ? 120 : 40 }))]);
      const v = await verdict(p);
      expect(`two-hand drums: ${name} ${good ? 'passes with every hit' : 'still misses'}`, v.good === good && late > 150 && (!good || /4\/4 .*6\/6 \(100%\)/.test(v.text)), { late, ...v });
    }
  },
  async ones(p) {
    for (const [name, shift, good] of [['on every ONE', () => 0, true], ['between the beats', (gap, i) => (i % 2 ? gap / 3 : -gap / 3), false]]) {
      await practice(p, 'meter', 'meter-accents');
      await p.click('#game-body .play-btn');
      const { taps } = await probe(p, 'taps');
      const point = await middle(p, '#game-body .game-pad');
      const at = taps.map((t, i) => t + shift(taps[1] - taps[0], i));
      await freeze(p, [at[1]]);
      const late = await play(p, at.map((t) => ({ at: t, how: 'touch', point })));
      const v = await verdict(p);
      expect(`march: ${name} ${good ? 'passes' : 'still misses'}`, v.good === good && late > 150, { late, ...v });
    }
  },
  async hold(p) {
    await practice(p, 'dynamics', 'dyn-articulate');
    const { answer } = await probe(p, 'answer');
    const point = await middle(p, '#game-body .game-pad');
    let t = await p.evaluate(() => performance.now()) + 900;
    const taps = answer.map((m) => { const hold = m === 'stacc' ? 80 : 520; const x = { at: t, how: 'touch', point, hold }; t += hold + 420; return x; });
    // The answer key is random; an all-staccato key has no long hold, so freeze the first taps instead.
    const longs = taps.filter((x) => x.hold > 100);
    await freeze(p, (longs.length ? longs : taps).slice(0, 2).map((x) => x.at));
    const late = await play(p, taps);
    const v = await verdict(p);
    expect('tap or hold: each note is as long as it was held', v.good && late > 150, { answer, late, ...v });
  },
  async more(p) { // every other mode that uses the tap pad
    for (const [activity, mode] of [['meter', 'meter-subdivide'], ['offbeat', 'offbeat-ands'], ['offbeat', 'offbeat-puff'], ['homecoming', 'home-changes'], ['homecoming', 'home-modulation']]) {
      await practice(p, activity, mode);
      await p.click('#game-body .play-btn');
      const d = await p.waitForFunction(() => window.__probe && (window.__probe.taps || window.__probe.tap != null)).then(() => p.evaluate(() => JSON.parse(JSON.stringify(window.__probe))));
      let at = d.taps ?? [d.tap + 120];
      if (mode === 'offbeat-puff') { await p.waitForSelector('#game-body .game-pad:has-text("Your turn")', { timeout: 20000 }); const now = await p.evaluate(() => performance.now()); at = at.map((t) => now + 700 + t - d.taps[0]); }
      const point = await middle(p, '#game-body .game-pad');
      await freeze(p, [at[at.length >> 1]]);
      const late = await play(p, at.map((t) => ({ at: t, how: 'touch', point, hold: 25 })));
      if (mode === 'home-modulation') {
        await p.waitForSelector('.mod-homes:not(.hidden) .ch-btn', { timeout: 15000 });
        await p.locator('.mod-homes .ch-btn', { hasText: new RegExp(`🔔 ${KEY_NAMES[d.answer]}$`) }).click();
        await p.locator('#game-body button', { hasText: 'new home' }).last().click();
      }
      const v = await verdict(p);
      expect(`${mode}: a player in time passes`, v.good && late > 150, { late, ...v });
    }
  },
  async plain(p) { // no pauses added: many ordinary rounds in the two modes whose page-made taps run late in `modes`
    let won = 0; const lates = []; const lost = [];
    for (let i = 0; i < 16; i++) {
      const mode = i % 2 ? 'offbeat-puff' : 'tempo-keep';
      await practice(p, i % 2 ? 'offbeat' : 'tempo', mode);
      await p.click('#game-body .play-btn');
      let { taps } = await probe(p, 'taps');
      if (i % 2) { await p.waitForSelector('#game-body .game-pad:has-text("Your turn")', { timeout: 20000 }); const now = await p.evaluate(() => performance.now()); taps = taps.map((t) => now + 700 + t - taps[0]); }
      const point = await middle(p, '#game-body .game-pad');
      lates.push(await play(p, taps.map((t) => ({ at: t, how: 'touch', point }))));
      const v = await verdict(p);
      if (v.good) won++; else lost.push(`${mode}: ${v.text}`);
    }
    expect('16 ordinary rounds in time, 16 passed', won === 16, { won, lates, lost });
  },
  async echo(p) {
    await p.evaluate(() => { document.querySelector('#game-overlay:not(.hidden) #game-close')?.click(); const e = __pitchlings.engine; const real = e.playTick.bind(e); e.playTick = (o) => { const t = real(o); (window.__ticks ||= []).push({ at: e.perfTimeFor(t), gain: o?.gain }); return t; }; __pitchlings.launch('tap-back'); });
    await p.waitForSelector('#challenge-overlay:not(.hidden)');
    for (const [name, wobble, good] of [['the same rhythm', 0, true], ['an uneven copy', 210, false]]) {
      await p.evaluate(() => { window.__ticks = []; });
      const before = await p.evaluate(() => __pitchlings.state.stats.rhythm.rounds);
      await p.click('#ch-body .play-btn');
      await p.waitForSelector('#ch-body .tap-pad:has-text("Your turn")', { timeout: 20000 });
      const heard = await p.evaluate(() => window.__ticks.filter((x) => x.gain === 0.5).map((x) => x.at));
      const point = await middle(p, '#ch-body .tap-pad');
      const start = await p.evaluate(() => performance.now()) + 700;
      const at = heard.map((h, i) => start + h - heard[0] + (i % 2 ? wobble : 0));
      await freeze(p, [at[1], at[3]]);
      const late = await play(p, at.map((x) => ({ at: x, how: 'touch', point })));
      await p.waitForFunction((n) => __pitchlings.state.stats.rhythm.rounds === n, before + 1, { timeout: 15000 }).catch(() => {});
      const text = await p.textContent('#ch-body .ch-feedback'); const score = Number(text.match(/score (\d+)%/)?.[1]);
      expect(`original tap-back: ${name} ${good ? 'scores 95% or more' : 'scores under 75%'}`, late > 150 && (good ? score >= 95 : score < 75), { late, text });
      await p.waitForTimeout(1800);
    }
    await p.evaluate(() => document.querySelector('#ch-close')?.click());
  },
  async check(p) {
    await p.evaluate(() => { document.querySelector('#game-overlay:not(.hidden) #game-close')?.click(); const e = __pitchlings.engine; if (!window.__clicks) { const real = e.playTick.bind(e); window.__clicks = []; e.playTick = (o) => { const t = real(o); const lat = 1000 * (Number(e.ctx.outputLatency) || Number(e.ctx.baseLatency) || 0); window.__clicks.push(e.perfTimeFor(t) + lat); return t; }; } window.__clicks.length = 0; });
    await p.click('#btn-settings');
    await p.click('#set-lat');
    await p.waitForSelector('.lat-pad');
    const clicks = (await p.evaluate(() => window.__clicks)).slice(4);
    const point = await middle(p, '.lat-pad');
    await freeze(p, [1, 3, 4, 6].map((i) => clicks[i] + 200));
    const late = await play(p, clicks.map((t) => ({ at: t + 200, how: 'touch', point })));
    await p.waitForSelector('#set-lat-box .good, #set-lat-box .bad', { timeout: 20000 });
    const saved = await p.evaluate(() => __pitchlings.state.settings.inputLatencyMs);
    expect('timing check: a player who taps 200 ms late gets 200 ms, not the pauses added', Math.abs(saved - 200) <= 15 && late > 150, { saved, late, text: await p.textContent('#set-lat-box') });
    await p.evaluate(() => document.querySelector('#settings-overlay .close-btn').click());
  },
  async allowance(p) { // opened with 200 ms saved earlier
    await practice(p, 'polyrhythm', 'polyrhythm');
    await p.click('#game-body .play-btn');
    const { left, right } = await probe(p, 'left');
    await freeze(p, [left[1] + 200, right[4] + 200]);
    const late = await play(p, [...left.map((t) => ({ at: t + 200, how: 'f' })), ...right.map((t) => ({ at: t + 200, how: 'j' }))]);
    const v = await verdict(p);
    await p.evaluate(() => document.querySelector('#game-close').click());
    await p.click('#btn-settings');
    const note = await p.textContent('#settings-overlay');
    const saved = await p.evaluate(() => __pitchlings.state.settings.inputLatencyMs);
    expect('an allowance saved earlier is kept, still works, and checking again is optional', v.good && saved === 200 && late > 150 && /saved allowance still works/.test(note) && /never have to/.test(note), { saved, late, ...v });
  },
};
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [name, run] of Object.entries(RUN)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    console.log(name);
    const p = await open(b, name === 'allowance' ? 200 : null);
    try { await run(p); } catch (e) { expect(`${name} finished`, false, e.message.split('\n')[0]); }
    expect(`${name}: no page errors`, !p.errors.length, p.errors.length ? p.errors : undefined);
    await p.context().close();
  }
  await b.close();
  console.log(fail.length ? `FAILED ${fail.join(' | ')}` : 'ALL PASSED');
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message); process.exit(1); });
