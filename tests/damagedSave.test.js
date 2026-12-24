// Finding P1 (merge review, Dec 23): a save the game can't read was replaced by a new
// game with no copy kept. These tests pin the repair: the exact text is set aside first.
// Finding P2 (two tabs, last save wins) is recorded below as a todo: its repair waits for
// Jason's ruling on the shared save-protection kit, so no second approach is built here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadState, saveState, saveConflicted, SAVE_KEY, DAMAGED_PREFIX, defaultState } from '../src/core/storage.js';

// Like the game's memoryBackend, plus length and key() so the tests can list what was set aside.
function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
  };
}

function rich() {
  const s = defaultState();
  s.resources.shards = 500;
  s.collection.push({ uid: 'u1', speciesId: 'hummer', rarity: 'rare', caughtAt: 1, source: 'test' });
  return s;
}

const asideKeys = (store) => {
  const out = [];
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i);
    if (k.startsWith(DAMAGED_PREFIX)) out.push(k);
  }
  return out;
};

test('P1: a save cut short is set aside exactly before a new game is saved over it', () => {
  const store = memoryBackend();
  const whole = JSON.stringify(rich());
  const cut = whole.slice(0, whole.length - 40);
  store.setItem(SAVE_KEY, cut);
  const state = loadState(store);
  assert.equal(state.resources.shards, 0); // the game still starts
  assert.equal(saveState(state, store), true);
  const keys = asideKeys(store);
  assert.equal(keys.length, 1);
  assert.equal(store.getItem(keys[0]), cut); // byte-for-byte copy of the damaged text
});

test('P1: text that parses but is not a save (a number, null, a list) is set aside too', () => {
  for (const bad of ['123', 'null', '[1,2]', '"text"']) {
    const store = memoryBackend();
    store.setItem(SAVE_KEY, bad);
    loadState(store);
    assert.deepEqual(asideKeys(store).map((k) => store.getItem(k)), [bad]);
  }
});

test('P1: if the copy cannot be made, the damaged save is never written over', () => {
  const inner = memoryBackend();
  const store = {
    getItem: (k) => inner.getItem(k),
    setItem: (k, v) => { if (k.startsWith(DAMAGED_PREFIX)) throw new Error('QuotaExceededError'); inner.setItem(k, v); },
    removeItem: (k) => inner.removeItem(k),
    get length() { return inner.length; },
    key: (i) => inner.key(i),
  };
  inner.setItem(SAVE_KEY, '{"version":1,"resources":{"shards":5');
  const state = loadState(store);
  assert.equal(saveState(state, store), false);
  assert.equal(inner.getItem(SAVE_KEY), '{"version":1,"resources":{"shards":5');
});

test('P1: a readable save is loaded as before and nothing is set aside', () => {
  const store = memoryBackend();
  store.setItem(SAVE_KEY, JSON.stringify(rich()));
  const state = loadState(store);
  assert.equal(state.resources.shards, 500);
  assert.equal(state.collection.length, 1);
  assert.equal(saveState(state, store), true);
  assert.deepEqual(asideKeys(store), []);
});

test('P1: no save at all starts a new game with nothing set aside', () => {
  const store = memoryBackend();
  assert.equal(loadState(store).resources.shards, 0);
  assert.deepEqual(asideKeys(store), []);
});

test('PL-1: two tabs - a stale tab must not erase newer progress, even when it never heard of the other', () => {
  const store = memoryBackend();
  store.setItem(SAVE_KEY, JSON.stringify(defaultState()));
  const tabB = loadState(store);       // opened first
  const tabA = loadState(store);
  tabA.resources.shards = 300;
  saveState(tabA, store);              // tab A earns progress
  tabB.settings.muted = true;
  assert.equal(saveState(tabB, store), false); // tab B changes a setting later: refused, and it knows why
  assert.equal(saveConflicted(tabB), true);
  assert.equal(saveState(tabA, store), true);  // the newer tab goes on saving
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)).resources.shards, 300);
});

test('PL-1: a window that only sits open writes nothing, so the window in use goes on saving', () => {
  const store = memoryBackend();
  store.setItem(SAVE_KEY, JSON.stringify(rich()));
  const idle = loadState(store);
  const used = loadState(store);
  const before = store.getItem(SAVE_KEY);
  idle.playTimeMs += 10000;            // the ten-second timer in a window nobody touches
  assert.equal(saveState(idle, store), true);
  assert.equal(store.getItem(SAVE_KEY), before);
  used.playTimeMs += 20000;
  used.resources.shards = 300;
  assert.equal(saveState(used, store), true);
  const kept = JSON.parse(store.getItem(SAVE_KEY));
  assert.equal(kept.resources.shards, 300);
  assert.equal(kept.playTimeMs, used.playTimeMs); // play time is kept with the next real change
  idle.playTimeMs += 10000;
  assert.equal(saveState(idle, store), true);     // nothing to lose there: no write, no conflict
  assert.equal(saveConflicted(idle), false);
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)).resources.shards, 300);
});
