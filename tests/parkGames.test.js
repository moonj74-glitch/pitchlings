// Park game rules (pure): timing, intervals, tuning, echoes, counterpoint,
// tempo, meter, pickups, harmony, scales, modes, dynamics and articulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/park/games/logic.js';
import { buildNotation } from '../src/game/notation.js';
import { GAMES } from '../src/park/games/index.js';
import { allModes } from '../src/park/catalog.js';
import { noteName } from '../src/core/theory.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('every game mode in the catalogue has a registered engine with rounds and instructions', () => {
  for (const m of allModes().filter((x) => x.engine === 'game')) {
    const g = GAMES[m.game];
    assert.ok(g, `engine for ${m.id}`);
    assert.ok(g.rounds >= 3 && g.rounds <= 6, `${m.id} rounds`);
    assert.ok(g.how(m.variant).length > 20, `${m.id} explains how to play`);
    assert.equal(typeof g.round, 'function');
  }
});

test('every mode card says what you do in one short line', () => {
  for (const m of allModes().filter((x) => x.engine === 'game')) {
    const words = GAMES[m.game].how(m.variant).trim().split(/\s+/).length;
    assert.ok(words <= 12, `${m.id}: ${words} words on its card`);
  }
});

// A stage that records what a game puts on screen, enough to read its
// instruction line without a browser.
function fakeDom() {
  const made = [];
  const node = (tag) => {
    const n = {
      tag, className: '', innerHTML: '', textContent: '', children: [], style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild(c) { this.children.push(c); return c; }, append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); },
      setAttribute() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}, getContext: () => null,
      get firstElementChild() { return this.children[0] ?? null; }, get offsetLeft() { return 0; }, get offsetTop() { return 0; }, get offsetWidth() { return 40; }, get offsetHeight() { return 40; },
    };
    made.push(n);
    return n;
  };
  return { made, document: { createElement: node, createElementNS: (_, t) => node(t), querySelector: () => null, body: node('body') } };
}

test('every game round opens with one short instruction (the detail folds away)', async () => {
  const saved = globalThis.document;
  const longest = [];
  try {
    for (const m of allModes().filter((x) => x.engine === 'game')) {
      for (const [level, practice] of [[1, true], [3, false]]) {
        const dom = fakeDom();
        globalThis.document = dom.document;
        const stage = dom.document.createElement('div');
        const r = {
          engine: { ctx: null, stopAll() {}, playNote() { return 0; }, playTick() { return 0; }, playSequence() { return []; }, playRhythm() { return { onsets: [] }; }, perfTimeFor: () => 0, now: () => 0 },
          state: { settings: {} }, settings: { inputLatencyMs: 0 }, level, practice, variant: m.variant, index: 0, total: 4, shared: {}, firstTime: practice,
          scope: { active: true, later() {}, onCleanup() {}, cancel() {} }, rng: Math.random, feedback() {}, probe() {}, audio: async () => true, done() {}, say() {},
        };
        try { GAMES[m.game].round(stage, r); } catch { /* layout code may need a real browser; the instruction is added first */ }
        const instr = dom.made.filter((n) => n.className === 'game-instr');
        assert.ok(instr.length >= 1, `${m.id}: has an instruction line`);
        const text = instr[0].innerHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const words = text.split(' ').length;
        longest.push([words, m.id, text]);
        assert.ok(words <= 14, `${m.id} (level ${level}): ${words} words — "${text}"`);
      }
    }
  } finally { globalThis.document = saved; }
  // Before this build the longest opening instruction was 45 words.
  assert.ok(Math.max(...longest.map((x) => x[0])) <= 14);
});

test('matchTimes: removes a constant latency, counts misses and extras', () => {
  const exp = [1000, 1500, 2000, 2500];
  const late = exp.map((t) => t + 90);
  assert.deepEqual([L.matchTimes(exp, late).hits, L.matchTimes(exp, late).offset], [4, 90]);
  const r = L.matchTimes(exp, [1000, 1500, 1750, 2500], { tol: 60 });
  assert.equal(r.hits, 3);
  assert.equal(r.extra, 1);
  assert.equal(L.matchTimes(exp, []).accuracy, 0);
});

