// Pitchlings zero-dependency static server.
// Usage: npm run build && npm run serve  (then open http://localhost:8080)
// Serves ./dist if present, otherwise the project root (for source-mode testing).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const dist = join(root, 'dist');
let serveRoot = root;
try {
  const s = await stat(dist);
  if (s.isDirectory()) serveRoot = dist;
} catch { /* no dist yet */ }

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';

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

const server = createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (urlPath === '/') urlPath = '/index.html';
    const filePath = normalize(join(serveRoot, urlPath));
    if (!filePath.startsWith(serveRoot)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    let data;
    try {
      data = await readFile(filePath);
    } catch {
      // SPA-ish fallback to index.html for unknown non-asset paths
      if (!extname(urlPath)) {
        data = await readFile(join(serveRoot, 'index.html'));
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(data);
        return;
      }
      res.writeHead(404).end('Not found');
      return;
    }
    const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    });
    res.end(data);
  } catch (err) {
    res.writeHead(500).end(String(err));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Pitchlings serving ${serveRoot}`);
  console.log(`Open http://${HOST}:${PORT}/ on this machine (or your LAN IP on the same network for a phone).`);
});
