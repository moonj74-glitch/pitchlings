import { test } from 'node:test';
import assert from 'node:assert/strict';
import { circleLayout, keyIdAt, relationTo, recordKeyVisit, LANTERN_KEYS } from '../src/game/circle.js';
import { diatonicChords, parseNote, noteName, keySignature } from '../src/core/theory.js';
import { freshTheory } from '../src/core/storage.js';

test('C major: I/IV/V on the outer ring, ii/iii/vi on the inner ring form one wedge', () => {
  const L = circleLayout('C');
  const outer = Object.fromEntries(L.filter((p) => p.outerRole).map((p) => [p.outerRole, p.major]));
  const inner = Object.fromEntries(L.filter((p) => p.innerRole).map((p) => [p.innerRole, p.minorLabel]));
  assert.deepEqual(outer, { I: 'C', V: 'G', IV: 'F' });
  assert.deepEqual(inner, { vi: 'Am', iii: 'Em', ii: 'Dm' });
});

test('the wedge matches the diatonic chords in every key', () => {
  for (let i = 0; i < 12; i++) {
    for (const alt of [false, true]) {
      const id = keyIdAt(i, alt);
      const L = circleLayout(id);
      const dia = diatonicChords(parseNote(id));
      const byRole = {};
      for (const p of L) {
        if (p.outerRole) byRole[p.outerRole] = p.major;
        if (p.innerRole) byRole[p.innerRole] = p.minorLabel;
      }
      // Pitch-class comparison: the circle shows the usual spelling of each position.
      const same = (a, b) => (pcOf(a) === pcOf(b));
      const pcOf = (s) => { const n = parseNote(s.replace(/m$/, '')); return (([0, 2, 4, 5, 7, 9, 11][n.letter] + n.acc) % 12 + 12) % 12; };
      assert.ok(same(byRole.I, dia[0].symbol));
      assert.ok(same(byRole.IV, dia[3].symbol));
      assert.ok(same(byRole.V, dia[4].symbol));
      assert.ok(same(byRole.ii, dia[1].symbol), `${id} ii`);
      assert.ok(same(byRole.iii, dia[2].symbol), `${id} iii`);
      assert.ok(same(byRole.vi, dia[5].symbol), `${id} vi`);
    }
  }
});

test('positions and spellings, with enharmonic alternatives at the bottom of the circle', () => {
  assert.deepEqual([0, 1, 5, 6, 7, 11].map((i) => keyIdAt(i)), ['C', 'G', 'B', 'F#', 'Db', 'F']);
  assert.deepEqual([5, 6, 7].map((i) => keyIdAt(i, true)), ['Cb', 'Gb', 'C#']);
  assert.equal(keyIdAt(0, true), 'C', 'no alternative for C');
  const L = circleLayout('A');
  assert.equal(L[3].selected, true);
  assert.equal(L[3].minorLabel, 'F♯m');
  assert.equal(L[6].majorAlt, 'G♭');
});

test('neighbours differ by exactly one accidental in the key signature', () => {
  for (let i = 0; i < 11; i++) {
    const a = keySignature(parseNote(keyIdAt(i))), b = keySignature(parseNote(keyIdAt(i + 1)));
    const signed = (s) => (s.kind === 'flat' ? -s.count : s.count);
    // across the F♯/D♭ seam (6 sharps -> 5 flats) the enharmonic respelling jumps
    if (i !== 6) assert.equal(signed(b) - signed(a), 1, `${keyIdAt(i)} -> ${keyIdAt(i + 1)}`);
  }
});

test('relations in words', () => {
  assert.match(relationTo('A', 4), /dominant/);
  assert.match(relationTo('A', 2), /subdominant/);
  assert.match(relationTo('C', 6), /opposite/);
  assert.match(relationTo('C', 3), /3 fifths clockwise/);
  assert.match(relationTo('C', 9), /3 fifths counter-clockwise/);
});

test('visiting keys: a shard per new key; six keys unlock the Fifths Lantern once', () => {
  const th = freshTheory();
  const ids = ['C', 'G', 'D', 'A', 'E', 'B'];
  ids.slice(0, LANTERN_KEYS - 1).forEach((k) => assert.equal(recordKeyVisit(th, k).shards, 1));
  assert.equal(recordKeyVisit(th, 'C').shards, 0, 'revisit gives nothing');
  assert.deepEqual(recordKeyVisit(th, 'B').unlocks, ['fifths-lantern']);
  assert.deepEqual(recordKeyVisit(th, 'F').unlocks, []);
});

test('every key spells its own chords: seven different letters in each', () => {
  const want = {
    'F#': ['B', 'C♯', 'G♯m', 'A♯m', 'D♯m'], 'C#': ['F♯', 'G♯', 'D♯m', 'E♯m', 'A♯m'], Db: ['G♭', 'A♭', 'E♭m', 'Fm', 'B♭m'],
    Gb: ['C♭', 'D♭', 'A♭m', 'B♭m', 'E♭m'], Cb: ['F♭', 'G♭', 'D♭m', 'E♭m', 'A♭m'], C: ['F', 'G', 'Dm', 'Em', 'Am'],
  };
  for (const [key, chords] of Object.entries(want)) {
    const L = circleLayout(key);
    const got = [...['IV', 'V'].map((r) => L.find((p) => p.outerRole === r).major), ...['ii', 'iii', 'vi'].map((r) => L.find((p) => p.innerRole === r).minorLabel)];
    assert.deepEqual(got, chords, key);
    assert.equal(new Set([key[0], ...got.map((c) => c[0])]).size, 6, `${key}: no letter twice`);
  }
  assert.equal(circleLayout('F#').find((p) => p.outerRole === 'V').altKey, true, 'a tap on C♯ chooses C♯, not D♭');
});
