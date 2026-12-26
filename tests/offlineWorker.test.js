// The offline worker's page rule, run in Node with a stand-in cache and network (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SW = fs.readFileSync(new URL('../src/sw-template.js', import.meta.url), 'utf8').replace('__FILES__', '[]');
const answer = (status, body) => ({ status, ok: status < 300, body, clone() { return this; } });

async function open(kept, network) {
  const on = {}, puts = [];
  const caches = { match: async () => kept, open: async () => ({ put: (k, v) => puts.push(v.body) }) };
  const self = { addEventListener: (n, f) => { on[n] = f; }, location: { origin: 'https://x.test' } };
  vm.runInNewContext(SW, { self, caches, URL, fetch: network });
  let got; on.fetch({ request: { method: 'GET', url: 'https://x.test/', mode: 'navigate' }, respondWith: (p) => { got = p; } });
  return { got: await got, puts };
}

test('a page opens from the saved copy when the server has an error or cannot be reached', async () => {
  const kept = answer(200, 'saved');
  for (const status of [500, 502, 503]) {
    const r = await open(kept, async () => answer(status, 'error'));
    assert.equal(r.got.body, 'saved'); assert.deepEqual(r.puts, []);
  }
  assert.equal((await open(kept, async () => { throw new TypeError('offline'); })).got.body, 'saved');
});

test('a good page is shown, and never kept on its own: only the install keeps a page, with its files; an error with nothing saved, or a missing page, is shown as it is', async () => {
  const fresh = await open(answer(200, 'saved'), async () => answer(200, 'new'));
  assert.equal(fresh.got.body, 'new'); assert.deepEqual(fresh.puts, []);
  assert.equal((await open(undefined, async () => answer(503, 'error'))).got.status, 503);
  assert.equal((await open(answer(200, 'saved'), async () => answer(404, 'gone'))).got.status, 404);
});
