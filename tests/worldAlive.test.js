// The living world: the first-time guide, the walking companion, world sound
// on its own channel, read-aloud text, and the new save fields.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTORIAL, routePoints, lengthOf, pointAt, progressAlong, guideTarget, GUIDE_LEAD, createTrail, companionFor, firstSentence,
} from '../src/world/follow.js';
import { NODES, nodeById, neighbours, unitDir, route } from '../src/world/paths.js';
import { octantFor, OCTANT_NAMES, REGIONS } from '../src/world/scene.js';
import { createWorldAudio } from '../src/world/worldAudio.js';
import { ZONES, ACTIVITIES, activityById } from '../src/park/catalog.js';
import { creatureById, CREATURES } from '../src/game/data/creatures.js';
import { playCreatureDemo } from '../src/park/demos.js';
import { speakable, createSpeech } from '../src/ui/speech.js';
import { defaultState, migrate } from '../src/core/storage.js';
import { AudioEngine } from '../src/audio/engine.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('the guide leads to a real, easy first activity that needs no microphone', () => {
  const n = nodeById(TUTORIAL.node);
  assert.equal(n.kind, 'station');
  assert.equal(n.activity, TUTORIAL.activity);
  const a = activityById(TUTORIAL.activity);
  const mode = a.modes.find((m) => m.id === TUTORIAL.mode);
  assert.ok(mode, 'the guided mode exists');
  assert.equal(mode.creature, TUTORIAL.creature);
  assert.ok(creatureById(TUTORIAL.creature));
  assert.ok(!mode.mic && !a.mic, 'a first win must not depend on microphone permission');
  assert.ok(TUTORIAL.gift > 0 && TUTORIAL.gift <= 20);
  const r = route('plaza', TUTORIAL.node);
  assert.ok(r && r.length < 40, 'a short walk from the plaza');
});

test('station cards show one clean sentence about each activity', () => {
  assert.equal(firstSentence('Hear a note and name it. Then more.'), 'Hear a note and name it.');
  assert.equal(firstSentence('Build scales from whole and half steps.'), 'Build scales from whole and half steps.');
  assert.equal(firstSentence('No full stop'), 'No full stop.');
  for (const a of ACTIVITIES) {
    const line = firstSentence(a.teaches);
    assert.ok(line.length > 12 && /[^.]\.$/.test(line), `${a.id}: "${line}"`);
  }
});

test('route geometry: points follow the paths and distances add up', () => {
  const pts = routePoints('plaza', TUTORIAL.node);
  assert.deepEqual(pts[0], { x: 0, z: 0 });
  assert.deepEqual(pts.at(-1), { x: nodeById(TUTORIAL.node).x, z: nodeById(TUTORIAL.node).z });
  assert.ok(near(lengthOf(pts), route('plaza', TUTORIAL.node).length, 1e-6));
  assert.deepEqual(routePoints('plaza', 'nowhere'), []);
  const line = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];
  assert.equal(lengthOf(line), 20);
  const mid = pointAt(line, 5);
  assert.ok(near(mid.x, 5) && near(mid.z, 0) && near(mid.dx, 1) && near(mid.dz, 0));
  const corner = pointAt(line, 15);
  assert.ok(near(corner.x, 10) && near(corner.z, 5) && near(corner.dz, 1));
  const end = pointAt(line, 999);
  assert.ok(near(end.x, 10) && near(end.z, 10), 'clamped to the end');
  const start = pointAt(line, -3);
  assert.ok(near(start.x, 0) && near(start.z, 0), 'clamped to the start');
  const pr = progressAlong(line, { x: 10.5, z: 4 });
  assert.ok(near(pr.s, 14) && near(pr.off, 0.5));
});

