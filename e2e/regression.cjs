// Acceptance part 2: original challenges (simulated microphone for singing),
// mic denial, theory creatures, garden, composer, wrong answers, duplicate
// awards, cancel and background, restart, backup/restore, legacy save,
// keyboard, reduced motion and touch-target sizes.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const GL = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const fs = require('fs');
const OUT = require('path').join(__dirname, 'out', 'regression') + '/';
fs.mkdirSync(OUT, { recursive: true });
const URL = (process.env.PITCHLINGS_URL || 'http://localhost:8080/');
const report = {};
const log = (k, v) => { report[k] = v; console.log(k, JSON.stringify(v)); };

async function start(p) {
  await p.goto(URL);
  await p.waitForSelector('#btn-start:not([disabled])');
  await p.click('#btn-start', { timeout: 90000 });
  await p.waitForFunction(() => window.__pitchlings?.world, null, { timeout: 20000 });
  if (await p.evaluate(() => !!__pitchlings.world.tutorial)) await p.click('.w-prompt .wp-skip');
}
const st = (p) => p.evaluate(() => JSON.parse(JSON.stringify(__pitchlings.state)));
const tapAt = (p, sel, times, hold = 40) => p.evaluate(({ sel, times, hold }) => {
  const pad = document.querySelector(sel);
  for (const t of times) setTimeout(() => {
    pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
    setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })), hold);
  }, Math.max(0, t - performance.now()));
}, { sel, times, hold });

