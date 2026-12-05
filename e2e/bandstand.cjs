// The Bandstand and the garden in the world. At the plaza a card offers your
// saved songs; your creatures play the one you pick on the stage, on the world
// sound channel. The concert stops if a panel opens, if you walk off, or when
// you press Stop; it ends with a bravo. Your garden pieces stand on the plot
// by the path to My Garden.
const { chromium, devices } = require('playwright');
const path = require('path');
const URL = process.env.PITCHLINGS_URL || 'http://localhost:8080/';
const fail = [];
const expect = (name, ok, detail) => { if (!ok) { fail.push(name); console.log('  ✗', name, JSON.stringify(detail ?? '')); } else console.log('  ok', name); };
const log = (k, v) => console.log(k, JSON.stringify(v));
const shot = (p, name) => p.screenshot({ path: path.join(__dirname, 'out', `bandstand-${name}.png`) }).catch(() => {});
const melody = [0, 2, 4, 2, 0, 2, 4, 7, 4, 2, 0, 2, 4, 4, 0, null];
const save = (songs) => ({
  version: 1, seenIntro: true, resources: { shards: 30, notes: 5 }, world: { greeted: true, gift: true, node: 'plaza' },
  collection: [{ speciesId: 'tonic', rarity: 'common', caughtAt: 1 }, { speciesId: 'pentatonic', rarity: 'common', caughtAt: 2 }, { speciesId: 'legato', rarity: 'common', caughtAt: 3 }],
  compositions: songs ? [
    { id: 'songa', name: 'Morning Song', melody, chords: ['I', 'IV', 'V', 'I'], bpm: 160, voices: ['pentatonic', 'tonic'], savedAt: 1 },
    { id: 'songb', name: 'Evening Song', melody: [...melody].reverse(), chords: ['vi', 'IV', 'V', 'I'], bpm: 160, voices: ['legato', 'tonic'], savedAt: 2 },
  ] : [],
  inventory: { 'note-tree': 1, crystal: 1, 'flower-patch': 1 },
  placed: [{ id: 'p1', itemId: 'note-tree', cell: [0, 0] }, { id: 'p2', itemId: 'crystal', cell: [3, 3] }, { id: 'p3', itemId: 'flower-patch', cell: [6, 6] }],
});
async function open(b, songs, device = 'iPhone 13') {
  const ctx = await b.newContext(devices[device]);
  await ctx.addInitScript((s) => { if (!localStorage.getItem('pitchlings.save.v1')) localStorage.setItem('pitchlings.save.v1', JSON.stringify(s)); }, save(songs));
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${URL}?quality=high`);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  return { p, ctx, errors };
}
const B = (p) => p.evaluate(() => __pitchlings.world.bandstand);
const waitPhase = (p, phase, timeout = 20000) => p.waitForFunction((ph) => __pitchlings.world.bandstand.phase === ph, phase, { timeout });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  {
    const { p, ctx, errors } = await open(b, true);
    const first = await B(p);
    const card = (await p.textContent('.w-prompt')).replace(/\s+/g, ' ').trim();
    log('card', { first, card });
    expect('the Bandstand card shows at the plaza', first.shown && /Bandstand/.test(card), { first, card });
    expect('newest song offered first', /Evening Song/.test(await p.evaluate(() => document.querySelector('.wp-song select option:checked')?.textContent)), null);
    const garden = await p.evaluate(() => __pitchlings.world.garden);
    log('garden', garden);
    expect('three garden pieces stand on the plot', garden.pieces === 3 && garden.meshes > 0 && garden.visible, garden);
    await shot(p, 'card');
    // Pick the older song and play it.
    await p.selectOption('.wp-song select', 'songa');
    await p.click('.wp-perform');
    await waitPhase(p, 'playing');
    const playing = await B(p);
    log('playing', playing);
    expect('Morning Song plays with its band', playing.song === 'songa' && playing.band.map((x) => x.id).join() === 'legato,pentatonic,tonic' && playing.band.find((x) => x.id === 'pentatonic').part === 'tune', playing);
    expect('in a key moved at most five half steps', Math.abs(playing.transpose) <= 5, playing.transpose);
    const ys = new Set();
    for (let i = 0; i < 12; i++) { (await B(p)).band.forEach((x) => ys.add(x.y.toFixed(2))); await p.waitForTimeout(120); }
    expect('the band hops in time', ys.size > 2, [...ys]);
    const sound = await p.evaluate(() => __pitchlings.world.sound);
    expect('on the world sound channel, which is open', sound.active && sound.bus > 0.5, sound);
    await shot(p, 'playing');
    await waitPhase(p, 'bravo');
    const bravo = await B(p);
    expect('the song ends with a bravo', bravo.lastEnd === 'finished' && /Bravo/.test(await p.textContent('.w-prompt')), bravo);
    await shot(p, 'bravo');
    // Again, then a panel opens: the concert stops at once and the channel shuts.
    await p.click('.wp-again');
    await waitPhase(p, 'playing');
    await p.waitForTimeout(400);
    await p.click('#dock-park');
    await p.waitForTimeout(500);
    const covered = { band: await B(p), sound: await p.evaluate(() => __pitchlings.world.sound) };
    log('covered', covered);
    expect('opening a panel stops the concert', covered.band.phase === 'idle' && covered.band.lastEnd === 'covered' && covered.band.band.length === 0 && covered.sound.bus < 0.2, covered);
    await p.click('#park-close').catch(async () => { await p.keyboard.press('Escape'); });
    await p.waitForTimeout(800);
    // Stop button.
    await p.waitForSelector('.wp-perform', { timeout: 8000 });
    await p.click('.wp-perform');
    await waitPhase(p, 'playing');
    await p.click('.wp-stop');
    await p.waitForTimeout(300);
    const stopped = await B(p);
    expect('Stop stops it', stopped.phase === 'idle' && stopped.lastEnd === 'stopped', stopped);
    // Walking off ends it too.
    await p.click('.wp-perform');
    await waitPhase(p, 'playing');
    await p.keyboard.down('ArrowLeft');
    await p.waitForTimeout(700);
    await p.keyboard.up('ArrowLeft');
    const left = await B(p);
    expect('walking away stops it', left.phase === 'idle' && left.lastEnd === 'left', left);
    // The garden plot, seen from My Garden.
    await p.evaluate(() => __pitchlings.world.walkTo('garden'));
    await p.waitForFunction(() => __pitchlings.world.node === 'garden', null, { timeout: 20000 });
    await p.waitForTimeout(1500);
    await shot(p, 'garden');
    expect('no page errors', errors.length === 0, errors);
    await ctx.close();
  }
  {
    // No songs yet: the card points to the Composer.
    const { p, ctx, errors } = await open(b, false, 'iPhone 13 landscape');
    const first = await B(p);
    const card = (await p.textContent('.w-prompt')).replace(/\s+/g, ' ').trim();
    log('nosongs', { first, card });
    expect('with no songs the card points to the Composer', first.shown && /Creature Composer/.test(card), card);
    await shot(p, 'nosongs-landscape');
    await p.click('.wp-composer');
    await p.waitForFunction(() => __pitchlings.world.node === 'st-composer', null, { timeout: 30000 });
    expect('walks to the Composer', true);
    expect('no page errors', errors.length === 0, errors);
    await ctx.close();
  }
  await b.close();
  console.log(fail.length ? `FAILED: ${fail.join('; ')}` : 'PASS bandstand');
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.stack || e); process.exit(2); });
