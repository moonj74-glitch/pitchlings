// Runs the browser checks against the built game (dist/), one script at a time.
// It starts its own static server on a free port and stops it afterwards.
//
//   npm run build && npm run e2e                 all scripts
//   npm run e2e -- newplayer sound              only these
//
// Needs Playwright with Chromium (`require('playwright')`). Scripts write
// screenshots and logs to e2e/out/ (not committed). Software WebGL is slow, so a
// full run takes about an hour; scripts are run one after another on purpose,
// because the timing games need the processor to themselves.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, createWriteStream, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
// Order: quickest, most important first. [name, ...args]
const ALL = [
  ['newplayer', 'portrait'], ['newplayer', 'landscape'], ['newplayer', 'se'], ['newplayer', 'desktop'],
  ['sound'], ['starfall', 'portrait'], ['starfall', 'se'], ['starfall', 'landscape'],
  ['fold', 'portrait'], ['fold', 'se'], ['fold', 'landscape'],
  ['modes', '390', '844'], ['regression'], ['stations'], ['journey'],
  ['phone', 'portrait'], ['phone', 'landscape'], ['phone', 'se'], ['keyboard'], ['key-release'], ['comfort'], ['answer'], ['timing'], ['tap-time'], ['held-key'], ['perf'], ['offline'], ['jam'], ['bandstand'], ['bandstand-short'], ['two-windows'], ['code-check'],
];
const wanted = process.argv.slice(2);
// A script that is not in the list above runs with no arguments; a name that is no script at all is an error, never "All 0 passed".
const extra = wanted.filter((n) => !ALL.some(([a]) => a === n));
const unknown = extra.filter((n) => !/^[\w-]+$/.test(n) || !existsSync(path.join(here, `${n}.cjs`)));
if (unknown.length) { console.error(`No such script: ${unknown.join(', ')}`); process.exit(1); }
const list = wanted.length ? [...ALL.filter(([n]) => wanted.includes(n)), ...extra.map((n) => [n])] : ALL;

const freePort = () => new Promise((resolve) => { const s = createServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const port = await freePort();
const server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }

const out = path.join(here, 'out');
mkdirSync(out, { recursive: true });
const summary = [];
for (const [name, ...args] of list) {
  const tag = [name, ...args].join('-');
  const t0 = Date.now();
  const log = createWriteStream(path.join(out, `${tag}.log`));
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(here, `${name}.cjs`), ...args], { cwd: here, env: { ...process.env, PITCHLINGS_URL: url } });
    child.stdout.pipe(log); child.stderr.pipe(log);
    let text = '';
    child.stdout.on('data', (d) => { text += d; });
    child.on('close', (c) => resolve({ c, text }));
  });
  // A script reports trouble by exiting non-zero, or with a FAILED / CRASH / FAIL line or a ✗ mark.
  const bad = code.c !== 0 || /(^|\n)(FAILED|CRASH|FAIL )|✗/.test(code.text) || /"errors":\s*\[\s*"/.test(code.text) || /errors \["/.test(code.text);
  summary.push({ script: tag, ok: !bad, seconds: Math.round((Date.now() - t0) / 1000) });
  console.log(`${bad ? '✗' : '✓'} ${tag} (${Math.round((Date.now() - t0) / 1000)} s) — log: e2e/out/${tag}.log`);
}
server.kill();
const failed = summary.filter((s) => !s.ok);
console.log(failed.length ? `\n${failed.length} of ${summary.length} need a look: ${failed.map((s) => s.script).join(', ')}` : `\nAll ${summary.length} passed.`);
process.exit(failed.length ? 1 : 0);
