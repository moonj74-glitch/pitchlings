import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderStaff, staffStep, stepY } from '../src/game/staff.js';
import { parseNote, buildChord, keySignature } from '../src/core/theory.js';

const N = parseNote;
const count = (svg, re) => (svg.match(re) ?? []).length;

test('staff steps: E4 bottom line, F5 top line, middle C one ledger line below', () => {
  assert.equal(staffStep(N('E4')), 0);
  assert.equal(staffStep(N('G4')), 2);
  assert.equal(staffStep(N('F5')), 8);
  assert.equal(staffStep(N('C4')), -2);
  assert.equal(staffStep(N('C#5')), staffStep(N('C5')), 'accidentals do not move a note');
  assert.equal(staffStep(N('B#3')), staffStep(N('B3')));
  assert.ok(stepY(8) < stepY(0), 'higher notes are higher on the page');
});

test('A major chord: three noteheads, one sharp, no ledger lines', () => {
  const svg = renderStaff({ chords: [{ notes: buildChord(N('A4'), 'maj'), label: 'A' }] });
  assert.equal(count(svg, /class="sn /g), 3);
  assert.equal(count(svg, />♯</g), 1, 'C♯ needs a sharp');
  assert.equal(count(svg, /class="ledger"/g), 0);
  assert.match(svg, />A</);
});

test('with an A-major key signature the C♯ is implied; C natural needs a ♮', () => {
  const sig = keySignature(N('A'));
  const major = renderStaff({ keySig: sig, chords: [{ notes: buildChord(N('A4'), 'maj') }] });
  assert.equal(count(major, /class="acc keysig"/g), 3, 'three sharps in the signature');
  assert.equal(count(major, /class="acc [^k]/g), 0, 'no repeated sharp on C♯');
  const minor = renderStaff({ keySig: sig, chords: [{ notes: buildChord(N('A4'), 'min') }] });
  assert.equal(count(minor, />♮</g), 1, 'C natural cancels the signature');
});

test('flat keys draw flats in order; middle C chord gets a ledger line', () => {
  const svg = renderStaff({ keySig: keySignature(N('Eb')), chords: [{ notes: buildChord(N('C4'), 'maj') }] });
  assert.equal(count(svg, /class="acc keysig"[^>]*>♭</g), 3);
  assert.equal(count(svg, /class="ledger"/g), 1);
});

test('seconds sit side by side (Asus2: A and B)', () => {
  const svg = renderStaff({ chords: [{ notes: buildChord(N('A4'), 'sus2') }] });
  const xs = [...svg.matchAll(/<ellipse cx="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.equal(new Set(xs).size, 2, 'the B moves right of the A');
});

test('highlight classes are carried onto the right notes', () => {
  const notes = buildChord(N('A4'), 'min');
  const svg = renderStaff({ chords: [{ notes, classes: ['root', 'changed', ''] }] });
  assert.match(svg, /class="sn changed" data-i="1"/);
  assert.match(svg, /class="sn root" data-i="0"/);
  assert.match(svg, /<title>C5<\/title>/);
});

test('several chords lay out left to right with labels', () => {
  const svg = renderStaff({ chords: ['C4', 'F4', 'G4', 'C4'].map((r, i) => ({ notes: buildChord(N(r), 'maj'), label: ['I', 'IV', 'V', 'I'][i] })) });
  assert.equal(count(svg, /class="staff-chord /g), 4);
  assert.equal(count(svg, /class="chord-label"/g), 4);
});

test('staffs carry a proportional readable floor: one or two chords fit a 320 px phone, seven may scroll', async () => {
  const { renderNotationSvg, buildNotation } = await import('../src/game/notation.js');
  const floor = (svg) => Number(svg.match(/min-width:(\d+)px/)[1]);
  const two = renderStaff({ chords: [{ notes: buildChord(N('A4'), 'maj') }, { notes: buildChord(N('A4'), 'min') }] });
  assert.ok(floor(two) <= 260, `start/now staff fits (${floor(two)} px)`);
  const seven = renderStaff({ chords: Array.from({ length: 7 }, () => ({ notes: buildChord(N('C4'), 'maj') })), chordGap: 50 });
  assert.ok(floor(seven) > floor(two));
  const bar = renderNotationSvg(buildNotation([1, 1, 1, 1].map((b) => ({ beats: b, note: true }))));
  assert.ok(floor(bar) <= 260, `one rhythm bar fits (${floor(bar)} px)`);
});
