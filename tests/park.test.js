// The music park: finite catalogue, location migration, once-only awards,
// theory-goal creatures, and backup export/import validation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZONES, ACTIVITIES, allModes, validateCatalog, zoneForLocation, activityForCreature, activitiesInZone } from '../src/park/catalog.js';
import { CREATURES, creatureById } from '../src/game/data/creatures.js';
import { recordRun, recordPractice, checkTheoryCreatures, modeStats, sanitizeCompositions, sanitizeGames } from '../src/park/progress.js';
import { makeBackup, parseBackup, restoreBackup, BEFORE_RESTORE_KEY } from '../src/park/backup.js';
import { defaultState, migrate, memoryBackend, SAVE_KEY, loadState } from '../src/core/storage.js';
import { chunkyCreature, zoneLandmark, propSvg } from '../src/art/chunky.js';

test('catalogue is valid: unique ids, known zones and creatures, teaching lines', () => {
  assert.deepEqual(validateCatalog(CREATURES.map((c) => c.id)), []);
});

test('the six requested groupings exist and each has activities', () => {
  assert.deepEqual(ZONES.map((z) => z.name), ['Pitch Grove', 'Rhythm Valley', 'Harmony Highlands', 'Scale Caverns', 'Composition Kingdom', 'Home Settlement']);
  for (const z of ZONES) assert.ok(activitiesInZone(z.id).length >= 1, z.id);
});

test('all seven original activities and the named games are in the park', () => {
  const titles = ACTIVITIES.map((a) => a.title);
  for (const t of ['Note Names', 'Rhythm Tap-Back', 'Sing It Back', 'Memory Stone', 'Chord Workshop', 'Harmony Hall', 'Circle of Fifths',
    'Starfall Landing', 'Chorus of Echoes', 'Tuning Garden', 'Tempo Track', 'Meter March', 'Creature Composer']) {
    assert.ok(titles.includes(t), t);
  }
});

test('every creature is hosted by exactly one mode', () => {
  const hosts = allModes().filter((m) => m.creature).map((m) => m.creature);
  assert.equal(new Set(hosts).size, hosts.length, 'no creature hosted twice');
  for (const c of CREATURES) assert.ok(activityForCreature(c.id), c.id);
});

test('old locations migrate to zones; zone ids pass through; junk goes home', () => {
  assert.equal(zoneForLocation('arpeggio'), 'pitch-grove');
  assert.equal(zoneForLocation('staccato'), 'rhythm-valley');
  assert.equal(zoneForLocation('observatory'), 'harmony-highlands');
  assert.equal(zoneForLocation('shrine-1'), 'rhythm-valley'); // 3D-era stop -> staccato
  assert.equal(zoneForLocation('plaza'), 'settlement');
  assert.equal(zoneForLocation('scale-caverns'), 'scale-caverns');
  assert.equal(zoneForLocation('settlement'), 'settlement');
  assert.equal(zoneForLocation('nonsense'), 'settlement');
  assert.equal(zoneForLocation(undefined), 'settlement');
});

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('recordRun: success befriends once, repeats never duplicate, same run never double-awards', () => {
  const s = defaultState();
  const a1 = recordRun(s, { modeId: 'starfall-intervals', creatureId: 'octave', runId: 'r1', rounds: 5, correct: 5 }, seq([0.5]));
  assert.equal(a1.creature, 'octave');
  assert.equal(s.collection.length, 1);
  const shards = s.resources.shards;
  assert.equal(recordRun(s, { modeId: 'starfall-intervals', creatureId: 'octave', runId: 'r1', rounds: 5, correct: 5 }), null, 'same run ignored');
  assert.equal(s.resources.shards, shards);
  const a2 = recordRun(s, { modeId: 'starfall-intervals', creatureId: 'octave', runId: 'r2', rounds: 5, correct: 4 });
  assert.equal(a2.creature, null, 'already befriended');
  assert.equal(s.collection.length, 1);
  assert.ok(a2.shards > 0);
  assert.equal(modeStats(s, 'starfall-intervals').plays, 2);
  assert.equal(modeStats(s, 'starfall-intervals').best, 1);
});

