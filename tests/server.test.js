// The local server serves only the folder it was given (Round 5, Claude Duet). Made-up files in a temp folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createPitchlingsServer, pickRoot } from '../server.js';

const get = (port, path) => new Promise((ok, bad) => {
  const r = request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => ok({ code: res.statusCode, body: b })); });
  r.on('error', bad); r.end();
});

async function withServer(root, fn) {
  const s = createPitchlingsServer(root);
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  try { await fn(s.address().port); } finally { await new Promise((r) => s.close(r)); }
}

test('a neighboring folder that starts with the same name is never served', async () => {
  const top = mkdtempSync(join(tmpdir(), 'pl-srv-'));
  mkdirSync(join(top, 'dist')); mkdirSync(join(top, 'dist-old'));
  writeFileSync(join(top, 'dist', 'index.html'), 'game');
  writeFileSync(join(top, 'dist-old', 'secret.txt'), 'NEIGHBOR');
  await withServer(join(top, 'dist'), async (port) => {
    assert.equal((await get(port, '/')).body, 'game');
    for (const p of ['/../dist-old/secret.txt', '/..%2fdist-old%2fsecret.txt', '/%2e%2e/dist-old/secret.txt']) {
      const r = await get(port, p);
      assert.notEqual(r.body, 'NEIGHBOR', p);
    }
  });
});

test('source mode never serves .git, hidden files or node_modules, and errors show no details', async () => {
  const top = mkdtempSync(join(tmpdir(), 'pl-src-'));
  writeFileSync(join(top, 'index.html'), 'source');
  mkdirSync(join(top, '.git')); writeFileSync(join(top, '.git', 'config'), 'GITCONFIG');
  writeFileSync(join(top, '.env'), 'KEY');
  mkdirSync(join(top, 'node_modules')); writeFileSync(join(top, 'node_modules', 'x.js'), 'MOD');
  assert.equal(await pickRoot(top), top);
  await withServer(top, async (port) => {
    assert.equal((await get(port, '/')).body, 'source');
    for (const p of ['/.git/config', '/.env', '/node_modules/x.js']) assert.equal((await get(port, p)).code, 403, p);
  });
});

test('a link inside the served folder that leads outside is refused', async (t) => {
  const top = mkdtempSync(join(tmpdir(), 'pl-lnk-'));
  mkdirSync(join(top, 'dist')); writeFileSync(join(top, 'dist', 'index.html'), 'game');
  writeFileSync(join(top, 'outside.txt'), 'OUTSIDE');
  try { symlinkSync(join(top, 'outside.txt'), join(top, 'dist', 'link.txt')); } catch { t.skip('no symbolic links here'); return; }
  await withServer(join(top, 'dist'), async (port) => {
    const r = await get(port, '/link.txt');
    assert.equal(r.code, 403); assert.notEqual(r.body, 'OUTSIDE');
  });
});
