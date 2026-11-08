import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNotation, renderNotationSvg, NOTATION_CAPTION, beamGroups, describeNotation, NOTE_VALUES } from '../src/game/notation.js';
import { patternForLevel } from '../src/game/rhythm.js';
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

// ---- Claude review: musical correctness of the written rhythm ----
const notes = (beats) => beats.map((b) => ({ beats: b, note: true }));
const pieceList = (m) => m.measures.flatMap((ms) => ms.events.flatMap((e) => e.pieces.map((p) => ({ ...p, type: e.type, index: e.index }))));
const STANDARD = new Set(NOTE_VALUES.map((v) => v.beats));

test('note values: eighths/sixteenths are written as such, not as identical quarter heads', () => {
  const m = buildNotation(notes([0.25, 0.75, 0.5, 0.5, 1, 1]));
  const vals = pieceList(m).map((p) => `${p.dots ? 'dotted ' : ''}${p.value}`);
  assert.deepEqual(vals, ['sixteenth', 'dotted eighth', 'eighth', 'eighth', 'quarter', 'quarter']);
  assert.match(describeNotation(m), /sixteenth, dotted eighth, eighth, eighth, quarter, quarter/);
});

test('beaming groups short notes by beat; lone short notes get flags', () => {
  const m = buildNotation(notes([0.5, 0.5, 0.25, 0.25, 0.5, 1, 0.5, 0.5]));
  const groups = beamGroups(m.measures[0]).map((g) => g.map((p) => p.beats));
  assert.deepEqual(groups, [[0.5, 0.5], [0.25, 0.25, 0.5], [0.5, 0.5]]);
  const lone = buildNotation(notes([0.5, 1, 0.5, 1, 1]));
  assert.deepEqual(beamGroups(lone.measures[0]), [], 'syncopated eighths are flagged, not beamed across the beat');
  const svg = renderNotationSvg(lone);
  assert.equal((svg.match(/class="flag"/g) ?? []).length, 2);
});

test('a note crossing the middle of a 4/4 bar is tied there; on the downbeat it is not', () => {
  const m = buildNotation(notes([1, 0.5, 1, 0.5, 1])); // quarter on 2& crosses beat 3
  const ev = m.measures[0].events[2];
  assert.deepEqual(ev.pieces.map((p) => [p.startBeat, p.beats, p.value, p.tieToNext]), [[1.5, 0.5, 'eighth', true], [2, 0.5, 'eighth', false]]);
  assert.match(renderNotationSvg(m), /class="tie"/);
  const half = buildNotation(notes([2, 1, 1]));
  assert.deepEqual(half.measures[0].events[0].pieces.map((p) => p.value), ['half']);
});

test('rests fill to the beat before whole beats and use rest values only', () => {
  const m = buildNotation([{ beats: 0.25, note: true }, { beats: 0.75, note: false }, { beats: 1, note: true }, { beats: 2, note: false }]);
  const rests = pieceList(m).filter((p) => p.type === 'rest').map((p) => [p.startBeat, p.value]);
  assert.deepEqual(rests, [[0.25, 'sixteenth'], [0.5, 'eighth'], [2, 'half']]);
  const whole = buildNotation([{ beats: 4, note: false }]);
  assert.deepEqual(pieceList(whole).map((p) => p.value), ['whole']);
  const svg = renderNotationSvg(m);
  assert.match(svg, /id="rev-1"/);
  assert.match(svg, /id="rev-3"/);
});

test('every tap-back pattern at every level notates exactly what is played', () => {
  const rng = makeRng(7);
  for (let level = 1; level <= 5; level++) {
    for (let k = 0; k < 200; k++) {
      const pattern = patternForLevel(level, rng);
      const m = buildNotation(notes(pattern));
      assert.equal(m.measures.length, 1, 'one 4/4 bar');
      assert.ok(Math.abs(m.measures[0].beats - 4) < 1e-9, 'bar is full');
      assert.equal(m.noteCount, pattern.length, 'one notated event per click');
      let onset = 0;
      for (const [i, ev] of m.measures[0].events.entries()) {
        assert.ok(Math.abs(ev.startBeat - onset) < 1e-9, 'event starts where its click sounds');
        const sum = ev.pieces.reduce((a, p) => a + p.beats, 0);
        assert.ok(Math.abs(sum - pattern[i]) < 1e-9, 'pieces add up to the duration');
        for (const p of ev.pieces) {
          assert.ok(STANDARD.has(p.beats), `standard value, got ${p.beats}`);
          assert.ok(p.startBeat + p.beats <= 4 + 1e-9, 'never crosses the barline');
        }
        onset += pattern[i];
      }
      for (const g of beamGroups(m.measures[0])) {
        const beat = Math.floor(g[0].startBeat);
        assert.ok(g.every((p) => p.startBeat >= beat && p.startBeat + p.beats <= beat + 1 + 1e-9), 'beams stay inside one beat');
      }
      const svg = renderNotationSvg(m);
      for (let i = 0; i < pattern.length; i++) assert.ok(svg.includes(`id="nev-${i}"`));
    }
  }
});

test('steady-beat rounds notate 8 quarters as two 4/4 bars with a final barline', () => {
  const m = buildNotation(notes(Array(8).fill(1)));
  assert.equal(m.measures.length, 2);
  const svg = renderNotationSvg(m);
  assert.equal((svg.match(/class="bar"/g) ?? []).length, 2);
  assert.equal((svg.match(/class="bar-final"/g) ?? []).length, 1);
  assert.match(svg, /class="clef"/, 'percussion clef, not a pitched clef');
  assert.doesNotMatch(svg, /treble|bass/i);
});

test('invalid durations are rejected instead of being drawn wrongly', () => {
  assert.throws(() => buildNotation([{ beats: 0, note: true }]));
  assert.throws(() => buildNotation([{ beats: 0.1, note: true }]));
});
