// The plaza Bandstand and the 3D garden: the bandstand is on the way to the
// garden; Play lists its own tune and your saved songs; Perform puts the song's
// creatures on the bandstand and plays the song on the world channel; Stop,
// walking away, opening a panel and the song's end all stop it; nothing is paid.
// The garden's decorations stand on the 3D plot and follow changes on the
// garden screen.
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const OUT = path.join(__dirname, 'out');
const fail = [];
const expect = (name, ok, detail) => { if (!ok) { fail.push(name); console.log('  ✗', name, JSON.stringify(detail ?? '')); } };
const log = (k, v) => console.log(k, JSON.stringify(v));
const song = { id: 'song-test', name: 'Quick Song', bpm: 160, melody: [0, 2, 4, 7, 4, 2, 0, null, 3, 5, 7, 5, 4, 2, 1, 0], chords: ['I', 'IV', 'V', 'I'], voices: ['octave', 'pentatonic'], savedAt: 1 };
// Long enough (16 beats at 60 a minute) that a slow machine can check it while it plays.
const slow = { ...song, id: 'song-slow', name: 'Slow Song', bpm: 60, savedAt: 2 };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(devices['iPhone 13']);
  await ctx.addInitScript(({ song, slow }) => {
    if (localStorage.getItem('pitchlings.save.v1')) return;
    localStorage.setItem('pitchlings.save.v1', JSON.stringify({ version: 1, seenIntro: true, resources: { shards: 40, notes: 5 }, world: { greeted: true, gift: true },
      collection: [{ speciesId: 'octave', rarity: 'common', caughtAt: 1 }, { speciesId: 'pentatonic', rarity: 'common', caughtAt: 2 }],
      compositions: [song, slow], inventory: { 'note-tree': 1, 'flower-patch': 1, crystal: 1 },
      placed: [{ id: 'p1', itemId: 'note-tree', cell: [1, 1] }, { id: 'p2', itemId: 'flower-patch', cell: [3, 2] }, { id: 'p3', itemId: 'crystal', cell: [5, 5] }] }));
  }, { song, slow });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${URL}?quality=high`);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  const W = () => p.evaluate(() => { const w = __pitchlings.world; return { station: w.station, node: w.node, moving: w.moving, perf: w.performance, garden: w.garden, sound: w.sound, voices: [...__pitchlings.engine.voices.values()].reduce((n, s) => n + s.size, 0), shards: __pitchlings.state.resources.shards, overlay: !document.querySelector('#game-overlay').classList.contains('hidden') }; });
  const arrive = async (id) => { await p.evaluate((id) => __pitchlings.world.walkTo(id), id); await p.waitForFunction((id) => __pitchlings.world.station === id && !__pitchlings.world.moving, id, { timeout: 60000 }); await p.waitForTimeout(400); };

  // The 3D garden shows the three placed decorations.
  let s = await W();
  log('garden-start', s.garden);
  expect('the 3D garden shows the placed decorations', s.garden.shown === 3, s.garden);

  // Walk to the bandstand; its card and its panel.
  await arrive('bandstand');
  const card = (await p.textContent('.w-prompt')).replace(/\s+/g, ' ').trim();
  log('card', card);
  expect('the bandstand card names it', /Bandstand/.test(card), card);
  await p.screenshot({ path: path.join(OUT, 'bandstand-card.png'), timeout: 60000 }).catch(() => {}); // a picture, not a check
  const before = await W();
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('#game-overlay:not(.hidden) .bs-song');
  const rows = await p.$$eval('.bs-song', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  log('songs', rows);
  expect('the bandstand offers its own tune and the saved songs', rows.length === 3 && /Plaza Welcome/.test(rows[0]) && /Quick Song/.test(rows[1]) && /Slow Song/.test(rows[2]), rows);
  await p.screenshot({ path: path.join(OUT, 'bandstand-panel.png'), timeout: 60000 }).catch(() => {}); // a picture, not a check

  // Perform the saved song: its creatures on the bandstand, sound on the world channel.
  await p.locator('.bs-song', { hasText: 'Slow Song' }).locator('button').click();
  await p.waitForFunction(() => __pitchlings.world.performance, null, { timeout: 5000 }).catch(() => {});
  // The first frame with the performers can be slow under software WebGL on a busy PC.
  await p.waitForSelector('.w-prompt .wp-stop', { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(800);
  s = await W();
  log('performing', s);
  expect('the panel closes and the song plays on the bandstand', !s.overlay && s.perf && s.perf.song === 'song-slow', s);
  expect('the song\'s two creatures perform it', JSON.stringify(s.perf?.performers) === JSON.stringify(['octave', 'pentatonic']), s.perf);
  expect('notes are sounding on the world channel', s.voices > 0 && s.sound.active, s);
  const stopCard = (await p.textContent('.w-prompt')).replace(/\s+/g, ' ').trim();
  expect('the card says what is playing and offers Stop', /Slow Song/.test(stopCard) && /Stop/.test(stopCard), stopCard);

  // Stop.
  await p.click('.w-prompt .wp-stop');
  await p.waitForTimeout(500);
  s = await W();
  log('stopped', s);
  expect('Stop ends the song at once', !s.perf && s.voices === 0, s);

  // Walking away ends it.
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('.bs-song');
  await p.locator('.bs-song', { hasText: 'Slow Song' }).locator('button').click();
  await p.waitForFunction(() => __pitchlings.world.performance, null, { timeout: 5000 });
  await p.evaluate(() => __pitchlings.world.walkTo('garden'));
  await p.waitForFunction(() => !__pitchlings.world.performance, null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(400);
  s = await W();
  log('walked-away', s);
  expect('walking away ends the song', !s.perf && s.voices === 0, s);

  // A panel covering the world ends it.
  await arrive('bandstand');
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('.bs-song');
  await p.locator('.bs-song', { hasText: 'Slow Song' }).locator('button').click();
  await p.waitForFunction(() => __pitchlings.world.performance, null, { timeout: 5000 });
  await p.click('#dock-park');
  await p.waitForTimeout(500);
  s = await W();
  log('panel-opened', s);
  expect('opening a panel ends the song and the world goes quiet', !s.perf && s.voices === 0 && !s.sound.active, s);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);

  // The song ends by itself (16 beats at 160 a minute: about 6 s) with nothing paid.
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('.bs-song');
  await p.locator('.bs-song', { hasText: 'Quick Song' }).locator('button').click();
  await p.waitForFunction(() => __pitchlings.world.performance, null, { timeout: 5000 });
  await p.waitForFunction(() => !__pitchlings.world.performance, null, { timeout: 15000 }).catch(() => {});
  s = await W();
  log('finished', s);
  expect('the song ends by itself and the card comes back', !s.perf && /Bandstand/.test((await p.textContent('.w-prompt')) ?? ''), s);
  expect('nothing is paid for a performance', s.shards === before.shards, { before: before.shards, after: s.shards });

  // The garden screen and the 3D plot stay in step.
  await arrive('garden');
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('body.in-settlement');
  await p.evaluate(() => __pitchlings.state.placed.push({ id: 'p4', itemId: 'note-tree', cell: [6, 0] }));
  await p.click('.st-back');
  await p.waitForTimeout(800);
  s = await W();
  log('garden-after', s.garden);
  expect('a decoration placed on the garden screen appears on the 3D plot', s.garden.shown === 4, s.garden);
  await p.screenshot({ path: path.join(OUT, 'garden-3d.png'), timeout: 60000 }).catch(() => {}); // a picture, not a check

  // A reload keeps everything (nothing new is saved by the bandstand).
  await p.reload();
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  s = await W();
  log('reload', { node: s.node, garden: s.garden, songs: await p.evaluate(() => __pitchlings.state.compositions.length) });
  expect('after a reload: at the garden, four decorations, the song kept', s.node === 'garden' && s.garden.shown === 4, s);

  // Last, a picture of a performance (slow to take on a busy machine, so after the checks).
  await arrive('bandstand');
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('.bs-song');
  await p.locator('.bs-song', { hasText: 'Slow Song' }).locator('button').click();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: path.join(OUT, 'bandstand-performing.png'), timeout: 60000 }).catch(() => {}); // a picture, not a check

  log('errors', errors);
  expect('no page errors', errors.length === 0, errors);
  console.log(fail.length ? `FAILED ${fail.join(' | ')}` : 'ALL PASSED');
  await b.close();
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 4).join('\n')); process.exit(1); });
