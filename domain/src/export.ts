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
  const out: string[] = [];
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.filter((l) => l.text.trim());
    if (!lines.length) continue;
    if (out.length) out.push('');
    out.push(`[${sec.name}]`);
    for (const l of lines) out.push(l.text.trim());
  }
  return out.join('\n').trim();
}

/**
 * ChordPro: `{title: …}`, then one `{start_of_verse: Verse 1}` …
 * `{end_of_verse}` block per occurrence, chords inline as `[G]`. Trailing
 * blank lines in a section are dropped; blank lines inside it are kept as
 * spacing. A section with nothing in it is left out.
 */
export function toChordPro(song: Song): string {
  const out: string[] = [`{title: ${displayTitle(song)}}`];
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.slice();
    while (lines.length && isBlankLine(lines[lines.length - 1] as LyricLine)) lines.pop();
    if (!lines.length) continue;
    const env = CHORDPRO_ENV[sec.kind] ?? 'verse';
    out.push('', `{start_of_${env}: ${sec.name}}`);
    for (const l of lines) out.push(chordProLine(l));
    out.push(`{end_of_${env}}`);
  }
  return out.join('\n').trim();
}
