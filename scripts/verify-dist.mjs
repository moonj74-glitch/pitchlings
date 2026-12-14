// Deployment-readiness check for the built static site (no services needed).
// Run after `npm run build`:  npm run verify:dist
// Checks that dist/ is a self-contained static site that works from any
// folder of an HTTPS host: every referenced asset exists, all paths are
// relative, nothing loads from other origins, no source maps or secret-like
// strings shipped, and the size stays small enough for a phone.
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const problems = [];
const fail = (m) => problems.push(m);

if (!existsSync(join(dist, 'index.html'))) {
  console.error('verify-dist: dist/index.html is missing — run `npm run build` first.');
  process.exit(1);
}

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p); else files.push(p);
  }
};
walk(dist);
const rel = (p) => p.slice(dist.length + 1);

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
for (const u of refs) {
  if (/^(https?:)?\/\//.test(u)) fail(`index.html loads from another origin: ${u}`);
  else if (u.startsWith('/')) fail(`index.html uses a root-absolute path (breaks in a sub-folder): ${u}`);
  else if (!existsSync(join(dist, u.split('?')[0]))) fail(`index.html references a missing file: ${u}`);
}
if (!refs.some((u) => u.endsWith('.js'))) fail('index.html references no script');
if (!refs.some((u) => u.endsWith('.css'))) fail('index.html references no stylesheet');
if (!/<meta http-equiv="Content-Security-Policy"/.test(html)) fail('index.html has no Content-Security-Policy');
if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) fail('index.html has an inline script (the Content-Security-Policy blocks it)');

let total = 0;
let gz = 0;
const SECRET = [/sk-[A-Za-z0-9]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /ghp_[A-Za-z0-9]{30,}/, /AKIA[0-9A-Z]{16}/, /api[_-]?key\s*[:=]\s*["'][^"']{12,}/i];
for (const f of files) {
  total += statSync(f).size;
  gz += gzipSync(readFileSync(f)).length;
  if (f.endsWith('.map')) fail(`source map shipped: ${rel(f)}`);
  if (/\.(js|css|html)$/.test(f)) {
    const text = readFileSync(f, 'utf8');
    for (const re of SECRET) if (re.test(text)) fail(`secret-like string in ${rel(f)} (${re})`);
    if (/\.js$/.test(f) && /import\s*\(?\s*["']https?:/.test(text)) fail(`${rel(f)} imports from another origin`);
  }
}
// Budget on what a phone downloads (gzip, as static hosts serve it). The 3D
// world's engine (three.js) is loaded as its own chunk behind the title screen.
const BUDGET = 350 * 1024;
if (gz > BUDGET) fail(`dist is ${(gz / 1024).toFixed(0)} kB gzipped, over the ${BUDGET / 1024} kB phone budget`);

const hosting = join(root, '.openai', 'hosting.json');
if (existsSync(hosting)) {
  const dir = JSON.parse(readFileSync(hosting, 'utf8'))?.static?.directory;
  if (dir !== 'dist') fail(`.openai/hosting.json static.directory is "${dir}", expected "dist"`);
}

if (problems.length) {
  console.error(`verify-dist: ${problems.length} problem(s)\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log(`verify-dist: OK — ${files.length} files, ${(total / 1024).toFixed(0)} kB (${(gz / 1024).toFixed(0)} kB gzipped), relative paths, no external loads, no source maps, no secret-like strings.`);
for (const f of files.sort()) console.log(`  ${rel(f)}  ${(statSync(f).size / 1024).toFixed(1)} kB`);
