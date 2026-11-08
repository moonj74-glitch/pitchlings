// Standard-music-notation model + SVG renderer for rhythm challenges.
// Pure module (Node-testable). The staff is a SINGLE percussion line: noteheads
// mean "a sound happens here", rests mean silence — pitch is never notated,
// which keeps the rhythm-vs-pitch distinction unambiguous.
//
// tokens: [{ beats: number, note: boolean }] — one entry per event, in order.

export function buildNotation(tokens, { beatsPerBar = 4 } = {}) {
  const measures = [];
  let cur = { events: [], beats: 0 };
  let index = 0;
  for (const t of tokens) {
    if (cur.beats + t.beats > beatsPerBar + 1e-9 && cur.events.length > 0) {
      measures.push(cur);
      cur = { events: [], beats: 0 };
    }
    cur.events.push({
      index: index++,
      type: t.note ? 'note' : 'rest',
      beats: t.beats,
      startBeat: cur.beats,
    });
    cur.beats += t.beats;
  }
  if (cur.events.length > 0 || measures.length === 0) measures.push(cur);
  return {
    timeSignature: `${beatsPerBar}/4`,
    beatsPerBar,
    measures,
    noteCount: tokens.filter((t) => t.note).length,
    restCount: tokens.filter((t) => !t.note).length,
    totalBeats: tokens.reduce((a, t) => a + t.beats, 0),
  };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Render the model as an SVG string. Note events get id="nev-<index>" so the
// challenge can highlight them in sync with playback; rests get id="rev-<i>".
export function renderNotationSvg(model, { beatW = 46, leftPad = 56, top = 8, staffY = 40, height = 64 } = {}) {
  const totalEvents = model.measures.reduce((a, m) => a + m.events.length, 0);
  const width = leftPad + model.beatsPerBar * beatW * model.measures.length + 16;
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="rhythm notation ${esc(model.timeSignature)}">`);
  // Time signature.
  parts.push(`<text class="ts" x="10" y="${staffY - 4}" font-size="22" font-weight="bold" fill="#f4efff">${model.beatsPerBar}</text>`);
  parts.push(`<text class="ts" x="10" y="${staffY + 18}" font-size="22" font-weight="bold" fill="#f4efff">4</text>`);
  // Staff: single line (percussion / rhythm-only).
  const staffEnd = width - 8;
  parts.push(`<line x1="${leftPad - 12}" y1="${staffY}" x2="${staffEnd}" y2="${staffY}" stroke="#f4efff" stroke-width="2.5"/>`);
  // Events + barlines.
  let m = 0;
  const measureX = [];
  for (const meas of model.measures) {
    const mx = leftPad + m * model.beatsPerBar * beatW;
    measureX.push(mx);
    parts.push(`<text class="mnum" x="${mx + 2}" y="${top + 8}" font-size="10" fill="#cfc4f5">${m + 1}</text>`);
    for (const ev of meas.events) {
      const x = mx + ev.startBeat * beatW + beatW / 2;
      if (ev.type === 'note') {
        parts.push(`<g class="nev" id="nev-${ev.index}">` +
          `<ellipse cx="${x}" cy="${staffY}" rx="6" ry="4" transform="rotate(-18 ${x} ${staffY})"/>` +
          `<line x1="${x + 5.4}" y1="${staffY - 1}" x2="${x + 5.4}" y2="${staffY - 24}" stroke-width="1.6"/>` +
          `</g>`);
      } else {
        // Rest glyphs by duration (quarter-or-longer: hanging bar; eighth: dot+slash; sixteenth: double slash).
        if (ev.beats >= 1) {
          parts.push(`<g class="rev" id="rev-${ev.index}"><rect x="${x - 6}" y="${staffY - 5}" width="12" height="5" rx="1"/></g>`);
        } else if (ev.beats >= 0.5) {
          parts.push(`<g class="rev" id="rev-${ev.index}"><circle cx="${x}" cy="${staffY - 8}" r="2.2"/><line x1="${x - 5}" y1="${staffY}" x2="${x + 5}" y2="${staffY - 16}" stroke-width="1.8"/></g>`);
        } else {
          parts.push(`<g class="rev" id="rev-${ev.index}"><line x1="${x - 6}" y1="${staffY}" x2="${x + 2}" y2="${staffY - 14}" stroke-width="1.8"/><line x1="${x - 1}" y1="${staffY}" x2="${x + 7}" y2="${staffY - 14}" stroke-width="1.8"/></g>`);
        }
      }
    }
    m++;
  }
  // Barlines (after each measure except the last gets a final double bar).
  for (let i = 0; i < measureX.length; i++) {
    const x = i === measureX.length - 1 ? width - 10 : measureX[i] + model.beatsPerBar * beatW;
    parts.push(`<line x1="${x}" y1="${top}" x2="${x}" y2="${staffY + 8}" stroke="#f4efff" stroke-width="1.6"/>`);
  }
  parts.push(`<line x1="${width - 6}" y1="${top}" x2="${width - 6}" y2="${staffY + 8}" stroke="#f4efff" stroke-width="3"/>`);
  parts.push('</svg>');
  return parts.join('');
}

export const NOTATION_CAPTION = 'single-line rhythm staff · noteheads = sounds, rests = silence · timing only (pitch not tested)';
