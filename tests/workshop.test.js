import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  startChord, nudge, removeTone, toggleMidi, describe, diffChords, changeText, QUESTS, applySteps, tierOpen,
  recordResult, QUEST_SHARDS, DISCOVERY_SHARDS, chordMidis,
} from '../src/game/workshop.js';
import { parseNote, noteName, midiOf, KEY_IDS, CHORD_TYPES } from '../src/core/theory.js';
import { freshTheory } from '../src/core/storage.js';

const A4 = parseNote('A4');
const names = (c) => c.tones.map((t) => noteName(t.note)).join(' ');
const tone = (c, label) => c.tones.find((t) => noteName(t.note) === label);

test('A major → A minor: lower C♯ to C; the chord is renamed and the change is exact', () => {
  const start = startChord(A4, 'maj');
  assert.equal(names(start), 'A C♯ E');
  assert.deepEqual(chordMidis(start), [69, 73, 76]);
  const { chord, ok } = nudge(start, tone(start, 'C♯').id, -1);
  assert.ok(ok);
  assert.equal(names(chord), 'A C E');
  assert.equal(describe(chord).name, 'A minor');
  assert.equal(describe(chord).symbol, 'Am');
  const diff = diffChords(start, chord);
  assert.equal(diff.length, 1);
  assert.equal(changeText(diff[0], start.root), 'lowered C♯ to C (major 3rd → minor 3rd)');
});

test('Jason\'s transformations by hand: A7, Amaj7, Asus4, A5, Am7', () => {
  const maj = startChord(A4, 'maj');
  let r = toggleMidi(maj, 79); // G5
  assert.equal(describe(r.chord).symbol, 'A7');
  assert.equal(noteName(r.chord.tones.at(-1).note), 'G', 'added G natural');
  r = toggleMidi(maj, 80); // G#5
  assert.equal(describe(r.chord).symbol, 'Amaj7');
  assert.equal(noteName(r.chord.tones.at(-1).note), 'G♯');
  r = nudge(maj, tone(maj, 'C♯').id, 1);
  assert.equal(describe(r.chord).symbol, 'Asus4');
  assert.equal(names(r.chord), 'A D E', 'C♯ is replaced by D, not C𝄪');
  r = removeTone(maj, tone(maj, 'C♯').id);
  assert.equal(describe(r.chord).symbol, 'A5');
  assert.equal(changeText(diffChords(maj, r.chord)[0], maj.root), 'removed C♯ (the major 3rd)');
  const min = startChord(A4, 'min');
  r = toggleMidi(min, 79);
  assert.equal(describe(r.chord).symbol, 'Am7');
});

test('spelling by function: E♭ for a lowered 5th, E♯ for a raised one, G♭ as the 7th of a diminished chord', () => {
  const maj = startChord(A4, 'maj');
  assert.equal(names(nudge(maj, tone(maj, 'E').id, 1).chord), 'A C♯ E♯');
  const min = startChord(A4, 'min');
  const dim = nudge(min, tone(min, 'E').id, -1).chord;
  assert.equal(names(dim), 'A C E♭');
  assert.equal(names(toggleMidi(dim, 78).chord), 'A C E♭ G♭');
  assert.equal(describe(toggleMidi(dim, 78).chord).symbol, 'A°7');
});

test('guard rails explain instead of punishing', () => {
  const maj = startChord(A4, 'maj');
  assert.match(nudge(maj, 'root', 1).reason, /root names the chord/);
  assert.match(removeTone(maj, 'root').reason, /root/);
  const five = removeTone(maj, tone(maj, 'C♯').id).chord;
  assert.match(removeTone(five, five.tones[1].id).reason, /at least two notes/);
  assert.equal(toggleMidi(maj, 76).chord.tones.length, 2, 'pressing a chord note removes it');
  assert.match(toggleMidi(maj, 60).reason, /above the root/);
  const sus4 = startChord(A4, 'sus4'); // A D E
  const dSharp = nudge(sus4, tone(sus4, 'D').id, 1).chord; // A D♯ E
  assert.match(nudge(dSharp, dSharp.tones[1].id, 1).reason, /already in the chord/, 'cannot land on the E');
});

test('a wrong turn is still a named discovery, or plainly unnamed', () => {
  const maj = startChord(A4, 'maj');
  const sus4 = nudge(maj, tone(maj, 'C♯').id, 1).chord; // aiming for minor, went up instead
  assert.equal(describe(sus4).name, 'A suspended 4th');
  const cluster = toggleMidi(toggleMidi(maj, 70).chord, 71).chord; // A B♭ B C♯ E
  assert.equal(describe(cluster).type, null);
});

test('every quest is solvable from every root with its model solution', () => {
  for (const id of KEY_IDS) {
    const root = { ...parseNote(id), octave: 4 };
    for (const q of QUESTS) {
      const start = startChord(root, q.from);
      const end = applySteps(start, q.steps);
      assert.ok(end, `${q.id} on ${id}: steps applied`);
      assert.equal(describe(end).type, q.to, `${q.id} on ${id}`);
      assert.equal(describe(end).misspelled.length, 0, `${q.id} on ${id}: spelled the usual way`);
      assert.ok(diffChords(start, end).length >= 1);
    }
  }
});

test('quest data: valid chord types, tiers 1-4, unique ids, every tier has work', () => {
  const ids = QUESTS.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const q of QUESTS) {
    assert.ok(CHORD_TYPES[q.from] && CHORD_TYPES[q.to] && q.from !== q.to, q.id);
    assert.ok(q.hint && q.explain);
  }
  for (const t of [1, 2, 3, 4]) assert.ok(QUESTS.some((q) => q.tier === t));
  for (const fam of ['maj', 'min', 'dim', 'aug', 'sus4', 'sus2', 'dom7', 'maj7', 'min7']) {
    assert.ok(QUESTS.some((q) => q.to === fam), `teaches ${fam}`);
  }
});

test('tiers open by progress; readers of music skip ahead', () => {
  const th = freshTheory();
  assert.equal(tierOpen(1, th), true);
  assert.equal(tierOpen(2, th), false);
  th.quests['maj-min'] = true; th.quests['min-maj'] = true;
  assert.equal(tierOpen(2, th), true);
  assert.equal(tierOpen(3, th), false);
  assert.equal(tierOpen(4, { ...freshTheory(), readsMusic: true }), true);
});

test('rewards: quest once, chord book discoveries, building unlocks', () => {
  const th = freshTheory();
  const q = QUESTS[0];
  let e = recordResult(th, q, 'sus4'); // a discovery while aiming for minor
  assert.deepEqual([e.questDone, e.newChord, e.shards], [false, true, DISCOVERY_SHARDS]);
  e = recordResult(th, q, 'min');
  assert.deepEqual([e.questDone, e.newChord, e.shards, e.unlocks], [true, true, DISCOVERY_SHARDS + QUEST_SHARDS[1], ['chord-chime']]);
  e = recordResult(th, q, 'min');
  assert.deepEqual([e.questDone, e.shards], [false, 0], 'no double reward');
  assert.equal(th.chordsFound.min, 2);
  assert.deepEqual(th.unlocks, ['chord-chime']);
});

test('middle C root and five-note limit', () => {
  let c = startChord(parseNote('C4'), 'dom7');
  assert.equal(midiOf(c.root), 60);
  c = toggleMidi(c, 74).chord;
  assert.equal(c.tones.length, 5);
  assert.match(toggleMidi(c, 81).reason, /Five notes/);
});