(async () => {
  const b = await chromium.launch(GL);
  const errors = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true });
  await ctx.addInitScript(() => { window.__pitchlingsProbe = (d) => { window.__probe = d; }; });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await start(p);

  // ---------- Note Names (original) ----------
  await p.evaluate(() => { window.__rnd = Math.random; Math.random = () => 0; });
  await p.evaluate(() => __pitchlings.launch('note-names'));
  await p.waitForSelector('#challenge-overlay:not(.hidden)');
  // Guided practice narrowing: a wrong answer first.
  await p.waitForSelector('.note-btn:not([disabled])');
  await p.locator('.note-btn', { hasText: /^D$/ }).click();
  await p.locator('.octave-btn', { hasText: 'Octave 4' }).click();
    await p.click('.check-btn');
  const narrowed = await p.$$eval('.note-btn:not(.dimmed)', (b) => b.length);
  const hint = await p.textContent('.ch-feedback');
  await p.locator('.note-btn', { hasText: /^C$/ }).click();
  await p.locator('.octave-btn', { hasText: 'Octave 4' }).click();
    await p.click('.check-btn');
  await p.waitForSelector('.verdict-next');
  const assistBadge = await p.isVisible('.verdict-badge');
  await p.click('.verdict-next');
  for (let r = 1; r < 5; r++) {
    await p.waitForSelector('.note-btn:not([disabled])');
    await p.locator('.note-btn', { hasText: /^C$/ }).click();
    await p.locator('.octave-btn', { hasText: 'Octave 4' }).click();
    await p.click('.check-btn');
    await p.waitForSelector('.verdict-next');
    await p.click('.verdict-next');
  }
  await p.waitForSelector('text=joined your collection');
  let s = await st(p);
  log('note-names', { narrowedTo: narrowed, hint: hint.slice(0, 60), assistBadge, befriended: s.collection.some((c) => c.speciesId === 'arpeggio'), assisted: s.stats.noteId.assisted });
  await p.locator('#ch-body button', { hasText: /‹ Back/ }).click();

  // ---------- Rhythm Tap-Back (original) ----------
  await p.evaluate(() => {
    const e = __pitchlings.engine; const orig = e.playTick.bind(e);
    window.__ticks = [];
    e.playTick = (o) => { const t = orig(o); window.__ticks.push({ perf: e.perfTimeFor(t), gain: o?.gain }); return t; };
  });
  await p.evaluate(() => __pitchlings.launch('tap-back'));
  await p.waitForSelector('#challenge-overlay:not(.hidden)');
  for (let r = 0; r < 4; r++) {
    await p.evaluate(() => { window.__ticks = []; });
    await p.click('#ch-body .play-btn');
    await p.waitForSelector('.tap-pad:has-text("Your turn")', { timeout: 15000 });
    const ticks = await p.evaluate(() => window.__ticks.filter((t) => t.gain === 0.5).map((t) => t.perf));
    const now = await p.evaluate(() => performance.now());
    await tapAt(p, '#ch-body .tap-pad', ticks.map((t) => now + 300 + (t - ticks[0])));
    await p.waitForTimeout((ticks.at(-1) - ticks[0]) + 1500);
  }
  await p.waitForSelector('text=joined your collection', { timeout: 15000 });
  s = await st(p);
  log('tap-back', { befriended: s.collection.some((c) => c.speciesId === 'staccato'), rounds: s.stats.rhythm.rounds, correct: s.stats.rhythm.correct });
  await p.locator('#ch-body button', { hasText: /‹ Back/ }).click();

  // ---------- Singing with a simulated microphone (target = C4 with Math.random = 0) ----------
  await p.evaluate(() => {
    const tracker = { onPitch: null, isActive: () => true, isHealthy: () => true };
    window.__fakeMic = setInterval(() => tracker.onPitch?.({ rawFreq: 261.63, nameBoth: 'C4' }), 40);
    window.__realEnsure = __pitchlings.ui.ensureTracker.bind(__pitchlings.ui);
    __pitchlings.ui.ensureTracker = async () => tracker;
  });
  for (const [act, sp, memory] of [['sing-back', 'legato', false], ['sing-memory', 'fermata', true]]) {
    await p.evaluate((a) => __pitchlings.launch(a), act);
    await p.waitForSelector('#challenge-overlay:not(.hidden)');
    for (let r = 0; r < 4; r++) {
      await p.waitForSelector('#ch-body .ch-btn.primary:not(.hidden):not([disabled])', { timeout: 8000 });
      if (r === 0) await p.screenshot({ path: `${OUT}${act}-before.png` });
      await p.click('#ch-body .ch-btn.primary:not(.hidden):not([disabled])');
      await p.waitForSelector('.ch-feedback.good', { timeout: 8000 });
      if (r === 0) await p.screenshot({ path: `${OUT}${act}-sung.png` });
      await p.waitForTimeout(1100);
    }
    await p.waitForSelector('text=joined your collection', { timeout: 8000 });
    s = await st(p);
    log(act, { befriended: s.collection.some((c) => c.speciesId === sp), memory });
    await p.locator('#ch-body button', { hasText: /‹ Back/ }).click();
  }
  // Mic denied: no scoring, a retry, nothing left capturing.
  await p.evaluate(() => {
    clearInterval(window.__fakeMic);
    __pitchlings.ui.ensureTracker = window.__realEnsure;
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  const beforeSing = (await st(p)).stats.singMatch;
  await p.evaluate(() => __pitchlings.launch('sing-back'));
  await p.waitForSelector('#ch-body .ch-btn.primary:not(.hidden):not([disabled])', { timeout: 8000 });
  await p.click('#ch-body .ch-btn.primary:not(.hidden):not([disabled])');
  await p.waitForTimeout(1200);
  const deniedMsg = await p.textContent('#ch-body .ch-feedback');
  const retryLabel = await p.textContent('#ch-body .ch-btn.primary');
  await p.screenshot({ path: `${OUT}mic-denied.png` });
  await p.click('#ch-close');
  const afterSing = (await st(p)).stats.singMatch;
  log('mic-denied', { message: deniedMsg, retry: retryLabel, roundsUnchanged: beforeSing.rounds === afterSing.rounds, attemptsUnchanged: beforeSing.attempts === afterSing.attempts });
  await p.evaluate(() => { Math.random = window.__rnd; });

  // ---------- Theory: Chord Workshop -> Triad, Harmony Hall -> Harmony, Circle ----------
  await p.evaluate(() => __pitchlings.launch('workshop'));
  await p.waitForSelector('#theory-overlay:not(.hidden)');
  for (const op of ['lower', 'raise', 'remove']) {
    await p.locator('.ws-tile').nth(1).locator(`[aria-label^="${op}"]`).click();
    await p.waitForTimeout(250);
    const next = p.locator('#theory-body button', { hasText: 'Next:' });
    if (await next.count()) await next.first().click();
    await p.waitForTimeout(150);
  }
  s = await st(p);
  const quests = Object.keys(s.theory.quests);
  await p.click('#theory-close');
  await p.waitForTimeout(300);
  s = await st(p);
  log('workshop', { quests, triad: s.collection.some((c) => c.speciesId === 'triad'), unlocks: s.theory.unlocks });
  await p.evaluate(() => __pitchlings.launch('hall'));
  await p.waitForSelector('#theory-overlay:not(.hidden)');
  await p.click('.hall-presets button:nth-child(1)');
  await p.locator('#theory-body button', { hasText: '▶ Play progression' }).click();
  await p.waitForTimeout(4500);
  await p.click('#theory-close');
  await p.waitForTimeout(300);
  s = await st(p);
  log('hall', { progressions: s.theory.progressions, harmony: s.collection.some((c) => c.speciesId === 'harmony') });
  await p.evaluate(() => __pitchlings.launch('circle'));
  await p.waitForSelector('#theory-overlay:not(.hidden)');
  await p.locator('.cof-key', { hasText: /^A$/ }).first().click();
  await p.waitForTimeout(300);
  const cofText = (await p.textContent('#theory-body')).replace(/\s+/g, ' ');
  log('circle', { aMajorThreeSharps: /3 sharps/.test(cofText) });
  await p.click('#theory-close');

  // ---------- Garden ----------
  await p.evaluate(() => __pitchlings.launch('garden'));
  await p.waitForSelector('#settlement-view:not(.hidden)');
  const placedBefore = (await st(p)).placed.length;
  await p.click('.st-item:has-text("Flower Patch")');
  await p.$eval('.tile[data-c="3"][data-r="5"]', (t) => t.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}garden.png` });
  const placedAfter = (await st(p)).placed.length;
  await p.click('.st-back');
  await p.waitForTimeout(300);
  log('garden', { placed: placedAfter - placedBefore, backToWorld: await p.isVisible('#world-view'), settlementHidden: await p.isHidden('#settlement-view') });

  // ---------- Composer: write, perform, save ----------
  await p.evaluate(() => __pitchlings.launch('composer'));
  await p.waitForSelector('#game-overlay:not(.hidden)');
  for (const lab of ['Beat 1, do', 'Beat 2, mi', 'Beat 3, sol', 'Beat 5, la']) await p.click(`[aria-label="${lab}"]`);
  await p.locator('#game-body button', { hasText: '▶ Perform my song' }).click();
  await p.waitForTimeout(900);
  const performing = await p.$$eval('.cmp-cell.now', (c) => c.length);
  await p.screenshot({ path: `${OUT}composer-performing.png` });
  await p.waitForTimeout(4500);
  await p.fill('.cmp-name', 'Test song');
  await p.locator('#game-body button', { hasText: '💾 Save song' }).click();
  await p.waitForTimeout(300);
  s = await st(p);
  log('composer-save', { songs: s.compositions.map((c) => c.name), notes: s.compositions[0]?.melody.filter((x) => x != null).length, highlightedWhilePlaying: performing });
  await p.click('#game-close');

  // ---------- Wrong answers: hints, a lost run, practice reward only ----------
  await p.evaluate(() => __pitchlings.launch('starfall', 'starfall-intervals'));
  await p.waitForSelector('#game-overlay:not(.hidden)');
  await p.click('.mode-card[data-mode="starfall-intervals"] .mc-challenge');
  const before = await st(p);
  let firstHint = null;
  for (let r = 0; r < 5; r++) {
    await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined);
    const { answer } = await p.evaluate(() => window.__probe);
    await p.click('#game-body .play-btn');
    await p.waitForSelector('.sf-rung:not([disabled])', { timeout: 6000 });
    const wrong1 = await p.$$eval('.sf-stairs > .sf-rung', (els, a) => els.map((e, i) => ({ rung: i, on: !e.disabled })).filter((x) => x.on && x.rung !== a).map((x) => x.rung), answer);
    // If home is correct, guessing the next rung leaves ONLY home. Start
    // at the far end instead so a second genuinely wrong choice survives.
    const firstMiss = wrong1[0] > answer ? wrong1.at(-1) : wrong1[0];
    assert.notEqual(firstMiss, answer);
    await p.click(`.sf-stairs > .sf-rung:nth-child(${firstMiss + 1})`);
    if (r === 0) firstHint = await p.textContent('#game-body .ch-feedback');
    const wrong2 = await p.$$eval('.sf-stairs > .sf-rung', (els, a) => els.map((e, i) => ({ rung: i, on: !e.disabled })).filter((x) => x.on && x.rung !== a).map((x) => x.rung), answer);
    assert.ok(wrong2.length > 0, 'a second miss must be possible');
    await p.click(`.sf-stairs > .sf-rung:nth-child(${wrong2[0] + 1})`);
    await p.waitForSelector('#game-body .verdict');
    if (r === 0) await p.screenshot({ path: `${OUT}wrong-verdict.png` });
    await p.evaluate(() => { window.__probe = null; });
    await p.click('#game-body .verdict-next');
  }
  await p.waitForSelector('#game-body .results');
  assert.match(await p.textContent('#game-body .results.retry .results-line'), /^0\/5 correct/);
  const after = await st(p);
  log('lost-run', { hint: firstHint, result: await p.$eval('#game-body .results', (r) => r.className), stars: after.resources.shards - before.resources.shards, coins: after.resources.notes - before.resources.notes, newCreatures: after.collection.length - before.collection.length });
  await p.click('#game-close');

  // ---------- Duplicate: winning a befriended mode again ----------
  let dupBefore = null;
  for (let run = 0; run < 2; run++) {
  if (run === 1) dupBefore = await st(p);
  await p.evaluate(() => __pitchlings.launch('pickup', 'pickup', { start: 'challenge' }));
  await p.waitForSelector('#game-overlay:not(.hidden) .ch-rounds');
  for (let r = 0; r < 4; r++) {
    await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined);
    const { answer } = await p.evaluate(() => window.__probe);
    await p.click('#game-body .play-btn');
    await p.waitForSelector('#game-body .play-btn:has-text("Hear it again")', { timeout: 10000 });
    await p.click(`.pickup-path > .pp-stone:nth-child(${answer + 1})`);
    await p.locator('#game-body button', { hasText: 'Put the bar line here' }).click();
    await p.waitForSelector('#game-body .verdict');
    await p.evaluate(() => { window.__probe = null; });
    await p.click('#game-body .verdict-next');
  }
  await p.waitForSelector('#game-body .results');
  if (run === 0) await p.click('#game-close');
  }
  const dupAfter = await st(p);
  log('duplicate', { sameCollection: dupAfter.collection.length === dupBefore.collection.length, plays: dupAfter.games.pickup?.plays, starsGained: dupAfter.resources.shards - dupBefore.resources.shards });
  await p.click('#game-close');

  // ---------- Cancel mid-challenge; background during a timing game ----------
  const cBefore = await st(p);
  await p.evaluate(() => __pitchlings.launch('tuning-garden', 'tuning', { start: 'challenge' }));
  await p.waitForSelector('#game-overlay:not(.hidden) .ch-rounds');
  await p.waitForFunction(() => window.__probe && window.__probe.answer !== undefined);
  await p.click('#game-body .play-btn');
  await p.waitForTimeout(300);
  await p.click('#game-close');
  await p.waitForTimeout(500);
  const cAfter = await st(p);
  log('cancel', { playsUnchanged: (cBefore.games.tuning?.plays ?? 0) === (cAfter.games.tuning?.plays ?? 0), starsUnchanged: cBefore.resources.shards === cAfter.resources.shards, voices: await p.evaluate(() => __pitchlings.engine.voices.size) });
  await p.evaluate(() => __pitchlings.launch('tempo', 'tempo-keep'));
  await p.waitForSelector('#game-overlay:not(.hidden)');
  await p.click('.mode-card[data-mode="tempo-keep"] .mc-challenge');
  await p.click('#game-body .play-btn');
  await p.waitForTimeout(800);
  const voicesPlaying = await p.evaluate(() => __pitchlings.engine.voices.size);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(300);
  const bg = await p.evaluate(() => ({ overlayHidden: document.querySelector('#game-overlay').classList.contains('hidden'), voices: __pitchlings.engine.voices.size, toast: document.querySelector('#toast-area').textContent }));
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(4000);
  const lateVoices = await p.evaluate(() => __pitchlings.engine.voices.size);
  log('background', { voicesPlaying, ...bg, lateVoices, tempoPlays: (await st(p)).games['tempo-keep']?.plays ?? 0 });

  // ---------- Restart keeps everything ----------
  await p.waitForTimeout(400);
  const snap = (x) => ({ species: [...new Set(x.collection.map((c) => c.speciesId))].sort(), shards: x.resources.shards, notes: x.resources.notes, placed: x.placed.length, songs: x.compositions.length, games: Object.keys(x.games).sort().join(','), quests: Object.keys(x.theory.quests).length, unlocks: x.theory.unlocks.length, location: x.location });
  const pre = snap(await st(p));
  await start(p);
  const post = snap(await st(p));
  log('restart', { identical: JSON.stringify(pre) === JSON.stringify(post), species: post.species.length, location: post.location, cont: await p.textContent('.continue-btn') });
  // Composer load + edit after restart.
  await p.evaluate(() => __pitchlings.launch('composer'));
  await p.locator('.cmp-item button', { hasText: 'Load' }).first().click();
  const loaded = await p.getAttribute('[aria-label^="Beat 1, do"]', 'aria-pressed');
  await p.click('[aria-label^="Beat 6, re"]');
  await p.locator('#game-body button', { hasText: '💾 Save changes' }).click();
  await p.waitForTimeout(300);
  s = await st(p);
  log('composer-edit', { loaded, songs: s.compositions.length, notes: s.compositions[0].melody.filter((x) => x != null).length });
  await p.click('#game-close');

  // ---------- Backup export, invalid import, fresh-profile restore ----------
  await p.click('#btn-settings');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#set-export')]);
  const file = `${OUT}${dl.suggestedFilename()}`;
  await dl.saveAs(file);
  fs.writeFileSync(`${OUT}bad.json`, '{"app":"something-else","save":{}}');
  // The download precedes markBackedUp's locked write. Compare the complete
  // saved bytes after export, never a snapshot part-way through it.
  await p.waitForFunction(() => {
    const stamp = __pitchlings.state.settings.lastBackupAt;
    return stamp > 0 && JSON.parse(localStorage.getItem('pitchlings.save.v1')).settings.lastBackupAt === stamp;
  });
  const preImport = await p.evaluate(() => localStorage.getItem('pitchlings.save.v1'));
  await p.setInputFiles('#set-file', `${OUT}bad.json`);
  await p.waitForTimeout(300);
  const badMsg = await p.textContent('#set-restore');
  const postImport = await p.evaluate(() => localStorage.getItem('pitchlings.save.v1'));
  await p.screenshot({ path: `${OUT}settings-invalid.png` });
  log('backup-export', { file: dl.suggestedFilename(), invalidMessage: badMsg.trim(), saveUnchanged: preImport === postImport });
  await ctx.close(); // the export is already copied; no more interaction with this profile
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push('fresh: ' + e.message));
  await start(p2);
  const freshSpecies = (await st(p2)).collection.length;
  await p2.click('#btn-settings');
  await p2.setInputFiles('#set-file', file);
  await p2.waitForSelector('#set-confirm');
  const summary = await p2.textContent('#set-restore');
  await Promise.all([p2.waitForEvent('load'), p2.click('#set-confirm')]);
  await start(p2);
  const restored = snap(await st(p2));
  const exported = snap(JSON.parse(fs.readFileSync(file, 'utf8')).save);
  log('backup-restore', { freshSpecies, summary: summary.replace(/\s+/g, ' ').slice(0, 140), matches: JSON.stringify({ ...restored, location: 0 }) === JSON.stringify({ ...exported, location: 0 }), restoredSpecies: restored.species.length });
  await ctx2.close();

  // ---------- Legacy 3D-era save migrates ----------
  const ctx3 = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx3.addInitScript(() => {
    if (localStorage.getItem('pitchlings.save.v1')) return;
    localStorage.setItem('pitchlings.save.v1', JSON.stringify({
      version: 1, createdAt: 1, settings: { muted: false, vocalRange: { low: 57, high: 74 }, micCalibrated: true, noteIdMode: 'unaided' },
      resources: { shards: 321, notes: 45 }, collection: [{ uid: 'a', speciesId: 'arpeggio', rarity: 'rare', caughtAt: 5 }, { uid: 'b', speciesId: 'staccato', rarity: 'common', caughtAt: 6 }],
      inventory: { 'flower-patch': 1, crystal: 1 }, placed: [{ id: 'p1', itemId: 'flower-patch', x: 2, z: 3, rotY: 0 }, { id: 'p2', itemId: 'crystal', x: -4, z: 1, rotY: 1 }, { id: 'p3', itemId: 'retired-item', x: 1, z: 1 }],
      stats: { noteId: { attempts: 3, successes: 2, rounds: 15, correct: 12 } }, achievements: ['first-catch'], location: 'shrine-2', seenIntro: true, playTimeMs: 99999,
      theory: { key: 'G', quests: { 'maj-min': true }, unlocks: ['chord-chime'], keysVisited: ['C', 'G'], progressions: 0, chordsFound: { maj: 2 } },
    }));
  });
  const p3 = await ctx3.newPage();
  p3.on('pageerror', (e) => errors.push('legacy: ' + e.message));
  await start(p3);
  const L = await st(p3);
  await p3.screenshot({ path: `${OUT}legacy-park.png` });
  log('legacy-save', { worldNode: await p3.evaluate(() => __pitchlings.world.node), location: L.location, species: L.collection.map((c) => c.speciesId), shards: L.resources.shards, placedCells: L.placed.map((x) => x.cell || (x.stored ? 'stored' : null)), vocalRange: L.settings.vocalRange, noteIdMode: L.settings.noteIdMode, theoryKey: L.theory.key, unlocks: L.theory.unlocks, achievements: L.achievements, stats: L.stats.noteId.rounds });
  await ctx3.close();

  // ---------- Keyboard in the world + reduced motion ----------
  const ctx4 = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const p4 = await ctx4.newPage();
  p4.on('pageerror', e => errors.push('keyboard: ' + e.message));
  await start(p4);
  await p4.focus('body');
  const arrived = station => p4.waitForFunction(id => {
    const w = __pitchlings.world;
    return w.station === id && !w.moving;
  }, station, { polling: 200, timeout: 120000 });
  for (const station of ['bandstand', 'garden']) {
    await p4.keyboard.down('ArrowDown');
    try { await arrived(station); } finally { await p4.keyboard.up('ArrowDown'); }
  }
  const kStation = await p4.evaluate(() => __pitchlings.world.station);
  await p4.keyboard.press('Enter');
  await p4.waitForTimeout(500);
  await p4.waitForSelector('#settlement-view:not(.hidden)');
  const kGarden = await p4.isVisible('#settlement-view');
  await p4.click('.st-back');
  await p4.waitForTimeout(600);
  assert.equal(await p4.evaluate(() => __pitchlings.world.walkTo('note-names')), true);
  await arrived('note-names');
  await p4.focus('body');
  await p4.keyboard.press('Enter');
  await p4.waitForTimeout(500);
  await p4.waitForSelector('#challenge-overlay:not(.hidden)');
  const kOverlay = await p4.evaluate(() => [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id));
  const kFocusInside = await p4.evaluate(() => !!document.activeElement.closest('.overlay'));
  await p4.keyboard.press('Escape');
  await p4.waitForTimeout(500);
  log('keyboard-world', { walkedDownTo: kStation, enterOpensGarden: kGarden, enterOpens: kOverlay, focusInside: kFocusInside,
    escapeClosed: await p4.evaluate(() => !document.querySelector('.overlay:not(.hidden)')), stillAt: await p4.evaluate(() => __pitchlings.world.station) });
  assert.equal(kStation, 'garden');
  assert.ok(kGarden && kOverlay.includes('challenge-overlay') && kFocusInside);
  assert.ok(report['keyboard-world'].escapeClosed);
  assert.equal(report['keyboard-world'].stillAt, 'note-names');
  await ctx4.close();

  // ---------- Touch targets + overflow in the world HUD at four sizes ----------
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800], [320, 568]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
    const q = await c.newPage();
    await start(q);
    const small = [];
    const check = async (where) => {
      const r = await q.evaluate(() => [...document.querySelectorAll('button, [role=button], input[type=range]')].filter((e) => e.offsetParent && !e.closest('.hidden')).map((e) => { const b = e.getBoundingClientRect(); return { t: (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24), w: Math.round(b.width), h: Math.round(b.height), off: b.right > innerWidth + 1 || b.left < -1 }; }).filter((x) => x.w < 44 || x.h < 44 || x.off));
      for (const x of r) small.push(`${where}: ${x.t} ${x.w}x${x.h}${x.off ? ' OFFSCREEN' : ''}`);
      if (await q.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) small.push(`${where}: horizontal overflow`);
    };
    await check('world-start');
    await q.evaluate(() => __pitchlings.world.walkTo('polyrhythm'));
    await q.waitForFunction(() => __pitchlings.world.station === 'polyrhythm' && !__pitchlings.world.moving, null, { timeout: 120000 });
    await q.waitForTimeout(800);
    await check('world-station');
    await q.screenshot({ path: `${OUT}world-${w}x${h}.png` });
    log(`targets-${w}x${h}`, small);
    await c.close();
  }

  log('errors', errors);
  fs.writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
  // What each check must show (the values are printed above for a person to read too).
  const R = report;
  const checks = {
    'note-names befriended': R['note-names']?.befriended === true,
    'tap-back befriended': R['tap-back']?.befriended === true,
    'sing-back befriended': R['sing-back']?.befriended === true,
    'sing-memory befriended': R['sing-memory']?.befriended === true,
    'mic denial not scored': R['mic-denied']?.roundsUnchanged === true && R['mic-denied']?.attemptsUnchanged === true,
    'garden placed': R.garden?.placed === 1,
    'lost run gives no creature': R['lost-run']?.newCreatures === 0,
    'duplicate keeps collection': R.duplicate?.sameCollection === true,
    'cancel scores nothing': R.cancel?.playsUnchanged === true && R.cancel?.starsUnchanged === true && R.cancel?.voices === 0,
    'background stops sound': R.background?.voices === 0 && R.background?.lateVoices === 0 && R.background?.tempoPlays === 0,
    'restart identical': R.restart?.identical === true,
    'invalid backup changes nothing': R['backup-export']?.saveUnchanged === true,
    'restore matches': R['backup-restore']?.matches === true,
    'legacy save kept': R['legacy-save']?.shards === 321,
    'keyboard': R['keyboard-world']?.escapeClosed === true && R['keyboard-world']?.focusInside === true,
    'touch targets': ['390x844', '844x390', '1280x800', '320x568'].every((k) => Array.isArray(R[`targets-${k}`]) && R[`targets-${k}`].length === 0),
    'no page errors': Array.isArray(R.errors) && R.errors.length === 0,
  };
  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  console.log(failed.length ? `FAILED ${failed.join(' | ')}` : `ALL PASSED (${Object.keys(checks).length} checks)`);
  await b.close();
  if (failed.length) process.exitCode = 1;
})();
