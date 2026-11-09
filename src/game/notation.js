// Rhythm notation model + SVG renderer for rhythm challenges.
// Pure module (Node-testable). The staff is a SINGLE percussion line with a
// neutral (percussion) clef: a notehead means "a sound starts here", a rest
// means silence. Pitch is never notated — this is rhythm-only notation and
// must not be presented as pitched staff reading.
//
// Input tokens: [{ beats: number, note: boolean }] — one per event, in order.
// For the click-based tap-back game a note's written value is the time until
// the next onset (its inter-onset interval), which is how unpitched
// percussion rhythms are conventionally written.
//
// Engraving rules applied (simple meters, quarter-note beat):
// - every written piece is a standard value (whole … sixteenth, single dots);
//   anything else is split into tied standard values;
// - nothing crosses a barline; in 4/4 a note not starting on beat 1 that
//   would cross the middle of the bar is split and tied there;
// - rests are split so they fill to the next beat before taking whole beats;
// - eighths/sixteenths inside one beat are beamed; a lone one gets a flag.
//
// The model is meter-aware (beatsPerBar) so later pitched staff reading can
// reuse the measure/duration layer with a different glyph renderer.

const EPS = 1e-6;
const near = (a, b) => Math.abs(a - b) < EPS;

// Standard written values (in quarter-note beats), longest first.
export const NOTE_VALUES = [
  { beats: 4, name: 'whole', dots: 0 },
  { beats: 3, name: 'half', dots: 1 },
  { beats: 2, name: 'half', dots: 0 },
  { beats: 1.5, name: 'quarter', dots: 1 },
  { beats: 1, name: 'quarter', dots: 0 },
  { beats: 0.75, name: 'eighth', dots: 1 },
  { beats: 0.5, name: 'eighth', dots: 0 },
  { beats: 0.25, name: 'sixteenth', dots: 0 },
];
const REST_VALUES = NOTE_VALUES.filter((v) => v.dots === 0); // undotted rests only

export function valueFor(beats) {
  return NOTE_VALUES.find((v) => near(v.beats, beats)) ?? null;
}

// Greedy split of a duration into standard values (ties between them).
function splitStandard(beats, values) {
  const out = [];
  let left = beats;
  while (left > EPS) {
    const v = values.find((x) => x.beats <= left + EPS);
    if (!v) throw new Error(`duration ${beats} is not expressible in sixteenths`);
    out.push(v);
    left -= v.beats;
  }
  return out;
}

// Break [start, start+beats) at the given boundary positions.
function cutAt(start, beats, cuts) {
  const segs = [];
  let s = start;
  const end = start + beats;
  for (const c of cuts) {
    if (c > s + EPS && c < end - EPS) { segs.push([s, c - s]); s = c; }
  }
  segs.push([s, end - s]);
  return segs;
}

function notePieces(startBeat, beats, beatsPerBar) {
  const cuts = [];
  // Show the middle of an even bar unless the note starts on the downbeat.
  if (beatsPerBar % 2 === 0 && !near(startBeat, 0)) cuts.push(beatsPerBar / 2);
  const pieces = [];
  for (const [s, b] of cutAt(startBeat, beats, cuts)) {
    const direct = valueFor(b);
    const vals = direct ? [direct] : splitStandard(b, NOTE_VALUES);
    let at = s;
    for (const v of vals) { pieces.push({ startBeat: at, beats: v.beats, value: v.name, dots: v.dots }); at += v.beats; }
  }
  pieces.forEach((p, i) => { p.tieToNext = i < pieces.length - 1; });
  return pieces;
}

function restPieces(startBeat, beats, beatsPerBar) {
  if (near(startBeat, 0) && near(beats, beatsPerBar)) {
    return [{ startBeat, beats, value: 'whole', dots: 0 }]; // whole-bar rest
  }
  const pieces = [];
  let at = startBeat;
  const end = startBeat + beats;
  while (at < end - EPS) {
    let len;
    if (!near(at, Math.round(at))) {
      // Fill up to the next beat first, aligned to the eighth grid
      // (e.g. a rest from 1e to the beat is a sixteenth then an eighth).
      const toBeat = Math.min(end, Math.floor(at + EPS) + 1) - at;
      len = near((at * 4) % 2, 1) ? Math.min(toBeat, 0.25) : toBeat;
    } else {
      // a half rest only from beat 1 or 3 of an even bar; otherwise one beat at a time
      const onHalf = beatsPerBar % 2 === 0 && near(at % (beatsPerBar / 2), 0);
      len = Math.min(end - at, onHalf && end - at >= 2 - EPS ? 2 : 1);
    }
    for (const v of splitStandard(len, REST_VALUES)) {
      pieces.push({ startBeat: at, beats: v.beats, value: v.name, dots: 0 });
      at += v.beats;
    }
  }
  return pieces;
}