test('the guide stays a few steps ahead, waits when you wander, and never walks backwards', () => {
  const line = [{ x: 0, z: 0 }, { x: 20, z: 0 }];
  let g = guideTarget(line, { x: 0, z: 0 });
  assert.equal(g.onRoute, true);
  assert.ok(near(g.target, GUIDE_LEAD));
  assert.equal(g.arrived, false);
  g = guideTarget(line, { x: 8, z: 0.3 }, g.good);
  assert.ok(near(g.target, 8 + GUIDE_LEAD));
  // The player turns back: the guide holds its ground.
  const back = guideTarget(line, { x: 3, z: 0 }, g.good);
  assert.ok(near(back.target, 8 + GUIDE_LEAD));
  // The player leaves the route: the guide waits where they left it.
  const off = guideTarget(line, { x: 9, z: 6 }, g.good);
  assert.equal(off.onRoute, false);
  assert.ok(near(off.target, 8 + GUIDE_LEAD));
  assert.equal(off.arrived, false);
  // Near the end the guide stops at the end, and arrival is reported.
  const end = guideTarget(line, { x: 19.7, z: 0 }, g.good);
  assert.equal(end.target, 20);
  assert.equal(end.arrived, true);
});

test('the companion trail follows corners and stays a fixed distance behind', () => {
  const trail = createTrail(8);
  assert.equal(trail.behind(1), null);
  for (let x = 0; x <= 5; x += 0.25) trail.push({ x, z: 0 });
  for (let z = 0.25; z <= 2; z += 0.25) trail.push({ x: 5, z });
  const b = trail.behind(1.5);
  assert.ok(near(b.x, 5) && near(b.z, 0.5), 'still on the second leg');
  const c = trail.behind(3);
  assert.ok(near(c.x, 4) && near(c.z, 0), 'round the corner, not across it');
  assert.ok(trail.length <= 8 + 0.3);
  for (let z = 2.25; z <= 30; z += 0.25) trail.push({ x: 5, z });
  assert.ok(trail.length <= 8 + 0.3, 'old breadcrumbs are dropped');
  const far = trail.behind(100);
  assert.ok(far && Number.isFinite(far.x), 'clamped to the oldest breadcrumb');
  trail.push({ x: 5, z: 30.01 });
  const before = trail.length;
  trail.push({ x: 5, z: 30.02 });
  assert.equal(trail.length, before, 'tiny moves add nothing');
  trail.reset({ x: 1, z: 1 });
  assert.equal(trail.length, 0);
});

test('who walks with you: your choice if still a friend, else the newest friend', () => {
  assert.equal(companionFor([], null), null);
  const col = [{ speciesId: 'pentatonic', caughtAt: 5 }, { speciesId: 'octave', caughtAt: 9 }, { speciesId: 'tempo', caughtAt: 2 }];
  assert.equal(companionFor(col, null), 'octave');
  assert.equal(companionFor(col, 'tempo'), 'tempo');
  assert.equal(companionFor(col, 'someone-else'), 'octave');
  assert.equal(companionFor([{ speciesId: 'a' }, { speciesId: 'b' }], null), 'b', 'older saves without times: the last one');
  assert.equal(companionFor([null, { nope: 1 }], 'x'), null);
});

test('direction buttons: every exit has its own screen edge', () => {
  for (const n of NODES) {
    const dirs = neighbours(n.id).map((to) => OCTANT_NAMES[octantFor(unitDir(n.id, to))]);
    assert.equal(new Set(dirs).size, dirs.length, `${n.id}: two exits share a direction (${dirs})`);
    // Phone landscape puts east/west on the top row beside north-east/north-west.
    assert.ok(!(dirs.includes('e') && dirs.includes('ne')), `${n.id}: e + ne`);
    assert.ok(!(dirs.includes('w') && dirs.includes('nw')), `${n.id}: w + nw`);
    assert.ok(!(dirs.includes('s') && (dirs.includes('se') || dirs.includes('sw'))), `${n.id}: s beside se/sw`);
  }
  assert.equal(octantFor({ x: 0, z: -1 }), 0);
  assert.equal(OCTANT_NAMES[octantFor({ x: 1, z: 0 })], 'e');
  assert.equal(OCTANT_NAMES[octantFor({ x: 0, z: 1 })], 's');
  assert.equal(OCTANT_NAMES[octantFor({ x: -1, z: 0 })], 'w');
});

