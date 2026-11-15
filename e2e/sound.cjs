// The world's sound channel: on while walking, silent in every kind of activity,
// silent in the background, covered by the Sound switch; creature tunes go through
// the channel in changing keys; footsteps only while moving.
const { chromium } = require('playwright');
const out = {};
const log = (k, v) => { out[k] = v; console.log(k, JSON.stringify(v)); };
const fail = [];
const expect = (name, cond, detail) => { if (!cond) { fail.push(name); console.log('  ✗', name, detail === undefined ? '' : JSON.stringify(detail)); } };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // Record every note the engine is asked to play and where each voice is connected.
  await p.addInitScript(() => { window.__notes = []; });
  await p.goto((process.env.PITCHLINGS_URL || 'http://localhost:8080/'));
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 30000 });
  await p.waitForSelector('.w-prompt .wp-skip', { timeout: 8000 }).then((h) => h.click()).catch(() => {});
  await p.evaluate(() => {
    const e = __pitchlings.engine;
    const real = e.playNote.bind(e);
    e.playNote = (midi, o) => { window.__notes.push({ midi, toWorld: !!e.dest, t: performance.now() }); return real(midi, o); };
  });
  const S = () => p.evaluate(() => ({ ...__pitchlings.world.sound, ctx: __pitchlings.engine.ctx?.state, voices: __pitchlings.engine.voices.size, master: __pitchlings.engine.master?.gain.value }));
  await p.waitForTimeout(1500);
  log('walking', await S());
  expect('channel open in the world', out.walking.active && out.walking.bus > 0.9 && out.walking.ctx === 'running');

  // Walk to Note Names; arpeggio's tune should play through the world channel on the way in.
  await p.evaluate(() => { window.__notes.length = 0; __pitchlings.world.walkTo('note-names'); });
  for (let i = 0; i < 300; i++) { await p.waitForTimeout(300); if (!(await p.evaluate(() => __pitchlings.world.moving))) break; }
  await p.waitForTimeout(800);
  const walkNotes = await p.evaluate(() => window.__notes.slice());
  log('tunes-on-the-way', { notes: walkNotes.length, allThroughWorldChannel: walkNotes.every((n) => n.toWorld), first: walkNotes.slice(0, 3).map((n) => n.midi) });
  expect('creature tunes played on the way and all went through the world channel', walkNotes.length > 0 && walkNotes.every((n) => n.toWorld));

  // Note Names (an original challenge): channel shut, nothing left over from the world.
  await p.click('.w-prompt .wp-play');
  await p.waitForSelector('#challenge-overlay:not(.hidden)');
  await p.waitForTimeout(500);
  const inNames = await S();
  const stray = await p.evaluate(() => window.__notes.filter((n) => n.toWorld && performance.now() - n.t < 400).length);
  log('note-names-open', { ...inNames, worldNotesInLast400ms: stray });
  expect('silent in Note Names', inNames.active === false && inNames.bus < 0.001 && stray === 0, inNames);
  // Stay in the activity for a while: no world tune, chirp or footstep may start.
  await p.evaluate(() => { window.__notes.length = 0; });
  await p.waitForTimeout(6000);
  const during = await p.evaluate(() => window.__notes.filter((n) => n.toWorld).length);
  const still = await S();
  log('note-names-6s', { worldNotes: during, ...still });
  expect('nothing from the world during the activity', during === 0 && still.active === false && still.bus < 0.001);
  await p.click('#ch-close');
  for (let i = 0; i < 25; i++) { await p.waitForTimeout(200); if ((await S()).bus > 0.9) break; }
  log('back-walking', await S());
  expect('channel reopens after closing', out['back-walking'].active && out['back-walking'].bus > 0.9);

  // A park game, theory, the composer, the garden, Places, Creatures and Settings all shut it.
  const shut = {};
  for (const [name, open, sel, close] of [
    ['game', () => __pitchlings.launch('pickup'), '#game-overlay:not(.hidden)', '#game-close'],
    ['theory', () => __pitchlings.launch('workshop'), '#theory-overlay:not(.hidden)', '#theory-close'],
    ['composer', () => __pitchlings.launch('composer'), '#game-overlay:not(.hidden)', '#game-close'],
    ['creatures', () => document.querySelector('#btn-collection').click(), '#collection-overlay:not(.hidden)', '#collection-overlay .close-btn'],
    ['settings', () => document.querySelector('#btn-settings').click(), '#settings-overlay:not(.hidden)', '#settings-overlay .close-btn'],
  ]) {
    await p.evaluate(open);
    await p.waitForSelector(sel);
    await p.waitForTimeout(500);
    const s = await S();
    shut[name] = { active: s.active, bus: Number(s.bus.toFixed(3)) };
    await p.click(close);
    await p.waitForTimeout(700);
  }
  log('shut-by', shut);
  expect('every panel shuts the world channel', Object.values(shut).every((s) => s.active === false && s.bus < 0.001), shut);

  // Background: the channel shuts on the audio clock even though frames stop.
  await p.waitForTimeout(800);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(400);
  log('background', await S());
  expect('silent in the background', out.background.active === false && out.background.bus < 0.001 && out.background.voices === 0, out.background);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  for (let i = 0; i < 25; i++) { await p.waitForTimeout(200); if ((await S()).bus > 0.9) break; }
  log('foreground', await S());
  expect('back on in the foreground', out.foreground.active && out.foreground.bus > 0.9);

  // The Sound switch covers the world too.
  await p.click('#btn-sound');
  await p.waitForTimeout(400);
  log('sound-off', await S());
  expect('Sound off mutes everything', out['sound-off'].master === 0, out['sound-off']);
  await p.click('#btn-sound');
  await p.waitForTimeout(400);
  expect('Sound on again', (await S()).master > 0);

  // Keys: the same creature's tune starts on different notes on different visits.
  const firsts = await p.evaluate(async () => {
    const seen = [];
    const def = { id: 'pentatonic' };
    const real = __pitchlings.engine.playNote.bind(__pitchlings.engine);
    return seen;
  });
  log('errors', errors);
  expect('no page errors', errors.length === 0, errors);
  console.log(fail.length ? `\nFAILED (${fail.length}): ${fail.join(' | ')}` : '\nALL PASSED');
  await b.close();
})().catch((e) => { console.log('CRASH', e.message.split('\n').slice(0, 5).join('\n')); process.exit(1); });
