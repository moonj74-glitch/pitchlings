// Collection book: caught creatures show their real SVG portrait, uncaught
// show the ??? placeholder — a review concern from the integration pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers/challengeDom.js';
import { UI } from '../src/ui/ui.js';
import { defaultState } from '../src/core/storage.js';

function setup(t, collection) {
  const doc = installDom(t);
  const state = defaultState();
  state.collection = collection;
  const ctx = {
    engine: {}, state, save() {}, toast() {},
    playCreatureDemo() {}, onRewards() {},
    toggleBuild() {}, resetCamera() {}, toggleSound() {}, setUIBlocked() {},
  };
  const ui = new UI(ctx);
  ui.showCollection();
  return { doc, state };
}

test('caught creature card renders the chunky illustration, unmet ones sleep', (t) => {
  const { doc } = setup(t, [{ uid: 'c1', speciesId: 'staccato', rarity: 'rare', caughtAt: 1, source: 'rhythm', performance: 0.9 }]);
  const grid = doc.getElementById('collection-grid');
  const cards = grid.children;
  const staccatoCard = cards.find((c) => c.innerHTML.includes('Staccato'));
  const arpeggioCard = cards.find((c) => c.innerHTML.includes('Arpeggio'));
  assert.ok(staccatoCard, 'staccato card exists');
  assert.match(staccatoCard.innerHTML, /class="chunky ck-staccato awake/, 'caught card uses the awake illustration');
  assert.match(staccatoCard.innerHTML, /aria-label="Staccato"/);
  assert.match(staccatoCard.innerHTML, /rare/, 'rarity shown');
  assert.ok(arpeggioCard, 'uncaught card exists');
  assert.match(arpeggioCard.innerHTML, /chunky ck-arpeggio asleep/, 'unmet creature shown asleep');
  assert.match(arpeggioCard.innerHTML, /not met yet/);
  assert.match(arpeggioCard.className, /unknown/);
});

test('collection count reflects unique caught species', (t) => {
  const { doc } = setup(t, [
    { uid: 'c1', speciesId: 'staccato', rarity: 'common', caughtAt: 1, source: 'rhythm', performance: 0.5 },
    { uid: 'c2', speciesId: 'staccato', rarity: 'rare', caughtAt: 2, source: 'rhythm', performance: 0.9 },
  ]);
  assert.match(doc.getElementById('collection-count').textContent, /1\//);
});