test('every grouping has its own region of the island', () => {
  assert.deepEqual(REGIONS.map((r) => r.zone).sort(), ZONES.map((z) => z.id).sort());
  assert.equal(new Set(REGIONS.map((r) => r.ground)).size, REGIONS.length, 'each ground colour is different');
  for (const n of NODES.filter((x) => x.kind === 'station')) {
    const r = REGIONS.find((x) => x.zone === n.zone);
    assert.ok(Math.hypot(n.x - r.x, n.z - r.z) <= r.r + 1, `${n.id} stands in its own region`);
  }
});

// ---------------- world sound ----------------
function mockContext() {
  const param = () => ({ value: 0, targets: [], cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; this.targets.push(v); } });
  const made = [];
  let ctx = null; // real audio nodes know their context; the world channel checks it
  const node = (kind) => {
    const n = { kind, context: ctx, gain: param(), frequency: param(), Q: param(), to: [], connect(to) { this.to.push(to); return to; }, disconnect() {} };
    made.push(n);
    return n;
  };
  const source = (kind) => () => { const s = { ...node(kind), start() { this.started = true; }, stop() {} }; made[made.length - 1] = s; return s; };
  ctx = {
    made, state: 'running', currentTime: 10, sampleRate: 8000,
    createGain: () => node('gain'), createBiquadFilter: () => node('filter'),
    createOscillator: source('osc'), createBufferSource: source('buffer'),
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; },
    async resume() {},
  };
  ctx.destination = node('destination');
  return ctx;
}
function engineWithMock() {
  const engine = new AudioEngine();
  engine.ctx = mockContext();
  engine.master = engine.ctx.createGain();
  return engine;
}
const reaches = (n, target, seen = new Set()) => n === target || (!seen.has(n) && (seen.add(n), n.to.some((x) => reaches(x, target, seen))));

test('withDestination routes sound to another output and always restores the main one', () => {
  const engine = engineWithMock();
  const bus = engine.ctx.createGain();
  engine.withDestination(bus, () => engine.playNote(60, { instrument: 'bell' }));
  const voiceA = [...engine.voices.keys()].at(-1);
  assert.ok(voiceA.to.includes(bus) && !voiceA.to.includes(engine.master));
  engine.playNote(62, { instrument: 'bell' });
  const voiceB = [...engine.voices.keys()].at(-1);
  assert.ok(voiceB.to.includes(engine.master) && !voiceB.to.includes(bus));
  assert.throws(() => engine.withDestination(bus, () => { throw new Error('boom'); }));
  assert.equal(engine.dest, null, 'restored even after an error');
  engine.stopAll();
  assert.equal(engine.voices.size, 0, 'world voices are silenced with everything else');
});

test('world sound lives on its own channel that is silent whenever the world is not in front', () => {
  const engine = engineWithMock();
  let r = 0.5;
  const audio = createWorldAudio(engine, { rng: () => r });
  const def = creatureById('pentatonic');
  // Nothing sounds before the world is active.
  const madeBefore = engine.ctx.made.length;
  audio.update(false, 0);
  const bus = engine.ctx.made.slice(madeBefore).find((n) => n.kind === 'gain' && n.to.includes(engine.master));
  assert.ok(bus, 'the world has its own channel into the main output');
  assert.equal(audio.active, false);
  assert.equal(audio.busGain, 0);
  assert.equal(audio.motif(def, 0.5, 1000), false);
  const before = engine.voices.size;
  audio.footstep(true);
  assert.equal(engine.voices.size, before);
  // Active: the channel opens; a creature's tune plays into the channel, not the main output.
  audio.update(true, 1000);
  assert.equal(audio.active, true);
  assert.equal(audio.busGain, 1);
  assert.equal(audio.motif(def, 0.5, 2000), true);
  const voices = [...engine.voices.keys()];
  assert.ok(voices.length > 0);
  assert.ok(voices.every((v) => v.to.includes(bus) && !v.to.includes(engine.master)), 'tunes go through the world channel');
  // The same creature does not repeat straight away.
  assert.equal(audio.motif(def, 0.5, 9000), false);
  assert.equal(audio.motif(def, 0.5, 2000 + 14001), true);
  // A panel opens: the channel shuts, and nothing new starts.
  audio.update(false, 20000);
  assert.equal(audio.busGain, 0);
  assert.equal(audio.motif(creatureById('octave'), 0.5, 40000), false);
  // The bed is noise through a filter: it never reaches the output except through the channel.
  const bed = engine.ctx.made.find((n) => n.kind === 'buffer' && n.started);
  assert.ok(bed && reaches(bed, bus) && !bed.to.includes(engine.master));
});

