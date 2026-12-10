/** The printable chord sheet as one self-contained HTML page: no scripts, no fonts or links from the network. */
import { chordSheet } from './chordSheet';
import { bpmTag, keyTag } from './details';
import type { Song } from './types';

/** Columns that fit one line on Letter and A4 at 11pt with 16mm margins (A4 is the narrower page). */
export const PRINT_COLUMNS = 72;

/** Page margin on every side. iOS ignores the CSS `@page` margin, so the app also passes it to the print call. */
export const PRINT_MARGIN_MM = 16;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESCAPES[c] as string);

const CSS = `@page { margin: ${PRINT_MARGIN_MM}mm; }
body { font-family: Helvetica, Arial, sans-serif; color: #2A1438; margin: 0; }
h1 { font-size: 22pt; margin: 0 0 2pt; }
.meta { font-size: 10pt; color: #6B5878; margin: 0 0 14pt; }
h2 { font-size: 12pt; margin: 14pt 0 4pt; break-after: avoid; }
.row { break-inside: avoid; margin: 0; }
.row div { font-family: Menlo, Consolas, 'Courier New', monospace; font-size: 11pt; line-height: 1.25; white-space: pre; }
.row .chords { font-weight: bold; color: #D6246A; }
.row div:empty::before { content: ' '; white-space: pre; }
h2 + .row { break-before: avoid; }`;

export function chordSheetHtml(song: Song, options: { columns?: number } = {}): string {
  const sheet = chordSheet(song, { columns: options.columns ?? PRINT_COLUMNS });
  const meta = [keyTag(sheet), bpmTag(sheet)].filter(Boolean).join(' · ');
  const body = sheet.sections.map((s) => {
    const rows = s.rows
      .map((r) => `<div class="row"><div class="chords">${esc(r.chords)}</div><div class="lyric">${esc(r.lyric)}</div></div>`)
      .join('\n');
    return `<h2>${esc(s.name)}</h2>\n${rows}`;
  });
  return [
    '<!DOCTYPE html>',
    '<html><head><meta charset="utf-8">',
    `<title>${esc(sheet.title)}</title>`,
    `<style>${CSS}</style></head><body>`,
    `<h1>${esc(sheet.title)}</h1>`,
    meta ? `<p class="meta">${esc(meta)}</p>` : '',
    ...body,
    '</body></html>',
  ].join('\n');
}
