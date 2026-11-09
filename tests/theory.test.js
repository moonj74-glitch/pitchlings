import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNote, noteName, pc, midiOf, transpose, buildChord, identifyChord, chordSymbol, chordToneNames,
  invertChord, inversionFigure, INVERSION_NAMES, majorScale, keySignature, keySignatureText, CIRCLE, circleNeighbours,
  relativeMinor, diatonicChords, triadThirds, voicedChord, CHORD_TYPES, intervalKey, KEY_IDS,
} from '../src/core/theory.js';

const names = (ns, octave = false) => ns.map((n) => noteName(n, { octave })).join(' ');
const N = parseNote;

test('spelled notes: parsing, names, pitch classes and MIDI (C4 = 60, B#3 = 60, Cb4 = 59)', () => {
  assert.equal(noteName(N('F#')), 'F♯');
  assert.equal(noteName(N('Bb')), 'B♭');
  assert.equal(noteName(N('Fx')), 'F♯♯');
  assert.equal(pc(N('C#')), pc(N('Db')));
  assert.equal(midiOf(N('C4')), 60);
  assert.equal(midiOf(N('A4')), 69);
  assert.equal(midiOf(N('B#3')), 60);
  assert.equal(midiOf(N('Cb4')), 59);
});

test('transposition is spelled by letter distance', () => {
  assert.equal(noteName(transpose(N('A'), 'M3')), 'C♯');
  assert.equal(noteName(transpose(N('A'), 'm3')), 'C');
  assert.equal(noteName(transpose(N('A'), 'd5')), 'E♭');
  assert.equal(noteName(transpose(N('A'), 'A5')), 'E♯');
  assert.equal(noteName(transpose(N('B'), 'd7')), 'A♭');
  assert.equal(noteName(transpose(N('A4'), 'M3'), { octave: true }), 'C♯5', 'octave belongs to the letter');
  assert.equal(midiOf(transpose(N('A4'), 'M3')), 73);
});

test('chords: actual pitches of A major, A minor, A7, Amaj7, Asus4, A5, Am7 (Jason\'s examples)', () => {
  const A4 = N('A4');
  const cases = {
    maj: ['A C♯ E', [69, 73, 76]],
    min: ['A C E', [69, 72, 76]],
    dom7: ['A C♯ E G', [69, 73, 76, 79]],
    maj7: ['A C♯ E G♯', [69, 73, 76, 80]],
    sus4: ['A D E', [69, 74, 76]],
    five: ['A E', [69, 76]],
    min7: ['A C E G', [69, 72, 76, 79]],
    dim: ['A C E♭', [69, 72, 75]],
    aug: ['A C♯ E♯', [69, 73, 77]],
    dim7: ['A C E♭ G♭', [69, 72, 75, 78]],
    m7b5: ['A C E♭ G', [69, 72, 75, 79]],
    sus2: ['A B E', [69, 71, 76]],
  };
  for (const [type, [spelled, midis]] of Object.entries(cases)) {
    const ch = buildChord(A4, type);
    assert.equal(names(ch), spelled, type);
    assert.deepEqual(ch.map(midiOf), midis, type);
  }
  assert.equal(chordSymbol(N('A'), 'dom7'), 'A7');
  assert.equal(chordSymbol(N('A'), 'maj7'), 'Amaj7');
  assert.equal(chordSymbol(N('A'), 'min7'), 'Am7');
});

test('major vs minor third: lowering C♯ to C turns A major into A minor', () => {
  const ch = buildChord(N('A4'), 'maj');
  assert.equal(identifyChord(N('A'), ch).type, 'maj');
  const lowered = ch.map((n) => (n.letter === 0 ? { ...n, acc: n.acc - 1 } : n));
  assert.equal(identifyChord(N('A'), lowered).type, 'min');
  assert.equal(intervalKey(N('A'), ch[1]), 'M3');
  assert.equal(intervalKey(N('A'), lowered[1]), 'm3');
  assert.deepEqual(chordToneNames(N('A'), lowered), ['root', 'minor 3rd', 'perfect 5th']);
});

test('identification: every chord type on every root is recognised and correctly spelled', () => {
  for (const id of KEY_IDS) {
    for (const type of Object.keys(CHORD_TYPES)) {
      const ch = buildChord(N(id), type);
      const res = identifyChord(N(id), ch);
      assert.equal(res?.type, type, `${id} ${type}`);
      assert.equal(res.misspelled.length, 0);
    }
  }
  // same sound, unusual spelling is named and flagged, not rejected
  const res = identifyChord(N('A'), [N('A'), N('Db'), N('E')]);
  assert.equal(res.type, 'maj');
  assert.equal(noteName(res.misspelled[0].usual), 'C♯');
  assert.equal(identifyChord(N('A'), [N('A'), N('B'), N('C')]), null, 'a cluster is not a named chord');
  assert.equal(identifyChord(N('A'), [N('C'), N('E')]), null, 'no root, no chord on that root');
});

