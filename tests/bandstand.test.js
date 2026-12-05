// The plaza Bandstand and the 3D garden plot: song timing (shared with the
// Creature Composer), which songs the bandstand offers, and that the plot and
// the bandstand fit the island without touching a path.
import test from 'node:test';
import assert from 'node:assert/strict';
import { songNotes, songLength, playableSong, STARTER_SONG, starterSong, bandstandSongs, STEPS, BAR, GUESTS, secondsPerStep } from '../src/park/song.js';
import { activityById, validateCatalog } from '../src/park/catalog.js';
import { NODES, GARDEN_PLOT, PATH_WIDTH, nodeById, route } from '../src/world/paths.js';
import { distanceToPaths, stationSide } from '../src/world/scene.js';
import { createWorldGarden, cellCentre } from '../src/world/garden3d.js';
import { GRID } from '../src/game/settlement.js';
import * as THREE from 'three';

const song = { id: 's1', name: 'Test', bpm: 120, melody: [0, 2, 4, 7, null, 4, 2, 0, 1, 3, 5, 7, 6, 4, 1, 0], chords: ['I', 'IV', 'V', 'I'], voices: ['arpeggio', 'harmony'] };

test('a song plays one step per beat and one chord per four-step bar', () => {
  const notes = songNotes(song, { start: 0 });
  const step = secondsPerStep(120);
  assert.equal(step, 0.5);
  const tune = notes.filter((n) => n.part === 'tune');
  const chords = notes.filter((n) => n.part === 'chords');
  assert.equal(tune.length, 15, 'the empty step plays nothing');
  assert.equal(chords.length, 4 * 3, 'four triads');
  for (let bar = 0; bar < 4; bar++) {
    const c = chords.filter((n) => n.step === bar * BAR);
    assert.equal(c.length, 3);
    assert.ok(c.every((n) => n.when === bar * BAR * step && Math.abs(n.dur - BAR * step * 0.95) < 1e-9), `bar ${bar + 1} chord starts with its first step`);
  }
  // Nothing is still sounding after the song ends (the old timing ran the last two chords past the tune).
  const end = Math.max(...notes.map((n) => n.when + n.dur));
  assert.ok(end <= songLength(song, { start: 0 }) + 1e-9);
  assert.equal(songLength(song, { start: 0 }), STEPS * step);
});

test('the bandstand can play a song in another key without changing it', () => {
  const a = songNotes(song, { transpose: 0 });
  const b = songNotes(song, { transpose: -3 });
  assert.deepEqual(b.map((n) => n.midi + 3), a.map((n) => n.midi));
  assert.deepEqual(b.map((n) => n.when), a.map((n) => n.when));
});

test('odd saved songs are skipped, never played or thrown on', () => {
  assert.equal(playableSong(null), false);
  assert.equal(playableSong({ melody: [null, null] }), false);
  assert.equal(playableSong({ melody: [99, -1, 'x'] }), false);
  assert.equal(playableSong(song), true);
  assert.deepEqual(songNotes({ melody: [99, 2, 'x'], chords: ['nope'], bpm: 'fast' }, { start: 0 }).filter((n) => n.part === 'tune').map((n) => n.step), [1]);
});

test('the bandstand offers its own tune first, then the saved songs that have notes', () => {
  assert.equal(playableSong(STARTER_SONG), true);
  assert.equal(STARTER_SONG.melody.length, STEPS);
  const none = () => false;
  assert.deepEqual(starterSong(none).voices, GUESTS, 'guests play before you have musical friends');
  const friends = (id) => id === 'pentatonic' || id === 'octave';
  assert.deepEqual(new Set(starterSong(friends).voices), new Set(['pentatonic', 'octave']));
  const state = { compositions: [song, { id: 'empty', name: 'Empty', melody: Array(16).fill(null), chords: [], voices: [] }] };
  const list = bandstandSongs(state, none);
  assert.deepEqual(list.map((s) => s.id), ['starter', 's1']);
  assert.deepEqual(bandstandSongs({}, none).map((s) => s.id), ['starter'], 'an old save with no songs still works');
});