test('continuation tempo: steady and close passes; drifting fails; too few taps is not scored', () => {
  const beat = 600; // 100 BPM
  const steady = Array.from({ length: 8 }, (_, i) => i * beat * 1.03);
  assert.equal(L.scoreContinuation(steady, 100).ok, true);
  const rushing = Array.from({ length: 8 }, (_, i) => i * beat * 0.85);
  assert.equal(L.scoreContinuation(rushing, 100).ok, false);
  assert.equal(L.scoreContinuation([0, 600], 100).enough, false);
});

test('off-beats: taps on the "and" pass, taps on the beat are flagged', () => {
  const beat = 600;
  const ands = Array.from({ length: 8 }, (_, i) => 1000 + (i + 0.5) * beat);
  assert.equal(L.scoreOffbeats(ands, 1000, beat, 8).ok, true);
  const onBeat = Array.from({ length: 8 }, (_, i) => 1000 + i * beat);
  const res = L.scoreOffbeats(onBeat, 1000, beat, 8);
  assert.equal(res.ok, false);
});

test('polyrhythm grid: 2 against 3 meet on the downbeat; perfect taps pass', () => {
  const g = L.polyGrid(2, 3, 1500, 2, 0);
  assert.deepEqual(g.left, [0, 750, 1500, 2250]);
  assert.deepEqual(g.right, [0, 500, 1000, 1500, 2000, 2500]);
  assert.equal(L.scorePoly(g, g.left, g.right).ok, true);
  assert.equal(L.scorePoly(g, g.left, []).ok, false);
});

test('starfall: level-1 targets are home, 3rd, 5th, octave; octave is 12 semitones', () => {
  assert.deepEqual(L.starfallTargets(1), [0, 2, 4, 7]);
  assert.equal(L.rungMidi(60, 7), 72);
  assert.match(L.rungText(7), /octave/);
  assert.ok(L.riftTargets(1).includes(6));
  assert.equal(L.SEMITONE_NAMES[6], 'tritone');
  assert.ok(L.resolutionOf(6));
  assert.equal(L.resolutionOf(7), null);
});

test('tuning: cents labels and tolerances tighten with level', () => {
  assert.equal(L.centsLabel(2), 'right in tune');
  assert.match(L.centsLabel(-30), /30 cents flat/);
  assert.match(L.centsLabel(12), /12 cents sharp/);
  assert.ok(L.tuningTolerance(1) > L.tuningTolerance(3));
});

test('echo calls stay on the five pentatonic bells and grow with level', () => {
  for (const lvl of [1, 2, 3]) {
    const c = L.makeCall(lvl, Math.random);
    assert.equal(c.length, lvl + 2);
    assert.ok(c.every((n) => n >= 0 && n <= 4));
  }
  assert.deepEqual(L.compareEcho([1, 2, 3], [1, 2, 3]).ok, true);
  assert.equal(L.compareEcho([1, 2, 3], [1, 4, 3]).firstWrong, 1);
});

test('counterpoint: sweet intervals and contrary motion pass; clashes and parallels fail', () => {
  const up = [76, 74, 79, 81]; // mi re sol la (C5 octave)
  const good = L.solveWeave(up, [60, 62, 64, 67, 69], 3);
  assert.ok(good, 'a solution exists');
  assert.equal(L.checkWeave(up, good, 3).ok, true);
  const clash = L.checkWeave(up, [62, 62, 64, 67], 1); // E5 over D4 is a 9th = 2nd: clash
  assert.equal(clash.ok, false);
  assert.ok(clash.problems.some((p) => p.kind === 'clash'));
  const parallel = L.checkWeave([72, 74], [60, 62], 3); // octaves moving together
  assert.ok(parallel.problems.some((p) => p.kind === 'parallel' || p.kind === 'no-contrary'));
});

test('counterpoint: two fifths or octaves are parallel only when both voices move the same way (0.7.2)', () => {
  const kinds = (u, l) => L.checkWeave(u, l, 3).problems.map((p) => p.kind);
  assert.deepEqual(kinds([79, 76], [60, 69]), [], 'theirs goes down, yours goes up: what the game asks for');
  assert.deepEqual(kinds([76, 79], [69, 60]), []);
  assert.ok(kinds([79, 76], [60, 57]).includes('parallel'), 'fifths moving down together');
  assert.ok(kinds([76, 79], [57, 60]).includes('parallel'), 'fifths moving up together');
  assert.ok(kinds([72, 74], [60, 62]).includes('parallel'), 'octaves moving up together');
  assert.ok(!kinds([79, 79], [60, 60]).includes('parallel'), 'both stay: nothing moves');
});

