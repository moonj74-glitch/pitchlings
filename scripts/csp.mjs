// Content-Security-Policy for the built game (GREV v2, Z.ai #5). vite.config.js
// adds it to dist/index.html; the dev server is left alone so its live reload
// keeps working. Everything the game loads is its own file. blob: is for the
// microphone's AudioWorklet (src/audio/pitchDetect.js) and the backup
// download, data: for the emoji page icon and creature portraits, and inline
// styles for the style="" attributes the panels use. Nothing may load from
// another site, and inline <script> is not allowed (the game has none).
export const CSP = [
  "default-src 'self'",
  "script-src 'self' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

// Put the policy right after <meta charset>, before any script or stylesheet.
export function addCsp(html) {
  const anchor = '<meta charset="UTF-8" />';
  if (!html.includes(anchor) || html.includes('http-equiv="Content-Security-Policy"')) return html;
  return html.replace(anchor, `${anchor}\n  <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
}
