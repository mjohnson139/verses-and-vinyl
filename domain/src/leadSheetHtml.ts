/**
 * Draws the lead sheet as one self-contained HTML page: an SVG for each printed page, no scripts and no links.
 *
 * Why SVG: the app decides where each line, column and page breaks, in points. Each SVG fills the width of the paper,
 * so iOS and Android print the same sheet whatever scale they use. Each piece of lyric starts at its own x, the same x
 * as its chord, and `textLength` holds its width. So a chord stays over its letter in any font.
 */
import { barsToText } from './chart';
import { barreOf, shapeText } from './chordShapes';
import type { ChordShape } from './chordShapes';
import { leadSheet } from './leadSheet';
import type { LeadSheetChord, LeadSheetSection } from './leadSheet';
import { MONO_WIDTH, textWidth } from './textWidth';
import type { BarRow, LyricLine, Song } from './types';

/** Narrower than the plain chord sheet's margin, so a full song fits on one page. */
export const LEAD_SHEET_MARGIN_MM = 12;

/** A4 inside the margins is 527 pt wide. US Letter is wider but shorter: at its width, 686 units leave 5 mm to spare. */
const PAGE_W = 527;
const PAGE_H = 686;
const COLUMN_GAP = 20;
const COLUMN_W = (PAGE_W - COLUMN_GAP) / 2;
/** A page with less room than this under its header starts its columns on the next page. */
const MIN_COLUMN_H = 120;

const INK = '#2A1438';
const MUTED = '#6B5878';
const ACCENT = '#B01C56';
const RULE = '#DCCFE2';

const LYRIC = 9.5;
const CHORD = 8.5;
const MONO = 8;
/** The space between two chord names that would touch. */
const CHORD_GAP = 4;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESCAPES[c]!);
const n = (v: number) => String(Math.round(v * 100) / 100);

type TextClass = 'title' | 'bold' | 'plain' | 'mono' | 'chord' | 'lyric';
interface TextStyle {
  size: number;
  cls: TextClass;
  fill?: string;
  anchor?: 'end' | 'middle';
}
const isBold = (cls: TextClass) => cls === 'title' || cls === 'bold' || cls === 'chord';
const widthOf = (text: string, s: Pick<TextStyle, 'size' | 'cls'>) =>
  s.cls === 'mono' ? [...text].length * MONO_WIDTH * s.size : textWidth(text, s.size, isBold(s.cls));

function drawText(x: number, y: number, text: string, s: TextStyle): string {
  const shown = text.trimEnd();
  if (!shown) return '';
  const anchor = s.anchor ? ` text-anchor="${s.anchor}"` : '';
  return `<text class="${s.cls}" x="${n(x)}" y="${n(y)}" font-size="${n(s.size)}" fill="${s.fill ?? INK}"${anchor} textLength="${n(widthOf(shown, s))}" lengthAdjust="spacingAndGlyphs">${esc(shown)}</text>`;
}
const drawRule = (x1: number, x2: number, y: number) => `<path d="M${n(x1)} ${n(y)}H${n(x2)}" stroke="${RULE}" stroke-width="0.7"/>`;

/** The longest start of `text` that fits, at least one character. */
function fitting(text: string, width: number, measure: (t: string) => number): string {
  let out = '';
  for (const char of text) {
    if (out && measure(out + char) > width) break;
    out += char;
  }
  return out;
}

function wrapText(text: string, width: number, s: Pick<TextStyle, 'size' | 'cls'>): string[] {
  const rows: string[] = [];
  let row = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (row && widthOf(`${row} ${word}`, s) <= width) {
      row += ` ${word}`;
      continue;
    }
    if (row) rows.push(row);
    while (widthOf(word, s) > width) {
      const part = fitting(word, width, (t) => widthOf(t, s));
      rows.push(part);
      word = word.slice(part.length);
    }
    row = word;
  }
  if (row) rows.push(row);
  return rows;
}