test('world tunes move to a different key each time (no fixed reference pitch)', () => {
  const seen = new Set();
  for (const roll of [0, 0.2, 0.5, 0.8, 0.99]) {
    const engine = engineWithMock();
    const played = [];
    const real = engine.playNote.bind(engine);
    engine.playNote = (midi, o) => { played.push(midi); return real(midi, o); };
    const audio = createWorldAudio(engine, { rng: () => roll });
    audio.update(true, 0);
    audio.motif(creatureById('pentatonic'), 0.5, 100);
    assert.ok(played.length > 0);
    seen.add(played[0]);
  }
  assert.ok(seen.size >= 4, `expected different keys, got ${[...seen]}`);
});

test('every creature tune can be moved to another key in full (no part stays at its written pitch)', () => {
  for (const def of CREATURES) {
    const run = (opts) => {
      const engine = engineWithMock();
      const notes = [];
      const real = engine.playNote.bind(engine);
      engine.playNote = (midi, o) => { notes.push(midi); return real(midi, o); };
      const tones = [];
      engine.startTone = (...a) => { tones.push(a); return { stop() {}, setFreq() {}, setGain() {} }; };
      playCreatureDemo(engine, def, opts);
      return { notes, tones };
    };
    const plain = run({ stop: false });
    const moved = run({ stop: false, transpose: 3, gain: 0.4 });
    assert.equal(moved.notes.length, plain.notes.length, def.id);
    assert.deepEqual(moved.notes, plain.notes.map((n) => n + 3), `${def.id}: every note moves with the key`);
    assert.equal(moved.tones.length, 0, `${def.id}: no continuous tone escapes the key change`);
  }
});

// ---------------- read-aloud ----------------
test('read-aloud text drops pictures and spells out musical signs', () => {
  assert.equal(speakable('🔔 <b>Chorus</b> of Echoes'), 'Chorus of Echoes');
  assert.equal(speakable('F♯ and B♭'), 'F sharp and B flat');
  assert.equal(speakable('C → G'), 'C to G');
  assert.equal(speakable('Tap ▶ Play · 90 BPM'), 'Tap Play 90 beats per minute');
  assert.equal(speakable('  spaced   out  .'), 'spaced out.');
  assert.equal(speakable(null), '');
  assert.equal(speakable('⭐🎵'), '');
});

test('read-aloud speaks only when switched on, never repeats itself at once, and can be cancelled', () => {
  const said = [];
  let cancels = 0;
  const synth = { speak(u) { said.push(u.text); }, cancel() { cancels++; } };
  class Utterance { constructor(text) { this.text = text; } }
  let on = false;
  const speech = createSpeech({ isOn: () => on, synth, Utterance });
  assert.equal(speech.supported, true);
  assert.equal(speech.speak('Hello there'), false, 'off by default');
  assert.equal(speech.speak('Hello there', { force: true }), true);
  on = true;
  assert.equal(speech.speak('🔔 Echo the call'), true);
  assert.equal(speech.speak('🔔 Echo the call'), false, 'not twice in a row');
  assert.equal(speech.speak('⭐'), false, 'nothing to say');
  assert.deepEqual(said, ['Hello there', 'Echo the call']);
  const c = cancels;
  speech.cancel();
  assert.equal(cancels, c + 1);
  // No speech engine on this device: quietly does nothing.
  const none = createSpeech({ isOn: () => true, synth: undefined, Utterance: undefined });
  assert.equal(none.supported, false);
  assert.equal(none.speak('Hello'), false);
  assert.doesNotThrow(() => none.cancel());
});