test('recordRun: failure gives practice stars only; hinted wins count half for performance', () => {
  const s = defaultState();
  const fail = recordRun(s, { modeId: 'tuning', creatureId: 'chromatic', runId: 'x', rounds: 4, correct: 2 });
  assert.equal(fail.success, false);
  assert.equal(fail.creature, null);
  assert.deepEqual([fail.shards, fail.notes], [2, 1]);
  const hinted = recordRun(s, { modeId: 'tuning', creatureId: 'chromatic', runId: 'y', rounds: 4, correct: 4, assisted: 4 }, seq([0.9]));
  assert.equal(hinted.success, true);
  assert.equal(hinted.performance, 0.5);
  assert.equal(modeStats(s, 'tuning').assisted, 4);
});

test('practice is counted separately and never awards', () => {
  const s = defaultState();
  recordPractice(s, 'meter-accents');
  recordPractice(s, 'meter-accents');
  assert.equal(modeStats(s, 'meter-accents').practiceRounds, 2);
  assert.equal(modeStats(s, 'meter-accents').plays, 0);
  assert.equal(s.resources.shards, 0);
});

test('theory goals befriend Triad and Harmony once', () => {
  const s = defaultState();
  assert.deepEqual(checkTheoryCreatures(s), []);
  s.theory.quests = { a: true, b: true, c: true };
  s.theory.progressions = 1;
  assert.deepEqual(checkTheoryCreatures(s).sort(), ['harmony', 'triad']);
  assert.deepEqual(checkTheoryCreatures(s), []);
  assert.equal(s.collection.length, 2);
});

test('save migration keeps park progress and drops damaged entries', () => {
  const s = defaultState();
  s.games = { 'tempo-keep': { plays: 2, wins: 1, best: 0.75, rounds: 8, correct: 6, assisted: 1, practiceRounds: 3, lastRunId: 'r9' }, '__proto__': { plays: 9 }, bad: 'x' };
  s.compositions = [{ id: 'song1', name: '<b>Hi</b>', melody: [0, null, 9, 3], chords: ['I', 'V', 'nope'], bpm: 999, voices: ['arpeggio'] }, { id: 'song1', melody: [1] }, 'junk'];
  s.park = { lastActivity: 'starfall', lastMode: 'starfall-tritone' };
  const m = migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(Object.keys(m.games), ['tempo-keep']);
  assert.equal(m.games['tempo-keep'].best, 0.75);
  assert.equal(m.compositions.length, 1);
  assert.deepEqual(m.compositions[0].melody, [0, null, null, 3]);
  assert.deepEqual(m.compositions[0].chords, ['I', 'V', 'I']);
  assert.equal(m.compositions[0].bpm, 160);
  assert.equal(m.compositions[0].name, 'bHi/b');
  assert.deepEqual(m.park, { lastActivity: 'starfall', lastMode: 'starfall-tritone' });
  assert.deepEqual(sanitizeGames(null), {});
  assert.deepEqual(sanitizeCompositions('x'), []);
});

test('older saves without park fields load with every protected field intact', () => {
  const old = defaultState();
  delete old.games; delete old.park; delete old.compositions;
  old.collection = [{ uid: 'c1', speciesId: 'arpeggio', rarity: 'rare', caughtAt: 1 }];
  old.resources = { shards: 40, notes: 9 };
  old.inventory = { 'flower-patch': 1 };
  old.placed = [{ id: 'p1', itemId: 'flower-patch', cell: [2, 3] }];
  old.theory.unlocks = ['chord-chime'];
  old.achievements = ['first-catch'];
  old.settings.vocalRange = { low: 55, high: 72 };
  old.location = 'shrine-3';
  const store = memoryBackend();
  store.setItem(SAVE_KEY, JSON.stringify(old));
  const m = loadState(store);
  assert.deepEqual(m.collection.map((c) => c.speciesId), ['arpeggio']);
  assert.deepEqual(m.resources, { shards: 40, notes: 9 });
  assert.deepEqual(m.inventory, { 'flower-patch': 1 });
  assert.deepEqual(m.placed[0].cell, [2, 3]);
  assert.deepEqual(m.theory.unlocks, ['chord-chime']);
  assert.deepEqual(m.achievements, ['first-catch']);
  assert.deepEqual(m.settings.vocalRange, { low: 55, high: 72 });
  assert.deepEqual(m.games, {});
  assert.deepEqual(m.compositions, []);
  assert.equal(zoneForLocation(m.location), 'pitch-grove'); // shrine-3 was Fermata's
});