// --- Lyric lines ---

/** A piece of a printed lyric row. The chord, if any, starts at the same `x` as the text. */
export interface LyricPiece {
  x: number;
  text: string;
  chord: string;
}

interface RowState {
  pieces: LyricPiece[];
  /** Where the next character goes, with any spaces. */
  x: number;
  /** The right edge of ink so far. */
  edge: number;
  chordEnd: number;
}
const emptyRow = (): RowState => ({ pieces: [], x: 0, edge: 0, chordEnd: -Infinity });

/** Adds text, cut at each chord, to a copy of the row. A chord that would touch the one before moves right, with its text. */
function addText(row: RowState, text: string, chords: { at: number; symbol: string }[]): RowState {
  const next: RowState = { ...row, pieces: row.pieces.map((p) => ({ ...p })) };
  const put = (chunk: string, chord: string) => {
    const last = next.pieces[next.pieces.length - 1];
    if (chord) {
      next.x = Math.max(next.x, next.chordEnd + CHORD_GAP);
      next.chordEnd = next.x + textWidth(chord, CHORD, true);
      next.pieces.push({ x: next.x, text: chunk, chord });
    } else if (!chunk) return;
    else if (last) last.text += chunk;
    else next.pieces.push({ x: 0, text: chunk, chord: '' });
    if (chunk.trim()) next.edge = next.x + textWidth(chunk.trimEnd(), LYRIC);
    next.x += textWidth(chunk, LYRIC);
    next.edge = Math.max(next.edge, next.chordEnd);
  };
  put(text.slice(0, chords[0]?.at ?? text.length), '');
  chords.forEach((c, i) => put(text.slice(c.at, chords[i + 1]?.at ?? text.length), c.symbol));
  return next;
}

/** One lyric line as printed rows that fit in `width`. A word goes to the next row with its chords. */
export function lyricRows(line: LyricLine, width = COLUMN_W): LyricPiece[][] {
  const rows: RowState[] = [];
  let row = emptyRow();
  const end = line.text.length;
  const chords = line.chords.slice().sort((a, b) => a.offset - b.offset).map((c) => ({ at: Math.max(0, Math.min(c.offset, end)), symbol: c.symbol }));
  const inRange = (from: number, to: number) => chords.filter((c) => c.at >= from && c.at < to).map((c) => ({ ...c, at: c.at - from }));
  const place = (text: string, from: number, mine: { at: number; symbol: string }[]) => {
    let next = addText(row, text, mine);
    if (next.edge > width && row.pieces.length) {
      rows.push(row);
      row = emptyRow();
      next = addText(row, text, mine);
    }
    if (next.edge > width && text.trimEnd().length > 1) {
      // One word wider than the column: as many characters as fit, then the rest.
      const part = fitting(text, width, (t) => addText(emptyRow(), t, inRange(from, from + t.length)).edge);
      if (part.length < text.trimEnd().length) {
        rows.push(addText(row, part, inRange(from, from + part.length)));
        row = emptyRow();
        place(text.slice(part.length), from + part.length, inRange(from + part.length, from + text.length));
        return;
      }
    }
    row = next;
  };
  for (const word of line.text.matchAll(/^\s+|\S+\s*/g)) {
    // A chord over a space starts its own piece, so a line of chords with no words can wrap too.
    const stop = word.index + word[0].length;
    const cuts = chords.map((c) => c.at).filter((at) => at > word.index && at < stop && !line.text[at]!.trim());
    [...new Set([word.index, ...cuts])].forEach((from, i, all) => {
      const to = all[i + 1] ?? stop;
      place(line.text.slice(from, to), from, inRange(from, to));
    });
  }
  for (const c of chords.filter((c) => c.at === end)) place('', end, [{ at: 0, symbol: c.symbol }]);
  rows.push(row);
  return rows.map((r) => r.pieces);
}

