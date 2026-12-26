// Pitchlings zero-dependency static server.
// Usage: npm run build && npm run serve  (then open http://localhost:8080)
// Serves ./dist if present, otherwise the project root (for source-mode testing).
// Round 5 (Claude Duet, 2026-12-23): a path is served only when it is really inside the folder being served. Before,
// a neighboring folder whose name starts the same (dist-old next to dist) could be read, and in source mode the
// whole project was open, .git included. Hidden files and folders, node_modules, and links that lead outside are
// now refused, and an error never shows its details.
import { createServer } from 'node:http';
import { readFile, stat, realpath } from 'node:fs/promises';
import { join, extname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
};

// The folder to serve: dist when it exists, otherwise the project itself.
export async function pickRoot(projectRoot) {
  const dist = join(projectRoot, 'dist');
  try {
    if ((await stat(dist)).isDirectory()) return dist;
  } catch { /* no dist yet */ }
  return projectRoot;
}

// True when `child` is `parent` itself or really inside it (not a sibling that only shares the start of its name).
export function inside(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

// Never served from source mode or a build: hidden files and folders (.git, .env), and node_modules.
const blocked = (rel) => rel.split(/[\\/]/).some((part) => part.startsWith('.') || part === 'node_modules');

export function createPitchlingsServer(serveRoot) {
  const top = resolve(serveRoot);
  const send = (res, code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text); };
  return createServer(async (req, res) => {
    try {
      let urlPath;
      try { urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 400, 'Bad request'); }
      if (urlPath.includes('\0')) return send(res, 400, 'Bad request');
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = resolve(top, '.' + sep + urlPath.replace(/^[\\/]+/, ''));
      if (!inside(top, filePath) || blocked(relative(top, filePath))) return send(res, 403, 'Forbidden');
      let data, real;
      try {
        real = await realpath(filePath);
        if (!inside(await realpath(top), real)) return send(res, 403, 'Forbidden'); // a link that leads outside
        data = await readFile(real);
      } catch {
        // SPA-ish fallback to index.html for unknown non-asset paths
        if (!extname(urlPath)) {
          data = await readFile(join(top, 'index.html'));
          res.writeHead(200, { 'Content-Type': MIME['.html'] });
          res.end(data);
          return;
        }
        return send(res, 404, 'Not found');
      }
      const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': 'no-cache',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      });
      res.end(data);
    } catch {
      send(res, 500, 'Server error');
    }
  });
}

const here = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === here) {
  const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
  const serveRoot = await pickRoot(root);
  const PORT = Number(process.env.PORT || 8080);
  const HOST = process.env.HOST || '127.0.0.1';
  createPitchlingsServer(serveRoot).listen(PORT, HOST, () => {
    console.log(`Pitchlings serving ${serveRoot}`);
    const onlyHere = ['127.0.0.1', '::1', 'localhost'].includes(HOST);
    console.log(`Open http://${HOST}:${PORT}/ on this machine${onlyHere ? '. To open it from a phone, start with HOST=0.0.0.0' : ' (or its LAN IP from a phone on the same network)'}.`);
  });
}
