/**
 * Two ways to lay a song out as HTML that Google Drive converts to a Google Doc
 * (spike #19, docs/solutions/spikes/google-docs-chord-layout.md). Pure strings,
 * no network. Inline styles only: the converter drops most of `<style>`.
 */
import { bpmTag, keyTag } from './details';
import { layoutLine, playedSections } from './chordSheet';
import { displayTitle } from './song';
import type { LyricLine, Song } from './types';

/**
 * Columns of 11pt monospace on one line. Letter with 1in margins is 6.5in = 468pt;
 * A4 with 1in margins is 451pt. Courier New and Roboto Mono are 0.6em wide: 6.6pt at
 * 11pt, so 451 / 6.6 = 68.3. We take 68, which fits both pages.
 */
export const DOCS_MONOSPACE_COLUMNS = 68;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c] as string);
/** Every space becomes &nbsp;: Docs collapses runs of plain spaces and often ignores `white-space: pre`. */
const escPre = (s: string) => esc(s).replace(/ /g, '&nbsp;');

const MONO = "'Courier New', 'Roboto Mono', monospace";
const INK = '#2A1438';
const CHORD = '#D6246A';

function page(title: string, meta: string, body: string[]): string {
  return [
    '<!DOCTYPE html>',
    `<html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>`,
    `<h1>${esc(title)}</h1>`,
    meta ? `<p style="color:#6B5878">${esc(meta)}</p>` : '',
    ...body,
    '</body></html>',
  ]
    .filter(Boolean)
    .join('\n');
}

const metaLine = (song: Song) => [keyTag(song), bpmTag(song)].filter(Boolean).join(' · ');

/** Variant A: a chord row over a lyric row per line, both monospace, wrapped by us at `columns`. */
export function docsMonospaceHtml(song: Song, options: { columns?: number } = {}): string {
  const columns = options.columns ?? DOCS_MONOSPACE_COLUMNS;
  const p = (style: string, text: string) =>
    `<p style="margin:0;font-family:${MONO};font-size:11pt;line-height:1.15;${style}">${text ? escPre(text) : '&nbsp;'}</p>`;
  const body = playedSections(song).flatMap((s) => [
    `<h2>${esc(s.name)}</h2>`,
    ...s.lines.flatMap((l) =>
      layoutLine(l, columns).flatMap((r) => [
        ...(r.chords ? [p(`color:${CHORD};font-weight:bold`, r.chords)] : []), // no empty row above a line with no chords
        p(`color:${INK}`, r.lyric),
      ]),
    ),
  ]);
  return page(displayTitle(song), metaLine(song), body);
}

/** One table cell of variant B: a chord (or none) and the lyric text up to the next chord. */
export interface Segment {
  chord: string;
  lyric: string;
}

/** The lyric cut at every chord offset. Text before the first chord has no chord. A chord past the end gets an empty lyric. */
export function lineSegments(line: LyricLine): Segment[] {
  const chords = line.chords.slice().sort((a, b) => a.offset - b.offset);
  const segments: Segment[] = [];
  let from = 0;
  let symbol = '';
  for (const c of chords) {
    const at = Math.min(c.offset, line.text.length);
    if (at > from || symbol) segments.push({ chord: symbol, lyric: line.text.slice(from, at) });
    from = at;
    symbol = c.symbol;
  }
  if (symbol || from < line.text.length || !segments.length) segments.push({ chord: symbol, lyric: line.text.slice(from) });
  return segments;
}

/** Edge spaces of a cell would be trimmed by Docs, so they become &nbsp;; inner spaces stay plain so Docs can wrap there. */
function cellText(text: string): string {
  const e = esc(text);
  return e.replace(/^ +| +$/g, (m) => '&nbsp;'.repeat(m.length)) || '&nbsp;';
}

const CELL = 'border:none;padding:0 4pt 0 0;vertical-align:bottom;font-size:11pt;';

/** Variant B: a two-row table per line, chord row on top, one cell per chord segment, no borders, proportional font. */
export function docsTableHtml(song: Song): string {
  const spacer = '<p style="margin:0;font-size:6pt">&nbsp;</p>';
  const body = playedSections(song).flatMap((s) => [
    `<h2>${esc(s.name)}</h2>`,
    ...s.lines.flatMap((l) => {
      const segs = lineSegments(l);
      const row = (key: 'chord' | 'lyric', style: string) =>
        `<tr>${segs.map((g) => `<td style="${CELL}${style}">${cellText(g[key])}</td>`).join('')}</tr>`;
      return [
        `<table style="border-collapse:collapse;border:none">`,
        row('chord', `color:${CHORD};font-weight:bold;`),
        row('lyric', `color:${INK};`),
        '</table>',
        spacer,
      ];
    }),
  ]);
  return page(displayTitle(song), metaLine(song), body);
}