// --- Bar maps ---

const BAR_COLUMNS = Math.floor(COLUMN_W / (MONO * MONO_WIDTH));

/** '| Em7 | Em7(2) D/F#(2) | x2'. A row that is too long continues on the next line, cut between bars. */
export function barLines(row: BarRow, columns = BAR_COLUMNS): string[] {
  const repeat = row.repeat ? ` x${row.repeat}` : '';
  const out: string[] = [];
  let text = '|';
  row.bars.forEach((bar, i) => {
    const cell = barsToText([{ bars: [bar] }]).slice(1);
    const tail = i === row.bars.length - 1 ? repeat.length : 0;
    if (text !== '|' && text.length + cell.length + tail > columns) {
      out.push(text);
      text = '|';
    }
    text += cell;
  });
  // One bar wider than the column breaks between its chords.
  const unit = { size: 1 / MONO_WIDTH, cls: 'mono' as const };
  return [...out, text + repeat].flatMap((t) => (t.length > columns ? wrapText(t, columns, unit) : [t]));
}

// --- Chord diagrams ---

const STRING_GAP = 8;
const FRET_GAP = 9;
const FRETS = 4;
const DIAGRAM_W = STRING_GAP * 5;

/** The fret at the top of the diagram: 1 near the nut, else the lowest pressed fret. */
function topFret(shape: ChordShape): number {
  const pressed = shape.filter((f): f is number => !!f);
  return Math.max(0, ...pressed) <= FRETS ? 1 : Math.min(...pressed);
}

function drawDiagram(x: number, y: number, shape: ChordShape): string {
  const top = topFret(shape);
  const rows = Math.max(FRETS, ...shape.map((f) => (f ? f - top + 1 : 0)));
  const gap = (FRET_GAP * FRETS) / rows;
  const grid = y + 7;
  const bottom = grid + FRET_GAP * FRETS;
  const out: string[] = [];
  const lines = [
    ...Array.from({ length: 6 }, (_, i) => `M${n(x + i * STRING_GAP)} ${n(grid)}V${n(bottom)}`),
    ...Array.from({ length: rows + 1 }, (_, i) => `M${n(x)} ${n(grid + i * gap)}h${DIAGRAM_W}`),
  ];
  out.push(`<path d="${lines.join('')}" stroke="${INK}" stroke-width="0.6" fill="none"/>`);
  if (top === 1) out.push(`<path d="M${n(x - 0.3)} ${n(grid)}h${DIAGRAM_W + 0.6}" stroke="${INK}" stroke-width="1.8"/>`);
  else out.push(drawText(x + DIAGRAM_W + 5, grid + gap / 2 + 2, `${top}fr`, { size: 6.5, cls: 'plain', fill: MUTED }));
  const barre = barreOf(shape);
  if (barre) {
    const cy = n(grid + (barre.fret - top + 0.5) * gap);
    out.push(`<path d="M${n(x + barre.from * STRING_GAP)} ${cy}H${n(x + barre.to * STRING_GAP)}" stroke="${ACCENT}" stroke-width="4.6" stroke-linecap="round"/>`);
  }
  shape.forEach((f, i) => {
    const cx = x + i * STRING_GAP;
    const over = y + 2.5;
    if (f === null) out.push(`<path d="M${n(cx - 1.7)} ${n(over - 1.7)}l3.4 3.4m0 -3.4l-3.4 3.4" stroke="${INK}" stroke-width="0.8"/>`);
    else if (f === 0) out.push(`<circle cx="${n(cx)}" cy="${n(over)}" r="1.8" fill="none" stroke="${INK}" stroke-width="0.8"/>`);
    else if (f !== barre?.fret) out.push(`<circle cx="${n(cx)}" cy="${n(grid + (f - top + 0.5) * gap)}" r="2.8" fill="${ACCENT}"/>`);
  });
  return `<g class="diagram">${out.join('')}</g>`;
}