test('tempo marks: allegro and adagio ranges; dial starts outside the target', () => {
  assert.equal(L.markFor(140).id, 'allegro');
  assert.equal(L.markFor(66).id, 'adagio');
  for (let i = 0; i < 20; i++) {
    const a = L.dialStart('allegro', Math.random);
    assert.ok(a < 120 || a > 168);
    const d = L.dialStart('adagio', Math.random);
    assert.ok(d < 56 || d > 76);
  }
});

test('pickup tunes: the ONE follows the pickup and bars follow the meter', () => {
  for (let i = 0; i < 20; i++) {
    const t = L.pickupTune(3, Math.random);
    const acc = L.accentsFrom(t.notes, t.meter, t.pickupCount);
    assert.equal(acc.slice(0, t.pickupCount).some(Boolean), false, 'no accent on pickups');
    assert.equal(acc[t.pickupCount], true, 'ONE accented');
    assert.equal(acc.filter(Boolean).length, 2, 'two bars');
  }
});

test('harmony rounds: chord changes, modulation and Picardy chords', () => {
  const ch = L.changesRound(1, seq([0]));
  assert.deepEqual(ch.chords, ['I', 'I', 'IV', 'IV', 'V', 'V', 'I', 'I']);
  assert.deepEqual(ch.changes, [2, 4, 6]);
  const mod = L.modulationRound(1, seq([0]));
  assert.equal(mod.to - mod.from, 7);
  assert.ok(mod.choices.map((m) => m % 12).includes(mod.to % 12));
  const pc = L.picardyChord(1, seq([0]));
  assert.equal(L.chordQuality(pc.root, pc.notes), 'min');
  const bright = [pc.notes[0], L.shiftNote(pc.notes[1], 1), pc.notes[2]];
  assert.equal(L.chordQuality(pc.root, bright), 'maj');
  assert.equal(noteName(bright[1]), 'C♯', 'A minor → A major spells C♯');
  assert.ok(L.isHome(0) && L.isHome(7) && !L.isHome(4));
});

test('scales spell correctly: D major has F♯ and C♯; pentatonic skips letters', () => {
  const steps = L.SCALE_TARGETS.major.steps;
  let n = { letter: 1, acc: 0, octave: 4 };
  const names = [noteName(n)];
  for (const s of steps) { n = L.nextScaleNote(n, s); names.push(noteName(n)); }
  assert.deepEqual(names, ['D', 'E', 'F♯', 'G', 'A', 'B', 'C♯', 'D']);
  let p = { letter: 0, acc: 0, octave: 4 };
  const penta = [noteName(p)];
  for (const s of L.SCALE_TARGETS.pentatonic.steps) { p = L.nextScaleNote(p, s); penta.push(noteName(p)); }
  assert.deepEqual(penta, ['C', 'D', 'E', 'G', 'A', 'C']);
});

test('modes: identify all seven; Dorian = natural minor with a raised 6th', () => {
  for (const m of L.MODES) assert.equal(L.identifyMode(L.modeOffsets(m.steps)).id, m.id);
  const aeolian = L.modeOffsets(L.MODES.find((m) => m.id === 'aeolian').steps);
  const raised = [...aeolian]; raised[5] += 1;
  assert.equal(L.identifyMode(raised).id, 'dorian');
});

test('dynamics: following the swell passes, staying flat fails; articulation lengths', () => {
  const cresc = L.SWELLS[0];
  const follow = Array.from({ length: 40 }, (_, i) => ({ x: i / 39, v: cresc.at(i / 39) }));
  assert.equal(L.scoreSwell(cresc, follow).ok, true);
  const flat = Array.from({ length: 40 }, (_, i) => ({ x: i / 39, v: 0.5 }));
  assert.equal(L.scoreSwell(cresc, flat).ok, false);
  assert.equal(L.judgeArticulation('stacc', 0.1), true);
  assert.equal(L.judgeArticulation('stacc', 0.5), false);
  assert.equal(L.judgeArticulation('legato', 0.5), true);
});