test('backup round-trips; invalid imports are rejected with a reason', () => {
  const s = defaultState();
  s.collection = [{ uid: 'c1', speciesId: 'tempo', rarity: 'common', caughtAt: 5 }];
  s.resources.shards = 77;
  const text = makeBackup(s, new Date('2026-11-11T10:00:00Z'));
  const res = parseBackup(text);
  assert.equal(res.ok, true);
  assert.equal(res.state.resources.shards, 77);
  assert.match(res.summary, /1 creature friend/);
  for (const bad of ['', 'hello', '{}', '{"app":"other","save":{}}', '{"app":"pitchlings","save":{}}', '{"app":"pitchlings","format":99,"save":{}}', '[1,2]']) {
    const r = parseBackup(bad);
    assert.equal(r.ok, false, bad);
    assert.ok(r.error.length > 5);
  }
});

test('restore keeps a copy of the replaced save; a failing store reports failure', () => {
  const store = memoryBackend();
  store.setItem(SAVE_KEY, '{"version":1,"old":true}');
  const next = defaultState();
  next.resources.shards = 5;
  assert.equal(restoreBackup(store, next), true);
  assert.equal(store.getItem(BEFORE_RESTORE_KEY), '{"version":1,"old":true}');
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)).resources.shards, 5);
  const broken = { getItem: () => '{"keep":1}', setItem: () => { throw new Error('quota'); } };
  assert.equal(restoreBackup(broken, next), false);
});

test('chunky art: every creature draws awake and asleep with its prop; landmarks for every zone', () => {
  for (const c of CREATURES) {
    const awake = chunkyCreature(c);
    assert.match(awake, new RegExp(`class="chunky ck-${c.id} awake`));
    assert.match(awake, /aria-label=/);
    assert.match(awake, /class="ck-prop"/);
    assert.doesNotMatch(awake, /<filter/, 'no SVG filters (iOS cost)');
    assert.match(chunkyCreature(c, { mood: 'asleep' }), /ck-zzz/);
  }
  for (const z of ZONES) assert.match(zoneLandmark(z.id), new RegExp(`lm-${z.id}`));
  assert.ok(propSvg('fermata').length > 20);
  assert.match(chunkyCreature(creatureById('octave'), { celebrate: true }), /ck-burst/);
});

test('the walkable world position is saved, sanitised, and absent in older saves', () => {
  const s = defaultState();
  s.world = { node: 'st-pickup' };
  assert.equal(migrate(JSON.parse(JSON.stringify(s))).world.node, 'st-pickup');
  assert.equal(migrate({ ...JSON.parse(JSON.stringify(s)), world: { node: '<script>' } }).world.node, null);
  const old = JSON.parse(JSON.stringify(defaultState()));
  delete old.world;
  assert.equal(migrate(old).world.node, null);
});