/** More diagrams than this do not help a player, and they would fill the page. */
const MAX_DIAGRAMS = 36;

/** The rows of diagrams, from `y`; returns the y under them. */
function drawChords(out: string[], chords: LeadSheetChord[], y: number): number {
  const shown = chords.slice(0, MAX_DIAGRAMS);
  const perRow = shown.length > 14 ? 9 : 7;
  const cell = PAGE_W / perRow;
  const concert = shown.some((c) => c.concert);
  const height = 15 + (concert ? 9 : 0) + 7 + FRET_GAP * FRETS + 15;
  shown.forEach((c, i) => {
    const x = (i % perRow) * cell + 3;
    const top = y + Math.floor(i / perRow) * height;
    const fit = (text: string, size: number) => Math.min(size, (size * (cell - 8)) / textWidth(text, size, true));
    out.push(drawText(x - 1, top + 11, c.symbol, { size: fit(c.symbol, 11), cls: 'bold', fill: ACCENT }));
    if (c.concert) out.push(drawText(x - 1, top + 20, c.concert, { size: fit(c.concert, 7.5), cls: 'plain', fill: MUTED }));
    const at = top + 15 + (concert ? 9 : 0);
    out.push(drawDiagram(x, at, c.shape));
    out.push(drawText(x, at + 7 + FRET_GAP * FRETS + 9, shapeText(c.shape), { size: 7, cls: 'mono', fill: MUTED }));
  });
  return y + Math.ceil(shown.length / perRow) * height;
}

// --- Columns and pages ---

/** Lines that stay together. `before` is the space above it, dropped at the top of a column. */
interface Block {
  before: number;
  height: number;
  draw: (x: number, y: number) => string;
}

function textBlock(text: string, s: TextStyle, lineHeight: number, before = 0): Block {
  return { before, height: lineHeight, draw: (x, y) => drawText(x, y + lineHeight * 0.76, text, s) };
}

function stack(blocks: Block[]): Block {
  const first = blocks[0]!;
  return {
    before: first.before,
    height: blocks.reduce((sum, b, i) => sum + b.height + (i ? b.before : 0), 0),
    draw: (x, y) => {
      let top = y - first.before;
      return blocks.map((b) => {
        const drawn = b.draw(x, top + b.before);
        top += b.before + b.height;
        return drawn;
      }).join('');
    },
  };
}

function headBlock(name: string, time: string): Block {
  return {
    before: 6,
    height: 17,
    draw: (x, y) => {
      const size = 10;
      const room = COLUMN_W - (time ? 44 : 0);
      const label = name.toUpperCase();
      const fit = Math.min(size, (size * room) / (textWidth(label, size, true) || 1));
      return drawText(x, y + 10, label, { size: fit, cls: 'bold', fill: ACCENT })
        + drawText(x + COLUMN_W, y + 10, time, { size: 8, cls: 'plain', fill: MUTED, anchor: 'end' })
        + drawRule(x, x + COLUMN_W, y + 13.5);
    },
  };
}

function lyricBlocks(line: LyricLine): Block[] {
  if (!line.text.trim() && !line.chords.length) return [{ before: 0, height: 6, draw: () => '' }];
  return lyricRows(line).map((pieces) => {
    const chordH = pieces.some((p) => p.chord) ? 10 : 0;
    return {
      before: 0.5,
      height: chordH + 11.5,
      draw: (x, y) => pieces.map((p) => {
        const lead = p.text.length - p.text.trimStart().length;
        const textX = x + p.x + textWidth(p.text.slice(0, lead), LYRIC);
        return drawText(x + p.x, y + 8, p.chord, { size: CHORD, cls: 'chord', fill: ACCENT })
          + drawText(textX, y + chordH + 8.7, p.text.slice(lead), { size: LYRIC, cls: 'lyric' });
      }).join(''),
    };
  });
}

