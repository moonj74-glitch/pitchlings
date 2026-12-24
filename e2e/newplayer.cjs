// The first five minutes of a brand-new player, end to end, through the interface:
// guide -> first practice win -> gift -> challenge -> new friend -> companion ->
// garden with a free starter piece -> reload. Then the Skip path and an old save.
// node newplayer.cjs [portrait|landscape|se|desktop]
const { chromium, devices } = require('playwright');
const which = process.argv[2] || 'portrait';
const OUT = require('path').join(__dirname, 'out', 'newplayer') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const opts = which === 'landscape' ? devices['iPhone 13 landscape'] : which === 'se' ? { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
  : which === 'desktop' ? { viewport: { width: 1280, height: 800 } } : devices['iPhone 13'];
const GL = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const out = {};
const log = (k, v) => { out[k] = v; console.log(k, JSON.stringify(v)); };
const fail = [];
const expect = (name, cond, detail) => { if (!cond) { fail.push(name); console.log('  ✗', name, detail === undefined ? '' : JSON.stringify(detail)); } };

async function boot(ctx) {
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  return { p, errors };
}
const W = (p) => p.evaluate(() => { const w = __pitchlings.world, s = __pitchlings.state; return { node: w.node, station: w.station, moving: w.moving, tut: w.tutorial, comp: w.companion, sound: w.sound, labels: w.labels,
  stars: s.resources.shards, world: { ...s.world }, friends: s.collection.map((c) => c.speciesId), inv: { ...s.inventory }, placed: s.placed.length, seenIntro: s.seenIntro }; });
const promptText = async (p) => ((await p.$('.w-prompt:not(.hidden)')) ? (await p.textContent('.w-prompt')).replace(/\s+/g, ' ').trim() : '');
const settle = async (p, ms = 60000) => { const t0 = Date.now(); await p.waitForTimeout(600); while (Date.now() - t0 < ms) { if (!(await p.evaluate(() => __pitchlings.world.moving))) break; await p.waitForTimeout(300); } await p.waitForTimeout(1200); };
async function echoRound(p) {
  await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined, null, { timeout: 10000 });
  const { answer } = await p.evaluate(() => window.__probe);
  await p.click('#game-body .play-btn');
  await p.waitForSelector('.bell-row .bell:not([disabled])', { timeout: 15000 });
  for (const n of answer) await p.click(`.bell-row .bell[data-index="${n}"]`);
  await p.locator('#game-body button', { hasText: 'Check my echo' }).click();
  await p.waitForSelector('#game-body .verdict', { timeout: 10000 });
  await p.evaluate(() => { window.__probe = null; });
}

