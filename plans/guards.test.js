import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, memoryBackend, loadSave, loadState, saveState, SAVE_KEY } from '../src/core/storage.js';
import { restoreBackup, BEFORE_RESTORE_KEY } from '../src/park/backup.js';
import { installDom, installClock } from '../tests/helpers/challengeDom.js';
import { startChallenge } from '../src/game/challenges.js';
import { recordRound, difficultyLevel } from '../src/game/stats.js';

test('failed first read: background, input and periodic writes leave exact bytes alone', () => {
  const db = memoryBackend();
  const original = defaultState();
  original.resources.notes = 42;
  saveState(original, db);
  const raw = db.getItem(SAVE_KEY);
  let blocked = true;
  const store = { ...db, getItem(key) { if (blocked) throw Error('read'); return db.getItem(key); } };
  const { state } = loadSave(store);
  blocked = false;
  for (const n of [0, 1, 2]) {
    state.resources.notes = n;
    assert.equal(saveState(state, store), false);
    assert.equal(db.getItem(SAVE_KEY), raw);
  }
});

test('a failed read can recover if a subsequent read proves the slot empty', () => {
  const db = memoryBackend();
  const { state } = loadSave({getItem(){throw Error('read')}});
  state.resources.notes = 7;
  assert.equal(saveState(state, db), true);
  assert.equal(loadState(db).resources.notes, 7);
});

test('wrong recovery bytes block replacement even when setItem returns', () => {
  const db = memoryBackend();
  const old = defaultState();
  old.resources.notes = 42;
  saveState(old, db);
  const store = { ...db, setItem(k, v) { db.setItem(k, k === BEFORE_RESTORE_KEY ? 'incomplete' : v); } };
  assert.equal(restoreBackup(store, defaultState()), false);
  assert.equal(loadState(db).resources.notes, 42);
});

test('strict preflight catches even an idle stale window before a restore', () => {
  const store = memoryBackend();
  saveState(defaultState(), store);
  const stale = loadState(store);
  const newer = loadState(store);
  newer.resources.notes = 99;
  saveState(newer, store);
  assert.equal(saveState(stale, store, true), false);
  assert.equal(loadState(store).resources.notes, 99);
});

test('a concurrent edit during backup is not overwritten', () => {
  const db = memoryBackend();
  saveState(defaultState(), db);
  const newer = defaultState();
  newer.resources.notes = 99;
  const store = { ...db, setItem(k,v) {
    db.setItem(k,v);
    if (k === BEFORE_RESTORE_KEY) db.setItem(SAVE_KEY,JSON.stringify(newer));
  }};
  assert.equal(restoreBackup(store,defaultState()),false);
  assert.equal(loadState(db).resources.notes,99);
});

test('a running but frozen Note Names clock cannot score; a real advance can', t => {
  const doc = installDom(t);
  installClock(t);
  t.mock.method(Math,'random',()=>0);
  const state = defaultState();
  const audio = { state:'running',currentTime:0 };
  const engine = { ctx:audio, playNote(){}, stopAll(){}, now:()=>audio.currentTime };
  const close = startChallenge({id:'test',name:'Test',challenge:{type:'noteId',rounds:2}},
    {engine,state,save(){},toast(){},setFrozen(){}});
  doc.cleanups.push(close);
  const body = doc.getElementById('ch-body');
  const answer = () => {
    body.querySelector('.note-grid').children[0].click();
    body.querySelector('.octave-row').children[0].click();
    body.querySelector('.check-btn').click();
  };
  answer();
  assert.equal(state.stats.noteId.rounds,0);
  body.querySelector('.play-btn').click();
  audio.currentTime = 1.5;
  answer();
  assert.equal(state.stats.noteId.correct,1);
});

test('adaptive history does not alter the serialized stats format',()=>{
  const s=defaultState();
  const keys=Object.keys(s.stats.noteId);
  for(let i=0;i<30;i++) recordRound(s,'noteId',{correct:i<20,responseMs:500});
  assert.equal(difficultyLevel(s,'noteId'),1);
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(s)).stats.noteId),keys);
  assert.equal(s.stats.noteId.rounds,30);
  assert.equal(s.stats.noteId.correct,20);
});