test('stars: one per challenge won, up to three per mode; none for theory, composing or the garden', async () => {
  const { activityStars, modeStars, starText } = await import('../src/park/progress.js');
  const { ACTIVITIES } = await import('../src/park/catalog.js');
  const s = defaultState();
  const starfall = ACTIVITIES.find((a) => a.id === 'starfall');
  assert.deepEqual(activityStars(s, starfall), { earned: 0, total: 6, per: [0, 0] });
  s.games = { 'starfall-intervals': { plays: 5, wins: 5, best: 1, rounds: 0, correct: 0, assisted: 0, practiceRounds: 0 }, 'starfall-tritone': { plays: 1, wins: 1, best: 1, rounds: 0, correct: 0, assisted: 0, practiceRounds: 0 } };
  assert.deepEqual(activityStars(s, starfall), { earned: 4, total: 6, per: [3, 1] });
  const names = ACTIVITIES.find((a) => a.id === 'note-names');
  s.stats = { noteId: { attempts: 4, successes: 2 } };
  assert.deepEqual(activityStars(s, names, () => 'noteId'), { earned: 2, total: 3, per: [2] });
  for (const id of ['workshop', 'composer', 'garden']) assert.equal(activityStars(s, ACTIVITIES.find((a) => a.id === id)), null, id);
  assert.equal(modeStars({ games: { x: { wins: 'junk' } } }, { id: 'x' }), 0);
  assert.equal(starText(1), '⭐☆☆');
  // Every game and challenge station can earn stars.
  for (const a of ACTIVITIES.filter((x) => x.engine === 'game' || x.engine === 'challenge')) assert.ok(activityStars(defaultState(), a, () => 'noteId')?.total >= 3, a.id);
});

test('mixed jam: draws from games you have won, varies them, pays once, keeps your best', async () => {
  const P = await import('../src/park/progress.js');
  const { allModes } = await import('../src/park/catalog.js');
  const s = defaultState();
  assert.equal(P.jamModes(s, allModes()).length, 0, 'nothing won, no jam');
  const win = (id) => { s.games[id] = { ...P.freshModeStats(), plays: 1, wins: 1 }; };
  ['starfall-intervals', 'starfall-tritone', 'tempo-keep', 'pickup'].forEach(win);
  s.games['meter-accents'] = { ...P.freshModeStats(), plays: 3, wins: 0 }; // played but never won
  const pool = P.jamModes(s, allModes());
  assert.deepEqual(pool.map((m) => m.id).sort(), ['pickup', 'starfall-intervals', 'starfall-tritone', 'tempo-keep']);
  assert.ok(pool.every((m) => m.engine === 'game'), 'no composing, theory or original challenges');
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 20; k++) {
    const rounds = P.pickJamRounds(pool, rng);
    assert.equal(rounds.length, P.JAM_ROUNDS);
    assert.equal(new Set(rounds.slice(0, 3).map((m) => m.game)).size, 3, 'the first rounds come from different games');
    for (let i = 1; i < rounds.length; i++) assert.notEqual(rounds[i].id, rounds[i - 1].id, 'never the same mode twice in a row');
  }
  assert.equal(P.pickJamRounds([pool[0]], rng).length, P.JAM_ROUNDS, 'a single mode still fills a jam');
  assert.deepEqual(P.pickJamRounds([], rng), []);
  // Paying out: once per jam, more for doing it on your own; never touches stars or creatures.
  const before = { shards: s.resources.shards, notes: s.resources.notes, coll: s.collection.length, wins: s.games.pickup.wins };
  const a = P.recordJam(s, { runId: 'j1', rounds: 5, correct: 5, assisted: 0 });
  assert.deepEqual([a.shards, a.notes, a.best], [13, 5, 5]);
  assert.equal(P.recordJam(s, { runId: 'j1', rounds: 5, correct: 5 }), null, 'the same jam pays once');
  const b = P.recordJam(s, { runId: 'j2', rounds: 5, correct: 3, assisted: 1 });
  assert.deepEqual([b.shards, b.notes, b.best], [6, 3, 5]);
  assert.equal(s.resources.shards - before.shards, 19);
  assert.equal(s.collection.length, before.coll);
  assert.equal(s.games.pickup.wins, before.wins);
  assert.deepEqual(P.sanitizeJam({ plays: -1, best: 99, lastRunId: 7 }), { plays: 0, best: 5, lastRunId: null });
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))).jam, { plays: 2, best: 5, lastRunId: 'j2' });
  const old = JSON.parse(JSON.stringify(defaultState())); delete old.jam;
  assert.deepEqual(migrate(old).jam, { plays: 0, best: 0, lastRunId: null });
});