test('inversions: bass changes, root and chord name do not', () => {
  const C = voicedChord(N('C'), 'maj');
  assert.equal(names(C, true), 'C4 E4 G4');
  const first = invertChord(C, 1), second = invertChord(C, 2);
  assert.equal(names(first, true), 'E4 G4 C5');
  assert.equal(names(second, true), 'G4 C5 E5');
  assert.equal(noteName(first[0]), 'E', 'bass of first inversion is the 3rd');
  assert.equal(noteName(second[0]), 'G', 'bass of second inversion is the 5th');
  for (const inv of [first, second]) {
    assert.equal(identifyChord(N('C'), inv).type, 'maj', 'still C major');
    for (let i = 1; i < inv.length; i++) assert.ok(midiOf(inv[i]) > midiOf(inv[i - 1]), 'ascending voicing');
  }
  const G7 = voicedChord(N('G'), 'dom7');
  assert.equal(noteName(invertChord(G7, 3)[0]), 'F', 'third inversion: 7th in the bass');
  assert.deepEqual([0, 1, 2].map((i) => inversionFigure(3, i).text), ['', '6', '6/4']);
  assert.deepEqual([0, 1, 2, 3].map((i) => inversionFigure(4, i).text), ['7', '6/5', '4/3', '4/2']);
  assert.equal(INVERSION_NAMES[1], 'first inversion');
});

test('major scales and key signatures are correctly spelled for all 15 keys', () => {
  const expected = {
    C: [0, ''], G: [1, 'F♯'], D: [2, 'F♯ C♯'], A: [3, 'F♯ C♯ G♯'], E: [4, 'F♯ C♯ G♯ D♯'], B: [5, 'F♯ C♯ G♯ D♯ A♯'],
    'F#': [6, 'F♯ C♯ G♯ D♯ A♯ E♯'], 'C#': [7, 'F♯ C♯ G♯ D♯ A♯ E♯ B♯'],
    F: [1, 'B♭'], Bb: [2, 'B♭ E♭'], Eb: [3, 'B♭ E♭ A♭'], Ab: [4, 'B♭ E♭ A♭ D♭'], Db: [5, 'B♭ E♭ A♭ D♭ G♭'],
    Gb: [6, 'B♭ E♭ A♭ D♭ G♭ C♭'], Cb: [7, 'B♭ E♭ A♭ D♭ G♭ C♭ F♭'],
  };
  for (const [k, [count, notes]] of Object.entries(expected)) {
    const sig = keySignature(N(k));
    assert.equal(sig.count, count, k);
    assert.equal(names(sig.notes), notes, k);
    const scale = majorScale(N(k));
    assert.equal(new Set(scale.map((n) => n.letter)).size, 7, `${k}: each letter once`);
  }
  assert.equal(names(majorScale(N('A'))), 'A B C♯ D E F♯ G♯');
  assert.equal(names(majorScale(N('Gb'))), 'G♭ A♭ B♭ C♭ D♭ E♭ F');
  assert.equal(keySignatureText(keySignature(N('Eb'))), '3 flats: B♭ E♭ A♭');
  assert.equal(keySignature(N('D#')), null, 'D♯ major needs a double sharp: theoretical key');
});

test('circle of fifths: order, relative minors, neighbours, enharmonic positions', () => {
  assert.deepEqual(CIRCLE.map((c) => noteName(c.tonic)), ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F']);
  assert.deepEqual(CIRCLE.map((c) => noteName(c.relativeMinor)), ['A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'B♭', 'F', 'C', 'G', 'D']);
  for (let i = 0; i < 12; i++) {
    const here = CIRCLE[i].tonic, next = CIRCLE[(i + 1) % 12].tonic;
    assert.equal((pc(next) - pc(here) + 12) % 12, 7, 'clockwise is up a perfect fifth');
  }
  for (const c of CIRCLE) if (c.alt) assert.equal(pc(c.alt), pc(c.tonic));
  assert.equal(names(Object.values(circleNeighbours(N('A'))).slice(0, 2)), 'E D');
  assert.equal(names(Object.values(circleNeighbours(N('Gb'))).slice(0, 2)), 'D♭ C♭');
  assert.equal(noteName(relativeMinor(N('Eb'))), 'C');
  // signatures grow by one sharp clockwise from C to C♯, one flat counter-clockwise to C♭
  const sharpKeys = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'].map((k) => keySignature(N(k)).count);
  assert.deepEqual(sharpKeys, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('diatonic chords and Roman numerals in C, A, E♭ and F♯ major', () => {
  const row = (k) => diatonicChords(N(k)).map((c) => `${c.numeral}=${c.symbol}`).join(' ');
  assert.equal(row('C'), 'I=C ii=Dm iii=Em IV=F V=G vi=Am vii°=B°');
  assert.equal(row('A'), 'I=A ii=Bm iii=C♯m IV=D V=E vi=F♯m vii°=G♯°');
  assert.equal(row('Eb'), 'I=E♭ ii=Fm iii=Gm IV=A♭ V=B♭ vi=Cm vii°=D°');
  assert.equal(row('F#'), 'I=F♯ ii=G♯m iii=A♯m IV=B V=C♯ vi=D♯m vii°=E♯°');
  const sevenths = diatonicChords(N('C'), { sevenths: true }).map((c) => c.numeral).join(' ');
  assert.equal(sevenths, 'Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7');
  for (const k of KEY_IDS) {
    const q = diatonicChords(N(k)).map((c) => c.type).join(',');
    assert.equal(q, 'maj,min,min,maj,maj,min,dim', `same pattern in ${k}`);
  }
});

test('why the case: stacked thirds decide major, minor and diminished', () => {
  const [I, ii, , , , , vii] = diatonicChords(N('C'));
  assert.deepEqual([triadThirds(I).lowerKey, triadThirds(I).upperKey], ['M3', 'm3']);
  assert.deepEqual([triadThirds(ii).lowerKey, triadThirds(ii).upperKey], ['m3', 'M3']);
  assert.deepEqual([triadThirds(vii).lowerKey, triadThirds(vii).upperKey], ['m3', 'm3']);
});