/** A section as blocks: its label, bar map, note and first lyric row stay together when they are short enough. */
function sectionBlocks(s: LeadSheetSection): Block[] {
  const head = [
    headBlock(s.name, s.time),
    ...s.bars.flatMap((row) => barLines(row)).map((t) => textBlock(t, { size: MONO, cls: 'mono', fill: ACCENT }, 10.5)),
    ...wrapText(s.note, COLUMN_W, { size: 7.5, cls: 'plain' }).map((t) => textBlock(t, { size: 7.5, cls: 'plain', fill: MUTED }, 10)),
  ];
  const rows = s.lines.flatMap(lyricBlocks);
  const keep = [...head, ...rows.slice(0, 1)];
  const joined = stack(keep);
  return joined.height <= 200 ? [joined, ...rows.slice(1)] : [stack(keep.slice(0, 2)), ...keep.slice(2), ...rows.slice(1)];
}

function soundBlocks(players: string[], sound: string): Block[] {
  const small = { size: 7.5, cls: 'plain' as const, fill: MUTED };
  const rows = [players.length ? `Band: ${players.join(', ')}` : '', sound]
    .flatMap((t) => wrapText(t, COLUMN_W, small))
    .map((t) => textBlock(t, small, 10));
  return rows.length ? [stack([headBlock('Sound', ''), rows[0]!]), ...rows.slice(1)] : [];
}

/** Fills two columns from the top. Returns the columns and the groups that did not fit. `force` puts at least one block in a column. */
function fillColumns(groups: Block[][], height: number, force: boolean): { columns: Block[][]; rest: Block[][] } {
  const columns: Block[][] = [];
  let rest = groups;
  for (let c = 0; c < 2; c++) {
    const column: Block[] = [];
    let used = 0;
    while (rest.length) {
      const [group, ...later] = rest as [Block[], ...Block[][]];
      const whole = stack(group);
      const free = height - used;
      // A section that would fit in an empty column does not split to fill the last third of this one.
      if (column.length && free < height / 3 && whole.before + whole.height > free && whole.height <= height) break;
      let taken = 0;
      for (const b of group) {
        const needed = (column.length ? b.before : 0) + b.height;
        if (used + needed > height && (column.length || !force)) break;
        column.push(b);
        used += needed;
        taken++;
      }
      rest = taken === group.length ? later : [group.slice(taken), ...later];
      if (taken < group.length) break;
    }
    columns.push(column);
  }
  return { columns, rest };
}

function drawColumns(columns: Block[][], y: number): string {
  return columns.map((column, c) => {
    const x = c * (COLUMN_W + COLUMN_GAP);
    return column.length ? stack(column).draw(x, y) : '';
  }).join('');
}

const CSS = `@page { margin: ${LEAD_SHEET_MARGIN_MM}mm; }
html, body { margin: 0; padding: 0; }
/* The page-break names too: the older names are the ones that every WebKit print path knows. */
.page { page-break-after: always; break-after: page; page-break-inside: avoid; break-inside: avoid; }
.page:last-child { page-break-after: auto; break-after: auto; }
svg { display: block; width: 100%; height: auto; }
text { font-family: Helvetica, Arial, sans-serif; white-space: pre; }
.title, .bold, .chord { font-weight: bold; }
.mono { font-family: Menlo, Consolas, 'Courier New', monospace; }`;

