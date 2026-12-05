// The Bandstand (songs played in the world) and the 3D garden plot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { songEvents, songLength, bandFor, songsForStage, stepSeconds, noteCount, ROWS, TONIC, GUESTS, instrumentFor } from '../src/park/songs.js';
import { ITEM_MODELS, cellToWorld, gardenKey, buildGardenPlot } from '../src/world/garden3d.js';
import { BUILDABLES, GRID } from '../src/game/settlement.js';
import { BANDSTAND, GARDEN_PLOT, distanceToPaths } from '../src/world/scene.js';
import * as THREE from 'three';

const song = (over = {}) => ({ id: 's1', name: 'Tune', melody: [0, null, 2, null, 4, null, 7, null, 4, null, 2, null, 0, null, null, null], chords: ['I', 'IV', 'V', 'I'], bpm: 120, voices: ['arpeggio', 'tonic'], savedAt: 5, ...over });

test('a song becomes notes, chords and beats in time order', () => {
  const ev = songEvents(song());
  const notes = ev.filter((e) => e.kind === 'note');
  assert.equal(notes.length, 7);
  assert.deepEqual(notes.map((n) => n.midi), [0, 2, 4, 7, 4, 2, 0].map((r) => TONIC + ROWS[r]));
  assert.equal(notes[1].t, 2 * stepSeconds(120));
  assert.equal(ev.filter((e) => e.kind === 'chord').length, 4);
  assert.equal(ev.filter((e) => e.kind === 'beat').length, 8);
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].t >= ev[i - 1].t);
  assert.equal(notes[0].instrument, instrumentFor('arpeggio'));
  assert.equal(songLength(song()), 16 * stepSeconds(120));
});

test('transposing moves every pitch by the same amount', () => {
  const a = songEvents(song());
  const b = songEvents(song(), { transpose: -3 });
  a.forEach((e, i) => {
    if (e.kind === 'note') assert.equal(b[i].midi, e.midi - 3);
    if (e.kind === 'chord') assert.deepEqual(b[i].midis, e.midis.map((m) => m - 3));
  });
});

test('broken song data never throws and plays nothing odd', () => {
  assert.deepEqual(songEvents({}).filter((e) => e.kind !== 'beat'), []);
  const ev = songEvents(song({ melody: [99, -1, 'x', 3.5, 2], chords: ['Z', 'V'], bpm: 'fast' }));
  assert.deepEqual(ev.filter((e) => e.kind === 'note').map((e) => e.step), [4]);
  assert.deepEqual(ev.filter((e) => e.kind === 'chord').map((e) => e.bar), [1]);
  assert.equal(stepSeconds('fast'), stepSeconds(100));
  assert.equal(stepSeconds(1000), stepSeconds(200));
});

test('the band: tune and chord creatures, then up to two friends who dance', () => {
  const collection = [
    { speciesId: 'tonic', caughtAt: 1 }, { speciesId: 'staccato', caughtAt: 4 },
    { speciesId: 'legato', caughtAt: 9 }, { speciesId: 'octave', caughtAt: 7 }, { speciesId: 'arpeggio', caughtAt: 2 },
  ];
  const band = bandFor(song(), collection);
  assert.deepEqual(band.map((b) => [b.id, b.part]), [['arpeggio', 'tune'], ['tonic', 'chords'], ['legato', 'dance'], ['octave', 'dance']]);
  const solo = bandFor(song({ voices: ['harmony', 'harmony'] }), []);
  assert.deepEqual(solo, [{ id: 'harmony', part: 'tune and chords' }]);
  assert.equal(bandFor({}, [])[0].id, GUESTS[0]);
});

test('songs on offer: newest first, empty songs left out', () => {
  const list = songsForStage([song({ id: 'a', savedAt: 1 }), song({ id: 'b', savedAt: 9 }), song({ id: 'c', melody: Array(16).fill(null) }), null]);
  assert.deepEqual(list.map((x) => x.id), ['b', 'a']);
  assert.equal(noteCount(null), 0);
});

test('every garden piece has a 3D model', () => {
  for (const b of BUILDABLES) {
    assert.ok(ITEM_MODELS[b.id], b.id);
    const parts = ITEM_MODELS[b.id]();
    assert.ok(parts.length > 0);
    for (const p of parts) assert.ok(p.g && p.m && Number.isFinite(p.y), b.id);
  }
});

test('garden cells map onto the plot, which stays clear of the paths', () => {
  const corners = [[0, 0], [GRID - 1, 0], [0, GRID - 1], [GRID - 1, GRID - 1]].map((c) => cellToWorld(GARDEN_PLOT, c));
  for (const p of corners) {
    assert.ok(Math.abs(p.x - GARDEN_PLOT.x) < GARDEN_PLOT.size / 2);
    assert.ok(Math.abs(p.z - GARDEN_PLOT.z) < GARDEN_PLOT.size / 2);
    assert.ok(distanceToPaths(p.x, p.z) > 1.5, `cell at ${p.x},${p.z} is too close to a path`);
  }
  assert.ok(corners[1].x > corners[0].x && corners[2].z > corners[0].z);
  assert.ok(distanceToPaths(BANDSTAND.x, BANDSTAND.z) - 2.7 > 1.3, 'the bandstand stays off the paths');
});

test('the plot rebuilds only when the garden changes, and merges its pieces', () => {
  const scene = new THREE.Scene();
  const plot = buildGardenPlot(scene, GARDEN_PLOT);
  const placed = [
    { id: 'a', itemId: 'note-tree', cell: [1, 1] }, { id: 'b', itemId: 'flower-patch', cell: [2, 1] },
    { id: 'c', itemId: 'crystal', stored: true }, { id: 'd', itemId: 'nope', cell: [3, 3] },
  ];
  assert.equal(plot.sync(placed), true);
  assert.equal(plot.count, 2);
  assert.equal(plot.sync(placed.map((p) => ({ ...p }))), false);
  // Many pieces still make only one mesh per material.
  const many = [];
  for (let c = 0; c < GRID; c++) for (let r = 0; r < GRID; r++) many.push({ id: `${c}${r}`, itemId: BUILDABLES[(c + r) % BUILDABLES.length].id, cell: [c, r] });
  assert.equal(plot.sync(many), true);
  assert.equal(plot.count, GRID * GRID);
  assert.ok(plot.meshes < 60, `${plot.meshes} meshes`);
  assert.equal(gardenKey([]), '');
  plot.sync([]);
  assert.equal(plot.count, 0);
});
