import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNotation, renderNotationSvg, NOTATION_CAPTION } from '../src/game/notation.js';
import { patternTokensForLevel } from '../src/game/rhythm.js';
import { makeRng } from '../src/core/rng.js';

test('buildNotation: four quarter notes = one 4/4 measure of 4 notes', () => {
  const m = buildNotation([{ beats: 1, note: true }, { beats: 1, note: true }, { beats: 1, note: true }, { beats: 1, note: true }]);
  assert.equal(m.timeSignature, '4/4');
  assert.equal(m.measures.length, 1);
  assert.equal(m.measures[0].events.length, 4);
  assert.equal(m.noteCount, 4);
  assert.equal(m.restCount, 0);
  assert.deepEqual(m.measures[0].events.map((e) => e.startBeat), [0, 1, 2, 3]);
  assert.deepEqual(m.measures[0].events.map((e) => e.index), [0, 1, 2, 3]);
});

test('buildNotation: notes and rests split across measures correctly', () => {
  const tokens = [
    { beats: 1, note: true }, { beats: 1, note: false }, { beats: 0.5, note: true }, { beats: 0.5, note: true }, { beats: 1, note: true }, // 4 beats -> measure 1
    { beats: 1, note: true }, { beats: 1, note: true }, { beats: 1, note: false }, { beats: 1, note: true },                            // 4 beats -> measure 2
  ];
  const m = buildNotation(tokens);
  assert.equal(m.measures.length, 2);
  assert.equal(m.noteCount, 7);
  assert.equal(m.restCount, 2);
  assert.equal(m.totalBeats, 8);
  assert.equal(m.measures[0].events.length, 5);
  assert.equal(m.measures[0].events[1].type, 'rest');
  assert.equal(m.measures[1].events[2].type, 'rest');
  // event indices are global and sequential
  assert.deepEqual(m.measures[1].events.map((e) => e.index), [5, 6, 7, 8]);
});

test('buildNotation: an event larger than the bar starts a new measure without overflowing', () => {
  const m = buildNotation([{ beats: 4, note: true }, { beats: 1, note: true }], { beatsPerBar: 4 });
  assert.equal(m.measures.length, 2);
  assert.equal(m.measures[0].events.length, 1);
});

test('renderNotationSvg: emits time signature, note/rest ids, barlines', () => {
  const tokens = [
    { beats: 1, note: true }, { beats: 1, note: false },
    { beats: 0.5, note: true }, { beats: 0.5, note: true }, { beats: 1, note: false },
  ];
  const svg = renderNotationSvg(buildNotation(tokens));
  assert.match(svg, /<svg/);
  assert.match(svg, />4<\/text>/); // time signature numerator
  assert.match(svg, /id="nev-0"/);
  assert.match(svg, /id="nev-2"/);
  assert.match(svg, /id="nev-3"/);
  assert.match(svg, /id="rev-1"/);
  assert.match(svg, /id="rev-4"/);
  assert.ok(!svg.includes('id="nev-1"'), 'rest index 1 must not be a note id');
  assert.ok((svg.match(/class="nev"/g) ?? []).length === 3);
  assert.ok((svg.match(/class="rev"/g) ?? []).length === 2);
  assert.ok(NOTATION_CAPTION.includes('timing only'));
});

test('patternTokensForLevel: always 4 beats, >=2 notes, level 1 has no rests, higher levels can', () => {
  const rng = makeRng(7);
  for (const lvl of [1, 2, 3, 4, 5]) {
    for (let k = 0; k < 30; k++) {
      const tokens = patternTokensForLevel(lvl, rng);
      const sum = tokens.reduce((a, t) => a + t.beats, 0);
      assert.ok(Math.abs(sum - 4) < 1e-9, `level ${lvl} sums to ${sum}`);
      assert.ok(tokens.filter((t) => t.note).length >= 2, `level ${lvl} needs >=2 notes`);
      assert.ok(tokens.every((t) => t.beats > 0));
    }
  }
  let rests = 0;
  const rng2 = makeRng(11);
  for (let k = 0; k < 50; k++) rests += patternTokensForLevel(1, rng2).filter((t) => !t.note).length;
  assert.equal(rests, 0, 'level 1 stays all notes');
  rests = 0;
  for (let k = 0; k < 50; k++) rests += patternTokensForLevel(4, rng2).filter((t) => !t.note).length;
  assert.ok(rests > 0, 'level 4 should sometimes include rests');
});
