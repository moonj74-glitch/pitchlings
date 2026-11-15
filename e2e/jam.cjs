// The mixed jam: locked until two games are won; then five rounds drawn from
// those games, results and a reward once; closing part-way pays nothing; stars
// and creatures are untouched.
const { chromium, devices } = require('playwright');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const fail = [];
const expect = (name, ok, detail) => { if (!ok) { fail.push(name); console.log('  ✗', name, JSON.stringify(detail ?? '')); } };
const log = (k, v) => console.log(k, JSON.stringify(v));
const won = (wins) => ({ plays: wins, wins, best: 1, rounds: 4, correct: 4, assisted: 0, practiceRounds: 1 });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(devices['iPhone 13']);
  await ctx.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  await ctx.addInitScript((games) => {
    if (localStorage.getItem('pitchlings.save.v1')) return;
    localStorage.setItem('pitchlings.save.v1', JSON.stringify({ version: 1, seenIntro: true, resources: { shards: 20, notes: 5 }, world: { greeted: true, gift: true }, games,
      collection: [{ speciesId: 'octave', rarity: 'common', caughtAt: 1 }] }));
  }, { 'starfall-intervals': won(1), pickup: won(2) });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  const S = () => p.evaluate(() => ({ shards: __pitchlings.state.resources.shards, notes: __pitchlings.state.resources.notes, jam: __pitchlings.state.jam, coll: __pitchlings.state.collection.length, wins: Object.fromEntries(Object.entries(__pitchlings.state.games).map(([k, v]) => [k, v.wins])) }));
  // Two games won: the jam is open in Places.
  await p.click('#dock-park');
  await p.waitForSelector('.jam-card');
  const card = await p.evaluate(() => ({ text: document.querySelector('.jam-card').textContent.replace(/\s+/g, ' ').trim(), locked: document.querySelector('.jam-card').classList.contains('locked') }));
  log('card', card);
  expect('jam open with two games won', !card.locked, card);
  await p.screenshot({ path: require('path').join(__dirname, 'out', 'jam-card.png') }).catch(() => {});
  const before = await S();
  await p.click('.jam-card button');
  await p.waitForSelector('#game-overlay:not(.hidden) .ch-rounds');
  const play = {
    'starfall-intervals': async () => {
      const { answer } = await p.evaluate(() => window.__probe);
      await p.click('#game-body .play-btn');
      await p.waitForSelector('.sf-rung:not([disabled])', { timeout: 12000 });
      await p.click(`.sf-stairs > .sf-rung:nth-child(${answer + 1})`);
    },
    pickup: async () => {
      const { answer } = await p.evaluate(() => window.__probe);
      await p.click('#game-body .play-btn');
      await p.waitForSelector('#game-body .play-btn:has-text("Hear it again")', { timeout: 12000 });
      await p.click(`.pickup-path > .pp-stone:nth-child(${answer + 1})`);
      await p.locator('#game-body button', { hasText: 'Put the bar line here' }).click();
    },
  };
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined, null, { timeout: 10000 });
    const mode = await p.evaluate(() => window.__probe.mode);
    seen.push(mode);
    if (i === 0) await p.screenshot({ path: require('path').join(__dirname, 'out', 'jam-round.png') }).catch(() => {});
    await play[mode]();
    await p.waitForSelector('#game-body .verdict', { timeout: 15000 });
    await p.evaluate(() => { window.__probe = null; });
    const next = await p.textContent('#game-body .verdict-next');
    await p.click('#game-body .verdict-next');
    if (/results/i.test(next)) break;
  }
  await p.waitForSelector('#game-body .results');
  const resText = (await p.textContent('#game-body .results')).replace(/\s+/g, ' ').trim();
  await p.screenshot({ path: require('path').join(__dirname, 'out', 'jam-results.png') }).catch(() => {});
  const after = await S();
  log('jam', { seen, resText, gained: after.shards - before.shards, jam: after.jam, wins: after.wins });
  expect('five rounds from both won games', seen.length === 5 && new Set(seen).size === 2, seen);
  expect('perfect jam pays 13 stars once and records best 5', after.shards - before.shards === 13 && after.jam.best === 5 && after.jam.plays === 1, after);
  expect('stars and creatures untouched', JSON.stringify(after.wins) === JSON.stringify(before.wins) && after.coll === before.coll, { before, after });
  // Another jam, closed after one round: nothing paid or recorded.
  await p.locator('#game-body button', { hasText: 'Another jam' }).click();
  await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined, null, { timeout: 10000 });
  const mid = await S();
  await p.click('#game-close');
  await p.waitForTimeout(600);
  const closed = await S();
  log('closed-midway', { shards: closed.shards - mid.shards, plays: closed.jam.plays, voices: await p.evaluate(() => __pitchlings.engine.voices.size) });
  expect('closing part-way pays nothing', closed.shards === mid.shards && closed.jam.plays === 1);
  log('errors', errors);
  expect('no page errors', errors.length === 0, errors);
  console.log(fail.length ? `FAILED ${fail.join(' | ')}` : 'ALL PASSED');
  await b.close();
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 4).join('\n')); process.exit(1); });