test('the Bandstand is a station at the plaza, on the way to the garden', () => {
  const a = activityById('bandstand');
  assert.equal(a.engine, 'bandstand');
  assert.equal(a.zone, 'settlement');
  assert.deepEqual(validateCatalog(), []);
  const n = NODES.find((x) => x.activity === 'bandstand');
  assert.ok(n && n.kind === 'station');
  assert.ok(Math.hypot(n.x, n.z) < 7, 'beside Tonic Plaza');
  assert.deepEqual(route('plaza', 'garden').nodes, ['plaza', 'st-bandstand', 'garden']);
});

test('the garden plot sits off every path and inside the island', () => {
  assert.equal(GARDEN_PLOT.cells, GRID);
  const clear = PATH_WIDTH / 2 + 0.55 + 0.2; // the path, its fence, a little grass
  for (let c = 0; c < GRID; c++) {
    for (let r = 0; r < GRID; r++) {
      const p = cellCentre([c, r]);
      const half = GARDEN_PLOT.cell / 2;
      for (const [dx, dz] of [[-half, -half], [half, -half], [-half, half], [half, half]]) {
        assert.ok(distanceToPaths(p.x + dx, p.z + dz) > clear, `cell ${c},${r} corner is clear of the paths`);
        assert.ok(Math.hypot(p.x + dx, p.z + dz) < 48);
      }
    }
  }
  // The garden station's platform stands beside the plot, not on it; the bandstand is across the path.
  const x1 = GARDEN_PLOT.x0 + GRID * GARDEN_PLOT.cell, z1 = GARDEN_PLOT.z0 + GRID * GARDEN_PLOT.cell;
  const gap = (q) => Math.hypot(Math.max(GARDEN_PLOT.x0 - q.x, 0, q.x - x1), Math.max(GARDEN_PLOT.z0 - q.z, 0, q.z - z1));
  const gardenPad = stationSide(nodeById('garden'));
  assert.ok(gardenPad.x > 0 && gap(gardenPad) > 1.75, `garden platform beside the plot (${gap(gardenPad).toFixed(2)} m)`);
  assert.ok(stationSide(nodeById('st-bandstand')).x < 0);
});

test('the 3D garden shows what is placed, merged into a few draw calls', () => {
  const scene = new THREE.Scene();
  const g = createWorldGarden(scene);
  assert.equal(g.sync([]), false, 'an empty garden draws nothing new');
  const placed = [
    { id: 'a', itemId: 'note-tree', cell: [0, 0] }, { id: 'b', itemId: 'flower-patch', cell: [3, 3] },
    { id: 'c', itemId: 'fifths-lantern', cell: [6, 6] }, { id: 'd', itemId: 'crystal', stored: true },
    { id: 'e', itemId: 'retired-item', cell: [2, 2] },
  ];
  assert.equal(g.sync(placed), true);
  assert.equal(g.count, 3, 'stored and unknown items are not drawn');
  assert.equal(g.sync(placed), false, 'nothing changed, nothing rebuilt');
  let meshes = 0;
  g.root.traverse((o) => { if (o.isMesh) meshes++; });
  assert.ok(meshes <= 12, `few draw calls (${meshes})`);
  // Every item stands inside its own cell's neighbourhood.
  const box = new THREE.Box3().setFromObject(g.root);
  const x1 = GARDEN_PLOT.x0 + GRID * GARDEN_PLOT.cell;
  const z1 = GARDEN_PLOT.z0 + GRID * GARDEN_PLOT.cell;
  assert.ok(box.min.x > GARDEN_PLOT.x0 - 0.5 && box.max.x < x1 + 0.5 && box.min.z > GARDEN_PLOT.z0 - 0.5 && box.max.z < z1 + 0.5);
  assert.equal(g.sync([]), true);
  assert.equal(g.count, 0);
});