/** For a song with a saved band, pass `songWithBand(song, bands)`. */
export function leadSheetHtml(song: Song): string {
  const sheet = leadSheet(song);
  const head: string[] = [];

  // Title, writer and facts.
  const titleSize = Math.max(13, Math.min(21, (21 * PAGE_W) / (textWidth(sheet.title, 21, true) || 1)));
  let y = 0;
  for (const t of wrapText(sheet.title, PAGE_W, { size: titleSize, cls: 'title' })) {
    head.push(drawText(0, y + titleSize * 0.8, t, { size: titleSize, cls: 'title' }));
    y += titleSize * 1.1;
  }
  y += 11;
  const byline = sheet.writer ? wrapText(`By ${sheet.writer}`, PAGE_W - 80, { size: 10, cls: 'plain' }) : [];
  byline.forEach((t, i) => head.push(drawText(0, y + i * 12, t, { size: 10, cls: 'plain', fill: MUTED })));
  head.push(drawText(PAGE_W, y, 'LEAD SHEET', { size: 8.5, cls: 'bold', fill: ACCENT, anchor: 'end' }));
  y += 7 + Math.max(0, byline.length - 1) * 12;
  if (sheet.facts.length) {
    head.push(`<rect x="0" y="${n(y)}" width="${PAGE_W}" height="19" rx="5" fill="#F7F0F9"/>`);
    let x = 9;
    for (const f of sheet.facts) {
      const text = `${f.label.toUpperCase()}: ${f.value}`;
      head.push(drawText(x, y + 12.7, text, { size: 9, cls: 'bold', fill: ACCENT }));
      x += textWidth(text, 9, true) + 18;
    }
    y += 23;
  }
  if (sheet.chords.length) y = drawChords(head, sheet.chords, y);
  for (const t of wrapText(sheet.legend, PAGE_W, { size: 7.5, cls: 'plain' })) {
    head.push(drawText(0, y + 7, t, { size: 7.5, cls: 'plain', fill: MUTED }));
    y += 10;
  }
  for (const t of wrapText(sheet.note, PAGE_W, { size: 8.5, cls: 'bold' })) {
    head.push(drawText(0, y + 8, t, { size: 8.5, cls: 'bold' }));
    y += 11.5;
  }
  head.push(drawRule(0, PAGE_W, y + 3));
  y += 8;

  // Sections, two columns on each page.
  let groups = [...sheet.sections.map(sectionBlocks), soundBlocks(sheet.players, sheet.sound)].filter((g) => g.length);
  const bodies: string[] = [];
  const small = { size: 7, cls: 'plain' as const, fill: MUTED };
  const rights = wrapText(sheet.copyright, PAGE_W - 130, small);
  const bottom = PAGE_H - 8 - Math.max(1, rights.length) * 8.5;
  let top = y;
  if (bottom - top < MIN_COLUMN_H) {
    bodies.push('');
    top = 0;
  }
  do {
    let height = bottom - top;
    let filled = fillColumns(groups, height, !top);
    if (!filled.rest.length) {
      // The last page: the lowest height that still holds everything gives two even columns.
      let low = 0;
      while (height - low > 1) {
        const mid = (low + height) / 2;
        const tried = fillColumns(groups, mid, false);
        const tallest = Math.max(...tried.columns.map((c) => (c.length ? stack(c).height : 0)));
        if (tried.rest.length || tallest > mid) low = mid;
        else {
          height = mid;
          filled = tried;
        }
      }
    }
    bodies.push(drawColumns(filled.columns, top));
    groups = filled.rest;
    top = 0;
  } while (groups.length);

  const pages = bodies.map((body, i) => {
    const page = bodies.length > 1 ? `Page ${i + 1} of ${bodies.length}` : '';
    const footer = rights.map((t, k) => drawText(0, PAGE_H - 3 - (rights.length - 1 - k) * 8.5, t, small)).join('')
      + drawText(PAGE_W, PAGE_H - 3, page, { ...small, anchor: 'end' });
    return `<div class="page"><svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" viewBox="0 0 ${PAGE_W} ${PAGE_H}">${i ? '' : head.join('')}${body}${footer}</svg></div>`;
  });

  return [
    '<!DOCTYPE html>',
    '<html><head><meta charset="utf-8">',
    `<title>${esc(sheet.title)}</title>`,
    `<style>${CSS}</style></head><body>`,
    pages.join('\n'),
    '</body></html>',
  ].join('\n');
}
