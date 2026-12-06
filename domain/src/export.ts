/**
 * Text exports, with repeated sections written out in play order. Ported
 * from prototype/index.html: `cpLine` and `exportText`.
 */
import { isBlankLine } from './anchors';
import { displayTitle } from './song';
import type { LyricLine, SectionKind, Song } from './types';

/**
 * ChordPro has section environments for verse, chorus and bridge. The
 * prototype writes every other kind as a verse block that keeps the section's
 * name as its label, so chord apps still show "Intro" or "Outro".
 */
const CHORDPRO_ENV: Record<SectionKind, 'verse' | 'chorus' | 'bridge'> = {
  verse: 'verse',
  chorus: 'chorus',
  bridge: 'bridge',
  intro: 'verse',
  outro: 'verse',
  custom: 'verse',
};

/** A lyric line with its chords inline: `[G]Streetlights hum like a [Em]radio song`. */
export function chordProLine(line: LyricLine): string {
  let t = line.text;
  for (const c of line.chords.slice().sort((a, b) => b.offset - a.offset)) {
    t = `${t.slice(0, c.offset)}[${c.symbol.replace(/[[\]]/g, '')}]${t.slice(c.offset)}`;
  }
  return t.trimEnd();
}

/**
 * Plain lyrics: a `[Verse 1]` label, the lines, and a blank line between
 * sections. Blank lines and empty sections are left out, and chords are
 * dropped. This is the format that pastes into Flow Music's Compose screen.
 */
export function toLyrics(song: Song): string {
  return lyricBlocks(song)
    .map((b) => b.text)
    .join('\n\n');
}

/** One part of an export: a section's name and its text, ready to copy on its own. */
export interface ExportBlock {
  name: string;
  text: string;
}

/** The plain lyrics one section at a time, in play order (`toLyrics` joins them). */
export function lyricBlocks(song: Song): ExportBlock[] {
  const out: ExportBlock[] = [];
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.filter((l) => l.text.trim());
    if (!lines.length) continue;
    out.push({ name: sec.name, text: [`[${sec.name}]`, ...lines.map((l) => l.text.trim())].join('\n') });
  }
  return out;
}

/**
 * ChordPro: `{title: …}`, then one `{start_of_verse: Verse 1}` …
 * `{end_of_verse}` block per occurrence, chords inline as `[G]`. Trailing
 * blank lines in a section are dropped; blank lines inside it are kept as
 * spacing. A section with nothing in it is left out.
 */
export function toChordPro(song: Song): string {
  return [`{title: ${displayTitle(song)}}`, ...chordProBlocks(song).map((b) => b.text)].join('\n\n');
}

/** The ChordPro blocks one section at a time, in play order, without the title (`toChordPro` joins them). */
export function chordProBlocks(song: Song): ExportBlock[] {
  const out: ExportBlock[] = [];
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.slice();
    while (lines.length && isBlankLine(lines[lines.length - 1] as LyricLine)) lines.pop();
    if (!lines.length) continue;
    const env = CHORDPRO_ENV[sec.kind] ?? 'verse';
    out.push({ name: sec.name, text: [`{start_of_${env}: ${sec.name}}`, ...lines.map(chordProLine), `{end_of_${env}}`].join('\n') });
  }
  return out;
}
