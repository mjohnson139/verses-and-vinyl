/**
 * Text exports, with repeated sections written out in play order. Ported
 * from prototype/index.html: `cpLine` and `exportText`.
 */
import { isBlankLine } from './anchors';
import { playerPrompt } from './bands';
import { barsToGrid, beatsPerBar, isChordName } from './chart';
import { parseKey } from './details';
import { kindOfEnv, kindOfName } from './songText';
import { displayTitle } from './song';
import type { LyricLine, Section, SectionKind, Song } from './types';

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

/** A lyric that a ChordPro reader would take for something else: a directive, a comment, a chord, or a row of chords or bars. */
function needsGuard(line: LyricLine): boolean {
  const t = line.text.trim();
  return /[[\]|\\]/.test(t) || /^[#{]/.test(t) || (!line.chords.length && !!t && t.split(/\s+/).every((w) => isChordName(w) || /^[-–—/,]+$/.test(w)));
}

/**
 * A lyric line as ChordPro. A line that would not read back the same has a directive of ours before it, with its chords
 * (`G@0 Em@12`) and its exact words: `{x_vv_line: | (oh yeah)}`. Other apps skip the directive and read the line.
 */
function chordProLines(line: LyricLine): string[] {
  const plain = chordProLine(line);
  if (!needsGuard(line)) return [plain];
  const chords = line.chords.map((c) => `${c.symbol.replace(/\s/g, '')}@${c.offset}`).join(' ');
  return [`{x_vv_line: ${chords}|${line.text.trimEnd().replace(/\\/g, '\\\\').replace(/\{/g, '\\(').replace(/\}/g, '\\)')}}`, plain];
}

/** A directive value on one line, with no brace that would end it. */
const value = (s: string) => s.replace(/\s*[\r\n]+\s*/g, ' ').replace(/\{/g, '(').replace(/\}/g, ')').trim();
/** As `value`, for text that can have several lines: a line break is written `\\n`. */
const escapeValue = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/\{/g, '(').replace(/\}/g, ')').trim();
export const unescapeValue = (s: string): string => s.replace(/\\(\\|n)/g, (_, c: string) => (c === 'n' ? '\n' : c));

/**
 * Plain lyrics: a `[Verse 1]` label, the lines, and a blank line between
 * sections. Blank lines and empty sections are left out, and chords are
 * dropped. A section with a bar map and no words keeps its label. This is the
 * format that pastes into Flow Music's Compose screen.
 */
export function toLyrics(song: Song): string {
  return taggedLyrics(song, (sec) => !!sec.bars?.length);
}

function taggedLyrics(song: Song, keepWordless: (sec: Section) => boolean): string {
  const out: string[] = [];
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.filter((l) => l.text.trim());
    if (!lines.length && !keepWordless(sec)) continue;
    if (out.length) out.push('');
    out.push(`[${sec.name}]`);
    for (const l of lines) out.push(l.text.trim());
  }
  return out.join('\n').trim();
}

/** What Suno's boxes take (Suno's MCP tool list, read 2027-01-01). */
export const SUNO_LYRICS_MAX = 5000;
export const SUNO_STYLE_MAX = 1000;

/**
 * The text for Suno's Lyrics box: as `toLyrics`, and a part with no words keeps its tag (`[Instrumental Break]`,
 * `[Soft piano]`), because Suno plays it. An empty verse, chorus or bridge is a part not written yet: left out.
 */
export function sunoLyrics(song: Song): string {
  return taggedLyrics(song, (sec) => !!sec.bars?.length || ['intro', 'outro', 'custom'].includes(sec.kind));
}

/** The name of a ChordPro environment's section when the reader would take it for another kind. */
function kindLine(kind: SectionKind, read: SectionKind): string[] {
  return kind === read ? [] : [`{x_vv_kind: ${kind}}`];
}

/** `{define: Cadd9 base-fret 1 frets x 3 2 0 3 3}` */
function defineLine(symbol: string, shape: readonly (number | null)[]): string {
  const pressed = shape.filter((f): f is number => !!f);
  const base = Math.max(...pressed, 0) > 5 ? Math.min(...pressed) : 1;
  return `{define: ${symbol} base-fret ${base} frets ${shape.map((f) => (f === null ? 'x' : f === 0 ? 0 : f - base + 1)).join(' ')}}`;
}

/** The details at the head of a ChordPro file. Names that start with `x_` are our own: other apps skip them (ChordPro's rule). */
function chordProHead(song: Song): string[] {
  const out = [`{title: ${value(displayTitle(song))}}`];
  const add = (name: string, v: string | number | null | undefined) => {
    if (v) out.push(`{${name}: ${typeof v === 'string' ? value(v) : v}}`);
  };
  add('composer', song.writer);
  add('copyright', song.copyright);
  const key = parseKey(song.key);
  add('key', key ? key.tonic + (key.mode === 'minor' ? 'm' : '') : '');
  add('tempo', song.bpm);
  add('time', song.meter);
  add('capo', song.capo);
  for (const [symbol, shape] of Object.entries(song.shapes ?? {})) out.push(defineLine(symbol, shape));
  add('x_vv_note', song.playNote);
  if (song.sound?.trim()) out.push(`{x_vv_sound: ${escapeValue(song.sound)}}`);
  for (const p of song.players ?? []) {
    const prompt = playerPrompt(p);
    if (!prompt) continue;
    add('x_vv_player', prompt);
    add('x_vv_player_name', p.name?.trim());
  }
  if (song.instrumental) add('x_vv_instrumental', 'yes');
  return out;
}

/**
 * ChordPro: the details (`{title: …}`, `{key: …}`, `{capo: …}`), then one
 * `{start_of_verse: Verse 1}` … `{end_of_verse}` block per occurrence, chords
 * inline as `[G]`. A bar map is a grid with the same label, just before the
 * words. Trailing blank lines in a section are dropped; blank lines inside it
 * are kept as spacing. A section with nothing in it, not even a note or a start time, is left out.
 * For a song with a band, pass `songWithBand(song, bands)`.
 */
export function toChordPro(song: Song): string {
  const out: string[] = chordProHead(song);
  const perBar = beatsPerBar(song.meter);
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.slice();
    while (lines.length && isBlankLine(lines[lines.length - 1] as LyricLine)) lines.pop();
    if (!lines.length && !sec.bars?.length && !sec.playNote && o.startsAt === undefined) continue;
    const env = CHORDPRO_ENV[sec.kind] ?? 'verse';
    const name = value(sec.name);
    const note = sec.playNote ? [`{comment: ${value(sec.playNote)}}`] : [];
    out.push('');
    if (o.startsAt !== undefined) out.push(`{x_vv_start: ${o.startsAt}}`);
    if (sec.bars?.length) {
      if (!lines.length) out.push(...kindLine(sec.kind, kindOfName(name)));
      out.push(`{start_of_grid: ${name}}`, ...barsToGrid(sec.bars, perBar), ...(lines.length ? [] : note), '{end_of_grid}');
      if (!lines.length) continue;
    }
    out.push(...kindLine(sec.kind, kindOfEnv(env, name)), `{start_of_${env}: ${name}}`, ...note);
    for (const l of lines) out.push(...chordProLines(l));
    out.push(`{end_of_${env}}`);
  }
  return out.join('\n').trim();
}