(async () => {
  const b = await chromium.launch(GL);
  const ctx = await b.newContext(opts);
  let { p, errors } = await boot(ctx);

  // 1. A greeting in the world: no text box, no empty crossroads.
  await p.waitForSelector('.w-prompt.guide .wp-play', { timeout: 10000 });
  let w = await W(p);
  const greet = await promptText(p);
  log('greet', { tut: w.tut, modal: await p.isVisible('#modal-overlay:not(.hidden)'), words: greet.replace(/🚶 Walk with Penta|Skip/g, '').trim().split(/\s+/).length, prompt: greet, guideWay: await p.$eval('.w-way.guide-way', (e) => e.textContent.trim()).catch(() => null), labels: w.labels, sound: w.sound });
  expect('greeting shows, no modal', w.tut?.phase === 'greet' && !out.greet.modal);
  expect('world sound is on in the world', w.sound.active === true);
  await p.screenshot({ path: `${OUT}${which}-1-greet.png` });

  // 2. Walk by hand first (drag), to see the guide stay ahead; then let Penta lead.
  // Start the drag on open ground (not on a direction button or the card).
  const box = await p.evaluate(() => {
    const c = document.querySelector('.w-canvas'); const r = c.getBoundingClientRect();
    for (const [fx, fy] of [[0.5, 0.3], [0.35, 0.55], [0.3, 0.62], [0.6, 0.45], [0.25, 0.7], [0.5, 0.5]]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (document.elementFromPoint(x, y) === c && document.elementFromPoint(x - 90, y) === c) return { x, y };
    }
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
  });
  await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x - 90, box.y, { steps: 4 }); await p.waitForTimeout(1500); await p.mouse.up();
  await settle(p, 5000);
  w = await W(p);
  log('dragged', { node: w.node, tut: w.tut, prompt: await promptText(p) });
  expect('dragging starts the lead phase', w.tut?.phase === 'lead', w.tut);
  await p.click('.w-prompt .wp-play'); // Walk with Penta
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${OUT}${which}-2-following.png` });
  await settle(p);
  w = await W(p);
  log('arrived', { node: w.node, station: w.station, tut: w.tut, prompt: await promptText(p) });
  expect('arrived at Penta\'s bells', w.station === 'chorus' && w.tut?.phase === 'arrived' && w.tut.onPlatform);
  await p.screenshot({ path: `${OUT}${which}-3-arrived.png` });

  // 3. Play: straight into a practice round (no mode menu), world sound off.
  const t0 = Date.now();
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('#game-overlay:not(.hidden) .practice-tag');
  await p.waitForTimeout(400); // the world channel fades out in a few hundredths of a second
  w = await W(p);
  log('first-round', { modeCards: await p.$$eval('.mode-card', (e) => e.length), instr: await p.textContent('#game-body .game-instr'), worldSound: w.sound });
  expect('no mode menu before the first round', out['first-round'].modeCards === 0);
  expect('world sound is silent in the activity', w.sound.active === false && w.sound.bus < 0.001, w.sound);
  await echoRound(p);
  const verdict1 = await p.$eval('#game-body .verdict', (v) => v.className);
  w = await W(p);
  log('first-win', { verdict: verdict1, seconds: Math.round((Date.now() - t0) / 1000), stars: w.stars, greeted: w.world.greeted, tut: w.tut, toast: (await p.textContent('#toast-area')).trim() });
  expect('first win is a correct practice round', /good/.test(verdict1));
  expect('the gift arrives once', w.stars === 10 && w.world.greeted === true, { stars: w.stars });
  await p.screenshot({ path: `${OUT}${which}-4-first-win.png` });

  // A second practice win gives no second gift.
  await p.click('#game-body .verdict-next');
  await echoRound(p);
  w = await W(p);
  expect('no second gift', w.stars === 10, { stars: w.stars });

  // 4. Back to walking: Penta thanks you and offers the challenge.
  await p.locator('#game-body .verdict .ch-actions button', { hasText: /^Done$/ }).click();
  await p.waitForSelector('.mode-card');
  await p.locator('#game-body button', { hasText: '‹ Back to walking' }).click();
  await p.waitForSelector('#game-overlay.hidden', { state: 'attached' });
  await p.waitForSelector('.w-prompt.guide', { timeout: 8000 });
  await p.waitForTimeout(600);
  log('thanks', { prompt: await promptText(p), sound: (await W(p)).sound });
  expect('thank-you card offers the challenge', /You did it/.test(out.thanks.prompt) && /Challenge/.test(out.thanks.prompt));
  await p.screenshot({ path: `${OUT}${which}-5-thanks.png` });

  // 5. The challenge, from the card: win it, Penta becomes a friend.
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('#game-overlay:not(.hidden) .ch-rounds');
  for (let i = 0; i < 8; i++) {
    await echoRound(p);
    const next = await p.textContent('#game-body .verdict-next');
    await p.click('#game-body .verdict-next');
    if (/results/i.test(next)) break;
  }
  await p.waitForSelector('#game-body .results');
  w = await W(p);
  log('challenge', { result: await p.$eval('#game-body .results', (r) => r.className), friends: w.friends, portrait: await p.$eval('#game-body .results-art img.c3d', (i) => i.naturalWidth).catch(() => 0), stars: w.stars });
  expect('Penta befriended', w.friends.includes('pentatonic'));
  expect('results show the 3D creature', out.challenge.portrait > 0);
  await p.screenshot({ path: `${OUT}${which}-6-results.png` });
  await p.locator('#game-body button', { hasText: '‹ Back to walking' }).click();
  await p.waitForSelector('#game-overlay.hidden', { state: 'attached' });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${OUT}${which}-7-celebrate.png` });
  await p.waitForTimeout(1200);
  w = await W(p);
  log('new-friend', { prompt: await promptText(p), comp: w.comp, voices: await p.evaluate(() => __pitchlings.engine.voices.size) });
  expect('companion exists (at home on its platform here)', w.comp?.id === 'pentatonic' && w.comp.visible === false, w.comp);
  expect('card now points to the garden', /Penta is your friend/.test(out['new-friend'].prompt) && /My Garden/.test(out['new-friend'].prompt));

  // 6. Walk to the garden from the card: Penta walks with you.
  await p.click('.w-prompt .wp-play');
  // Penta steps off its platform once the walk is under way; a slow computer needs longer than a fixed wait.
  await p.waitForFunction(() => __pitchlings.world.companion?.visible, null, { timeout: 15000 }).catch(() => {});
  w = await W(p);
  const pt = await p.evaluate(() => __pitchlings.world.point);
  log('walking-together', { comp: w.comp, me: pt, gap: w.comp ? Math.hypot(w.comp.x - pt.x, w.comp.z - pt.z) : null, tut: w.tut });
  expect('companion visible and close behind', w.comp?.visible === true && out['walking-together'].gap < 4, out['walking-together']);
  await p.screenshot({ path: `${OUT}${which}-8-companion.png` });
  await settle(p);
  w = await W(p);
  log('at-garden', { station: w.station, prompt: await promptText(p), tut: w.tut });
  expect('arrived at the garden', w.station === 'garden');
  await p.screenshot({ path: `${OUT}${which}-9-at-garden.png` });

  // 7. The garden: a free starter piece, placed without spending.
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('#settlement-view:not(.hidden)');
  await p.waitForTimeout(500);
  w = await W(p);
  const starsBefore = w.stars;
  log('garden-open', { inv: w.inv, toast: (await p.textContent('#toast-area')).trim(), gift: w.world.gift });
  expect('starter Flower Patch is owned', w.inv['flower-patch'] === 1, w.inv);
  await p.screenshot({ path: `${OUT}${which}-10-garden.png` });
  await p.click('.st-item:has-text("Flower Patch")');
  await p.$eval('.tile[data-c="3"][data-r="5"]', (t) => t.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForTimeout(400);
  w = await W(p);
  log('garden-placed', { placed: w.placed, starsSpent: starsBefore - w.stars, inv: w.inv });
  expect('placed for free', w.placed === 1 && starsBefore === w.stars, out['garden-placed']);
  await p.screenshot({ path: `${OUT}${which}-11-garden-placed.png` });
  await p.click('.st-back');
  await p.waitForTimeout(500);

  // 8. Reload: no guide again, friend and gift kept, no second starter piece.
  const before = await W(p);
  await p.close();
  ({ p, errors: errors } = await boot(ctx));
  await p.waitForTimeout(2500);
  w = await W(p);
  log('reload', { tut: w.tut, comp: w.comp?.id, stars: w.stars, world: w.world, inv: w.inv, placed: w.placed, node: w.node, prompt: await promptText(p) });
  expect('no guide after reload', w.tut === null);
  expect('progress kept', w.stars === before.stars && w.placed === 1 && w.comp?.id === 'pentatonic' && w.world.greeted && w.world.gift);
  expect('no second starter piece', !w.inv['flower-patch'] || w.inv['flower-patch'] === before.inv['flower-patch'], w.inv);

  // 9. Read-aloud: off by default; on speaks the card; off again stops.
  const speech = await p.evaluate(async () => {
    const said = []; let cancels = 0;
    const real = window.speechSynthesis;
    if (!real) return { supported: false };
    const origSpeak = real.speak.bind(real), origCancel = real.cancel.bind(real);
    real.speak = (u) => { said.push(u.text); }; real.cancel = () => { cancels++; };
    const btn = document.querySelector('#btn-speak');
    const pressed0 = btn.getAttribute('aria-pressed');
    btn.click();
    await new Promise((r) => setTimeout(r, 300));
    const pressed1 = btn.getAttribute('aria-pressed');
    const saidOn = [...said];
    __pitchlings.launch('pickup');
    await new Promise((r) => setTimeout(r, 900));
    const inGame = said.slice(saidOn.length);
    document.querySelector('#game-close').click();
    btn.click();
    await new Promise((r) => setTimeout(r, 200));
    real.speak = origSpeak; real.cancel = origCancel;
    return { supported: true, pressed0, pressed1, pressed2: btn.getAttribute('aria-pressed'), saidOn, inGame, cancels, saved: __pitchlings.state.settings.readAloud };
  });
  log('read-aloud', speech);
  if (speech.supported) {
    expect('read-aloud off by default, toggles on and off', speech.pressed0 === 'false' && speech.pressed1 === 'true' && speech.pressed2 === 'false' && speech.saved === false);
    expect('read-aloud speaks the instruction of a game', speech.inGame.some((t) => /Tap the stone where ONE is/.test(t)), speech.inGame);
  }
  log('errors-main', errors);
  expect('no page errors (main journey)', errors.length === 0, errors);

  // 10. The Skip path, in a clean profile.
  await ctx.close();
  const ctx2 = await b.newContext(opts);
  const s2 = await boot(ctx2);
  await s2.p.waitForSelector('.w-prompt .wp-skip', { timeout: 10000 });
  await s2.p.click('.w-prompt .wp-skip');
  await s2.p.waitForTimeout(800);
  w = await W(s2.p);
  log('skip', { tut: w.tut, greeted: w.world.greeted, stars: w.stars, prompt: await promptText(s2.p), inv: w.inv });
  expect('skip ends the guide for good, no gift stars', w.tut === null && w.world.greeted === true && w.stars === 0);
  expect('skippers still get the starter piece', w.inv['flower-patch'] === 1);
  expect('no page errors (skip)', s2.errors.length === 0, s2.errors);
  await ctx2.close();

  // 11. An existing player's save: no guide, nothing given or taken.
  const ctx3 = await b.newContext(opts);
  await ctx3.addInitScript(() => {
    if (localStorage.getItem('pitchlings.save.v1')) return;
    localStorage.setItem('pitchlings.save.v1', JSON.stringify({ version: 1, seenIntro: true, resources: { shards: 37, notes: 12 },
      collection: [{ speciesId: 'octave', rarity: 'common', caughtAt: 1000, source: 'noteId', performance: 0.8 }, { speciesId: 'tempo', rarity: 'rare', caughtAt: 2000, source: 'rhythm', performance: 0.9 }],
      inventory: { 'bell-tower': 1 }, placed: [], settings: { vocalRange: { low: 48, high: 67 } } }));
  });
  const s3 = await boot(ctx3);
  await s3.p.waitForTimeout(2500);
  w = await W(s3.p);
  log('existing-save', { tut: w.tut, stars: w.stars, friends: w.friends, comp: w.comp?.id, inv: w.inv, world: w.world, range: await s3.p.evaluate(() => __pitchlings.state.settings.vocalRange), prompt: await promptText(s3.p) });
  expect('existing player: no guide, same stars, same things', w.tut === null && w.stars === 37 && w.friends.length === 2 && w.inv['bell-tower'] === 1 && !w.inv['flower-patch']);
  expect('existing player: newest friend walks with them', w.comp?.id === 'tempo');
  expect('no page errors (existing save)', s3.errors.length === 0, s3.errors);
  // Choose a different companion in the Creatures book.
  await s3.p.click('#dock button:has-text("Creatures")');
  await s3.p.waitForSelector('#collection-overlay:not(.hidden) .creature-card');
  await s3.p.waitForTimeout(500);
  const book = await s3.p.evaluate(() => ({ cards: document.querySelectorAll('.creature-card').length, portraits: [...document.querySelectorAll('.creature-card img.c3d')].filter((i) => i.naturalWidth > 0).length }));
  await s3.p.click('.creature-card:has-text("Octave")');
  await s3.p.click('#cd-walk');
  await s3.p.waitForTimeout(600);
  await s3.p.screenshot({ path: `${OUT}${which}-12-book.png` });
  w = await W(s3.p);
  log('choose-companion', { book, comp: w.comp?.id, saved: w.world.companion, button: await s3.p.textContent('#cd-walk') });
  expect('the book shows 3D portraits for every creature', book.cards === book.portraits && book.cards >= 23, book);
  expect('chosen companion walks with you and is saved', w.comp?.id === 'octave' && w.world.companion === 'octave');
  await ctx3.close();

  console.log(fail.length ? `\nFAILED (${fail.length}): ${fail.join(' | ')}` : '\nALL PASSED');
  require('fs').writeFileSync(`${OUT}${which}.json`, JSON.stringify({ out, fail }, null, 1));
  await b.close();
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