export function buildNotation(tokens, { beatsPerBar = 4 } = {}) {
  const measures = [];
  let cur = { events: [], beats: 0 };
  let index = 0;
  for (const t of tokens) {
    if (!(t.beats > 0)) throw new Error('every event needs a positive duration');
    if (cur.beats + t.beats > beatsPerBar + EPS && cur.events.length > 0) {
      measures.push(cur);
      cur = { events: [], beats: 0 };
    }
    if (t.beats > beatsPerBar - cur.beats + EPS) throw new Error('an event may not cross a barline');
    const type = t.note ? 'note' : 'rest';
    const pieces = type === 'note' ? notePieces(cur.beats, t.beats, beatsPerBar) : restPieces(cur.beats, t.beats, beatsPerBar);
    cur.events.push({ index: index++, type, beats: t.beats, startBeat: cur.beats, pieces });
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

// Plain-language reading of the rhythm (accessible label / screen readers).
export function describeNotation(model) {
  const word = (p, type) => `${p.dots ? 'dotted ' : ''}${p.value}${type === 'rest' ? ' rest' : ''}`;
  const bars = model.measures.map((m) => m.events
    .map((e) => e.pieces.map((p) => word(p, e.type)).join(' tied to ')).join(', '));
  return `${model.timeSignature} rhythm, ${model.measures.length} bar${model.measures.length === 1 ? '' : 's'}: ${bars.join(' | ')}`;
}

// Beam groups: consecutive note pieces shorter than a beat that lie inside the
// same beat. Returns arrays of pieces (length >= 2 only).
export function beamGroups(measure) {
  const groups = [];
  let cur = [];
  let curBeat = null;
  const flush = () => { if (cur.length >= 2) groups.push(cur); cur = []; curBeat = null; };
  for (const ev of measure.events) {
    for (const p of ev.pieces) {
      const beat = Math.floor(p.startBeat + EPS);
      const beamable = ev.type === 'note' && p.beats < 1 - EPS && p.startBeat + p.beats <= beat + 1 + EPS;
      if (!beamable) { flush(); continue; }
      if (curBeat !== null && beat !== curBeat) flush();
      cur.push(p);
      curBeat = beat;
    }
  }
  flush();
  return groups;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;

// Horizontal space for a piece: a readable minimum plus duration-proportional.
const pieceWidth = (beats) => 20 + 36 * beats;

// Render the model as an SVG string. Each event is a <g> with
// id="nev-<index>" (notes) or id="rev-<index>" (rests) containing all of its
// tied pieces, so playback/tap highlighting addresses one musical event.
export function renderNotationSvg(model, { leftPad = 62, staffY = 48, height = 78 } = {}) {
  const STEM = 27;
  const layout = [];
  const xs = new Map(); // piece -> x
  let x = leftPad;
  for (const meas of model.measures) {
    const start = x;
    for (const ev of meas.events) {
      for (const p of ev.pieces) { xs.set(p, r1(x + 10)); x += pieceWidth(p.beats); }
    }
    const fill = model.beatsPerBar - meas.beats; // an under-full bar keeps its written length
    if (fill > EPS) x += pieceWidth(fill);
    layout.push({ start, end: x });
    x += 10;
  }
  const width = r1(x + 6);
  const parts = [];
  // Readable floor proportional to the drawing: one bar always fits a 320 px
  // phone whole; a two-bar steady beat may scroll a little.
  parts.push(`<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.round(width * 0.75)}px" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(describeNotation(model))}">`);
  // Percussion (neutral) clef + time signature.
  parts.push(`<rect class="clef" x="8" y="${staffY - 10}" width="3.5" height="20"/><rect class="clef" x="14.5" y="${staffY - 10}" width="3.5" height="20"/>`);
  parts.push(`<text class="ts" x="34" y="${staffY - 4}" font-size="22" font-weight="bold" text-anchor="middle">${model.beatsPerBar}</text>`);
  parts.push(`<text class="ts" x="34" y="${staffY + 19}" font-size="22" font-weight="bold" text-anchor="middle">4</text>`);
  parts.push(`<line class="staff" x1="4" y1="${staffY}" x2="${width - 4}" y2="${staffY}"/>`);

  model.measures.forEach((meas, m) => {
    if (model.measures.length > 1) parts.push(`<text class="mnum" x="${r1(layout[m].start)}" y="11" font-size="10">${m + 1}</text>`);
    const groups = beamGroups(meas);
    const beamed = new Set(groups.flat());
    for (const ev of meas.events) {
      const isNote = ev.type === 'note';
      const g = [];
      ev.pieces.forEach((p, i) => {
        const px = xs.get(p);
        if (!isNote) { g.push(restGlyph(p, px, staffY)); return; }
        const hollow = p.value === 'whole' || p.value === 'half';
        g.push(`<ellipse class="${hollow ? 'head hollow' : 'head'}" cx="${px}" cy="${staffY}" rx="6.6" ry="4.6" transform="rotate(-20 ${px} ${staffY})"/>`);
        if (p.value !== 'whole') g.push(`<line class="stem" x1="${r1(px + 6)}" y1="${staffY - 1.5}" x2="${r1(px + 6)}" y2="${staffY - STEM}"/>`);
        if (!beamed.has(p)) {
          const flags = p.value === 'eighth' ? 1 : p.value === 'sixteenth' ? 2 : 0;
          for (let f = 0; f < flags; f++) {
            g.push(`<path class="flag" d="M${r1(px + 6)} ${staffY - STEM + f * 6} c 2 5 9 7 7 15 c 1 -6 -3 -9 -7 -11 z"/>`);
          }
        }
        if (p.dots) g.push(`<circle class="dot" cx="${r1(px + 12)}" cy="${staffY - 3}" r="2"/>`);
        if (p.tieToNext) {
          const nx = xs.get(ev.pieces[i + 1]);
          g.push(`<path class="tie" d="M${r1(px + 2)} ${staffY + 7} Q ${r1((px + nx) / 2)} ${staffY + 16} ${r1(nx - 2)} ${staffY + 7}"/>`);
        }
      });
      parts.push(`<g class="${isNote ? 'nev' : 'rev'}" id="${isNote ? 'nev' : 'rev'}-${ev.index}">${g.join('')}</g>`);
    }
    // Beams (outside event groups because they join several events).
    const by = staffY - STEM;
    for (const grp of groups) {
      const x0 = xs.get(grp[0]) + 6, x1 = xs.get(grp[grp.length - 1]) + 6;
      parts.push(`<rect class="beam" x="${r1(x0 - 0.8)}" y="${by}" width="${r1(x1 - x0 + 1.6)}" height="4"/>`);
      // Secondary beams for sixteenths: join adjacent sixteenths, else a stub.
      grp.forEach((p, i) => {
        if (p.value !== 'sixteenth') return;
        const prev = grp[i - 1], next = grp[i + 1];
        const px = xs.get(p) + 6;
        if (next?.value === 'sixteenth') {
          parts.push(`<rect class="beam" x="${r1(px - 0.8)}" y="${by + 6}" width="${r1(xs.get(next) - xs.get(p) + 1.6)}" height="4"/>`);
        } else if (prev?.value !== 'sixteenth') {
          const sx = next ? px - 0.8 : px - 9; // stub toward the neighbour
          parts.push(`<rect class="beam" x="${r1(sx)}" y="${by + 6}" width="9.8" height="4"/>`);
        }
      });
    }
    // Barline: thin between bars, thin + thick at the end.
    const bx = r1(layout[m].end);
    parts.push(`<line class="bar" x1="${bx}" y1="${staffY - 16}" x2="${bx}" y2="${staffY + 16}"/>`);
    if (m === model.measures.length - 1) parts.push(`<rect class="bar-final" x="${r1(bx + 4)}" y="${staffY - 16}" width="4" height="32"/>`);
  });
  parts.push('</svg>');
  return parts.join('');
}

function restGlyph(p, x, y) {
  switch (p.value) {
    case 'whole': return `<rect class="rest" x="${r1(x - 7)}" y="${y}" width="14" height="5"/>`; // hangs below the line
    case 'half': return `<rect class="rest" x="${r1(x - 7)}" y="${y - 5}" width="14" height="5"/>`; // sits on the line
    case 'quarter':
      return `<path class="rest-stroke" d="M${r1(x - 2)} ${y - 16} l 5 6 l -5 5 l 5 6 l -6 -1 c -3 0 -2 4 1 5"/>`;
    case 'eighth':
      return `<circle class="rest" cx="${r1(x - 2)}" cy="${y - 7}" r="2.4"/><path class="rest-stroke" d="M${r1(x - 2)} ${y - 5} q 4 1 6 -3 l -5 15"/>`;
    default: // sixteenth
      return `<circle class="rest" cx="${r1(x - 1)}" cy="${y - 9}" r="2.2"/><circle class="rest" cx="${r1(x - 3)}" cy="${y - 2}" r="2.2"/>`
        + `<path class="rest-stroke" d="M${r1(x - 1)} ${y - 7} q 4 1 6 -3 l -7 21 M${r1(x - 3)} ${y} q 4 1 6 -3"/>`;
  }
}

export const NOTATION_CAPTION = 'rhythm staff · noteheads = taps, rests = silence · timing only (pitch not tested)';
