import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addCsp } from './scripts/csp.mjs';

// Offline play: after the build, write sw.js listing every file the game needs.
// Its cache name changes whenever any file changes, so a new version replaces
// the old cache cleanly. See src/offline.js for how the page uses it.
function offlineWorker() {
  return {
    name: 'pitchlings-offline',
    apply: 'build',
    enforce: 'post', // after Vite has made index.html, so the page counts too
    // Hash after Vite has rewritten dynamic import preload lists.
    generateBundle: { order: 'post', handler(_, bundle) {
      if (!bundle['index.html']) throw new Error('sw.js would leave out index.html');
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const pub = [];
      const walk = (dir, base = '') => {
        for (const n of readdirSync(dir)) {
          const p = join(dir, n);
          if (statSync(p).isDirectory()) walk(p, `${base}${n}/`); else pub.push(`${base}${n}`);
        }
      };
      walk('public');
      const hash = createHash('sha256');
      for (const f of files.sort()) { const b = bundle[f]; hash.update(f); hash.update(b.type === 'chunk' ? b.code : b.source); }
      for (const f of pub.sort()) { hash.update(f); hash.update(readFileSync(join('public', f))); }
      const version = hash.digest('hex').slice(0, 12);
      const list = ['./', ...[...files, ...pub].filter((f) => f !== 'sw.js').map((f) => `./${f}`)];
      const integrity = {};
      for (const url of list) {
        const file = url.slice(2) || 'index.html';
        const asset = bundle[file];
        const bytes = asset ? (asset.type === 'chunk' ? asset.code : asset.source) : readFileSync(join('public', file));
        integrity[url] = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
      }
      const source = readFileSync('src/sw-template.js', 'utf8')
        .replace('/* build integrity */ {}', JSON.stringify(integrity))
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(list));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    } },
  };
}

// Content-Security-Policy for the built game only (GREV v2, Z.ai #5); the
// policy and the page edit live in scripts/csp.mjs so tests can read them.
function contentSecurityPolicy() {
  return { name: 'pitchlings-csp', apply: 'build', transformIndexHtml: addCsp };
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

export default defineConfig({
  base: './',
  // The game's version, read from package.json (main.js shows it on the test handle).
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [offlineWorker(), contentSecurityPolicy()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
});