test('syncopated puff patterns are notatable and four beats long', () => {
  const pools = [[[1, 0.5, 1, 0.5, 1], [0.5, 1, 0.5, 1, 1]], [[0.5, 0.5, 1, 1, 1]], [[0.5, 1, 1, 0.5, 1], [0.5, 1, 0.5, 0.5, 0.5, 1], [1, 0.5, 1, 1, 0.5]]];
  for (const pat of pools.flat()) {
    assert.equal(pat.reduce((a, b) => a + b, 0), 4);
    assert.doesNotThrow(() => buildNotation(pat.map((b) => ({ beats: b, note: true }))));
  }
});

test('audio-advance check tolerates a lagging clock but not silent or replaced audio', async () => {
  const { advanced } = await import('../src/park/games/kit.js');
  const ctx = { state: 'running', currentTime: 10 };
  const engine = { ctx, start() {} };
  const s = { ctx, t: 10 };
  ctx.currentTime = 10 + 2.0 * 0.75; // audio trailing wall time by a quarter
  assert.equal(advanced(engine, s, 2.0), true);
  ctx.currentTime = 10.05; // barely moved: suspended or silent
  assert.equal(advanced(engine, s, 2.0), false);
  ctx.state = 'suspended'; ctx.currentTime = 20;
  assert.equal(advanced(engine, s, 2.0), false);
  assert.equal(advanced({ ctx: { state: 'running', currentTime: 30 }, start() {} }, s, 2.0), false, 'a new context is not the one that played');
});

test('overlay focus can find a re-rendered control again', async () => {
  const { restoreKey } = await import('../src/shell/overlays.js');
  const el = (cls, attrs = {}) => ({ classList: cls.split(' '), id: attrs.id ?? '', getAttribute: (a) => attrs[a] ?? null });
  assert.equal(restoreKey(el('sta-play', { 'data-act': 'starfall' })), '.sta-play[data-act="starfall"]');
  assert.equal(restoreKey(el('zone-gate pressed', { 'data-zone': 'pitch-grove' })), '.zone-gate[data-zone="pitch-grove"]');
  assert.equal(restoreKey(el('hud-btn', { id: 'btn-settings' })), '#btn-settings');
  assert.equal(restoreKey(null), null);
});

test('tap timing check: finds a steady delay, refuses too few or uneven taps', () => {
  const beat = 600;
  const heard = Array.from({ length: 16 }, (_, i) => 1000 + i * beat);
  // Bluetooth-like: every tap about 210 ms late, with a little wobble.
  const late = heard.map((h, i) => h + 210 + ((i % 3) - 1) * 12);
  const r = L.calibrateLatency(heard, late, beat);
  assert.equal(r.ok, true);
  assert.ok(Math.abs(r.latencyMs - 210) <= 12, `got ${r.latencyMs}`);
  // Slightly early tappers are allowed for too.
  const early = L.calibrateLatency(heard, heard.map((h) => h - 30), beat);
  assert.equal(early.latencyMs, -30);
  // A few stray taps and a missed click do not spoil it.
  const messy = [...late.slice(0, 7), ...late.slice(8), 1000 + 4 * beat + 300];
  assert.ok(Math.abs(L.calibrateLatency(heard, messy, beat).latencyMs - 210) <= 12);
  // Too few taps, or taps all over the place: nothing is saved.
  assert.deepEqual([L.calibrateLatency(heard, late.slice(0, 5), beat).ok, L.calibrateLatency(heard, late.slice(0, 5), beat).reason], [false, 'few']);
  const wild = heard.map((h, i) => h + (i % 2 ? 20 : 260));
  assert.equal(L.calibrateLatency(heard, wild, beat).reason, 'uneven');
  // Nothing outside the range a device could really have.
  assert.ok(L.calibrateLatency(heard, heard.map((h) => h + 500), beat).ok === false || L.calibrateLatency(heard, heard.map((h) => h + 500), beat).latencyMs <= L.CALIBRATION.maxMs);
});