// ---------------- saves ----------------
test('new save fields default safely, survive a round trip, and reject junk', () => {
  const s = defaultState();
  assert.deepEqual(s.world, { node: null, greeted: false, gift: false, companion: null });
  assert.equal(s.settings.readAloud, false);
  s.world = { node: 'st-chorus', greeted: true, gift: true, companion: 'pentatonic' };
  s.settings.readAloud = true;
  const back = migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.world, { node: 'st-chorus', greeted: true, gift: true, companion: 'pentatonic' });
  assert.equal(back.settings.readAloud, true);
  const junk = migrate({ ...JSON.parse(JSON.stringify(defaultState())), world: { node: 7, greeted: 'yes', gift: 1, companion: '<img>' }, settings: { readAloud: 'on' } });
  assert.deepEqual(junk.world, { node: null, greeted: false, gift: false, companion: null });
  assert.equal(junk.settings.readAloud, false);
  // A save from before the walkable world keeps everything else and gains the defaults.
  const old = JSON.parse(JSON.stringify(defaultState()));
  delete old.world; delete old.settings.readAloud;
  old.stars = 42;
  const up = migrate(old);
  assert.equal(up.stars, 42);
  assert.deepEqual(up.world, { node: null, greeted: false, gift: false, companion: null });
});

test('the saved tap timing is clamped to what a device could really have', () => {
  const s = JSON.parse(JSON.stringify(defaultState()));
  for (const [given, kept] of [[220, 220], [99999, 400], [-500, -80], ['x', 0], [12.6, 13]]) {
    s.settings.inputLatencyMs = given;
    assert.equal(migrate(JSON.parse(JSON.stringify(s))).settings.inputLatencyMs, kept);
  }
});

// ---------------- the Bandstand ----------------
test('a concert plays on the world channel, a little at a time, and stops at once', async () => {
  const { songEvents, songLength } = await import('../src/park/songs.js');
  const engine = engineWithMock();
  const audio = createWorldAudio(engine, { rng: () => 0.5 });
  const song = { melody: [0, 2, 4, 5, 7, 9, 11, 12, 0, null, null, null, null, null, null, null], chords: ['I', 'IV', 'V', 'I'], bpm: 120, voices: ['pentatonic', 'tonic'] };
  audio.update(false, 0);
  assert.equal(audio.concert(songEvents(song)), null, 'no concert while a panel covers the world');
  audio.update(true, 1000);
  const c = audio.concert(songEvents(song), { length: songLength(song) });
  assert.ok(c);
  const fired = c.tick();
  assert.ok(fired.length > 0 && fired.length < 6, `only the first moments are scheduled (${fired.length})`);
  assert.ok([...engine.voices.keys()].every((v) => reaches(v, engine.master) && !v.to.includes(engine.master)), 'through the world channel');
  engine.ctx.currentTime += 1;
  const more = c.tick();
  assert.ok(more.length > 0 && more.every((e) => e.t > fired.at(-1).t - 1e-9));
  // A long gap (the page was busy): what is overdue is skipped, not played in a heap.
  engine.ctx.currentTime += 2;
  const late = c.tick();
  assert.ok(late.every((e) => e.t > 2.5), 'overdue sounds skipped');
  c.stop();
  assert.equal(c.done, true);
  engine.ctx.currentTime += 1;
  assert.deepEqual(c.tick(), [], 'nothing after stop');
});
