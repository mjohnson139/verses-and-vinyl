/**
 * Reads a song from text: ChordPro, lyrics with `[Section]` tags as Suno writes them, chords over lyrics, or plain
 * lyrics. One reader takes them all, because pasted text often mixes them. The other way is `toChordPro`
 * and the Suno texts in `export.ts`. Nothing is sent anywhere.
 *
 * Words are never dropped in silence: what the reader leaves out is counted in `skipped`.
 */
import { charBoundaries, cleanSymbol } from './anchors';
import { playersFromPrompts } from './demoSound';
import { cleanPlayers } from './bands';
import { beatsPerBar, cleanCapo, cleanMeter, cleanShape, cleanStart, isChordName, parseBarRow, parseTime, setSectionChart, setSongInfo, CREDIT_MAX, PLAY_NOTE_MAX } from './chart';
import { NOTES, cleanBpm, isKey } from './details';
import { unescapeValue } from './export';
import { newId } from './ids';
import { SECTION_NAME_MAX, UNTITLED, createSong, cutText, emptyLine, nextSectionName } from './song';
import { SOUND_MAX, setSound } from './sound';
import type { BarRow, ChordAnchor, IdFactory, LyricLine, Section, SectionKind, Song } from './types';

/** The most text read: far more than a song. */
export const SONG_TEXT_MAX = 60000;
const LINE_MAX = 1000;
const SECTIONS_MAX = 100;

export interface SongTextInput {
  text: string;
  /** Wins over a title in the text. */
  title?: string;
  /** The style or sound prompt, such as Suno's Styles box. Wins over one in the text. */
  sound?: string;
}

export interface ReadSong {
  song: Song;
  /** ChordPro when the text has a directive in braces; tags when it has `[Section]` labels; else lyrics. */
  format: 'chordpro' | 'tags' | 'lyrics';
  /** Parts that were left out, such as 'tab'. */
  skipped: string[];
}

interface Draft {
  kind: SectionKind;
  name: string;
  lines: LyricLine[];
  bars: BarRow[];
  notes: string[];
  startsAt?: number;
  /** Made by the reader for words with no label: a blank line ends it. */
  auto?: boolean;
  /** A `{chorus}` directive, or a label alone: play the section that came before. */
  recall?: boolean;
}

const WORDS = '(?:(?:guitar|piano|instrumental|drum|bass|final|last|big|double|half|acoustic|full|pre|post|solo|alt|repeat)[ -]?)*';
const LABEL = new RegExp(
  `^${WORDS}(?:intro|introduction|opening|verse|chorus|prechorus|postchorus|bridge|middle 8|middle eight|outro|ending|coda|hook|refrain|interlude|break|breakdown|instrumental|solo|turnaround|tag)(?: ?(?:\\d{1,2}|[a-d]|[ivx]{1,3}))?$`,
  'i',
);

/** Parts that a line of words hardly ever is on its own; 'Break' or 'Hook' can be a lyric. */
const SURE_PART = /\b(verse|chorus|prechorus|postchorus|bridge|intro|outro|interlude|refrain)\b/i;
const REPEAT = /\s*\(?\s*(?:[x×]\s*(\d{1,2})|(\d{1,2})\s*[x×]|repeat(?:s|ed)?)\s*\)?$/i;

/** A row with what a chat, a notes app or a web page puts around a label taken off: `**[Chorus]**`, `## Chorus`, `\[Chorus\]`. */
function plainRow(row: string): string {
  const clean = row.replace(/[\u200b-\u200d\u2060\ufeff]/g, '');
  const t = clean.trim();
  if (!t || t.length > 80) return /\S/.test(clean) ? row : clean;
  const bare = t.replace(/\\([[\]()*_#])/g, '$1').replace(/^#{1,6}\s+/, '').replace(/^(\*{1,3}|_{1,3})([^*_].*?)\1(:?)$/, '$2$3').replace(/^[【［]([^【】［］]+)[】］]$/, '[$1]');
  if (bare === t) return clean;
  return /^\[[^[\]]+\]:?$/.test(bare) ? bare.replace(/:$/, '') : LABEL.test(bare.replace(/:\s*$/, '')) || partLabel(bare) ? bare : clean;
}

/** A line that labels a part but is not just its name: 'Chorus (x2)', '(Chorus)', 'Chorus - soft', 'Chorus: soft vocals', '[Chorus'. Else null. */
function partLabel(line: string): string | null {
  if (line.length > 80) return null;
  const t = line.replace(/^(?:[-–—=•]+\s*|[<(“"[]\s*)/, '').replace(/(?:\s*[-–—=]+|\s*[>)”"\]])$/, '').replace(/:\s*$/, '').trim();
  const label = /\($/.test(t) || (t.includes('(') && !t.includes(')')) ? `${t})` : t;
  const core = label.replace(REPEAT, '').split(/\s*[:|–—(]\s*|\s-\s/)[0]!.trim();
  return SURE_PART.test(core) && LABEL.test(core) ? label : null;
}

/** The kind a section name says. A name that says none is 'custom'. */
export function kindOfName(name: string): SectionKind {
  const n = name.toLowerCase();
  if (/\b(pre|post)[ -]?chorus/.test(n)) return 'custom';
  if (/\b(chorus|refrain|hook)\b/.test(n)) return 'chorus';
  if (/\bverse\b/.test(n)) return 'verse';
  if (/\b(bridge|middle (8|eight))\b/.test(n)) return 'bridge';
  if (/\b(intro|introduction|opening)\b/.test(n)) return 'intro';
  if (/\b(outro|ending|coda)\b/.test(n)) return 'outro';
  return 'custom';
}

/**
 * The kind of a ChordPro section, from its environment and its label. ChordPro writes an intro, an outro and our other
 * parts as a verse with a label (`toChordPro`), so a verse block goes by its label.
 */
export function kindOfEnv(env: string, label: string): SectionKind {
  if (env === 'chorus' || env === 'bridge') return env;
  if (env === 'verse') return label ? kindOfName(label) : 'verse';
  const own = kindOfName(env.replace(/_/g, ' ')); // `start_of_intro`: ChordPro lets a file name its own sections
  return own === 'custom' && label ? kindOfName(label) : own;
}

const SAME_NOTE: Record<string, string> = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', 'B#': 'C', 'E#': 'F', Fb: 'E' };

/** 'Em', 'E minor', 'B♭' or 'Gb maj' as one of the 24 keys; '' when it is not a key. */
export function readKey(text: string): string {
  const m = /^\s*([A-Ga-g])\s*([#b♯♭]?)\s*(m|min|minor|maj|major)?\s*$/i.exec(text);
  if (!m) return '';
  const raw = m[1]!.toUpperCase() + m[2]!.replace('♯', '#').replace('♭', 'b').toLowerCase();
  const tonic = SAME_NOTE[raw] ?? raw;
  const mode = m[3] === 'M' ? 'major' : /^(m|min|minor)$/i.test(m[3] ?? '') ? 'minor' : 'major';
  const key = `${tonic} ${mode}`;
  return NOTES.includes(tonic) && isKey(key) ? key : '';
}

/** A line with chords in brackets. In ChordPro any bracket that starts like a chord is one; else only a real chord name is. */
export function readInlineChords(source: string, chordpro: boolean, makeId: IdFactory): LyricLine {
  const found: { symbol: string; offset: number }[] = [];
  let text = '';
  let at = 0;
  const re = /\[([^[\]]*)\]/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    const inner = m[1]!.trim();
    if (chordpro && inner.startsWith('*')) {
      text += source.slice(at, m.index); // an annotation: not a chord and not a word
      at = re.lastIndex;
      continue;
    }
    if (!(isChordName(inner) || (chordpro && /^[A-G]\S{0,11}$/.test(inner)))) continue; // a cue such as [whispered] stays in the words
    text += source.slice(at, m.index);
    at = re.lastIndex;
    found.push({ symbol: inner, offset: text.length });
  }
  text += source.slice(at);
  return placeChords(text, found, makeId);
}

/** One chord sits on one letter, so a second chord at the same place gets a space of its own before the next word. */
function placeChords(source: string, found: { symbol: string; offset: number }[], makeId: IdFactory): LyricLine {
  let text = source;
  let shift = 0;
  let last = -1;
  const chords: ChordAnchor[] = [];
  for (const c of found) {
    const symbol = cleanSymbol(c.symbol.replace(/♯/g, '#').replace(/♭/g, 'b'));
    if (!symbol) continue;
    let offset = c.offset + shift;
    if (offset <= last) {
      const add = last + 1 - offset;
      text = text.slice(0, last) + ' '.repeat(add) + text.slice(last);
      shift += add;
      offset = last + 1;
    }
    chords.push({ id: makeId(), symbol, offset });
    last = offset;
  }
  return { id: makeId(), text: text.trimEnd().padEnd(Math.min(text.length, last), ' '), chords };
}

/** Chords on a row of their own: [symbol, column] each, or null when a word in the row is not a chord. */
function chordRow(line: string): { symbol: string; offset: number }[] | null {
  const out: { symbol: string; offset: number }[] = [];
  for (const m of line.matchAll(/\S+/g)) {
    if (/^[-–—/,]+$/.test(m[0])) continue;
    if (!isChordName(m[0])) return null;
    out.push({ symbol: m[0], offset: m.index });
  }
  // One letter alone is a word more often than a chord ("A", "I"): a lone "A" needs a second chord or an indent.
  if (out.length === 1 && out[0]!.symbol === 'A' && out[0]!.offset === 0) return null;
  return out.length ? out : null;
}

/** Chords over a lyric row: each goes to the letter in its column. Chords past the end stay after it, spaced as written. */
function overLyrics(chords: { symbol: string; offset: number }[], lyric: string, makeId: IdFactory): LyricLine {
  const end = chords[chords.length - 1]!.offset;
  const text = lyric.length < end ? lyric.padEnd(end, ' ') : lyric;
  const stops = charBoundaries(text);
  const snapped = chords.map((c) => ({ symbol: c.symbol, offset: [...stops].reverse().find((s) => s <= c.offset) ?? 0 }));
  return placeChords(text, snapped, makeId);
}

/** A label from a tag or a heading, with its start time taken off: 'CHORUS   1:03.0'. */
function splitTime(raw: string): { label: string; startsAt?: number } {
  const m = /^(.*?\S)\s*(?:[-–(@|]\s*)?(\d{1,2}:\d{2}(?:\.\d+)?)\)?$/.exec(raw.trim());
  const at = m ? parseTime(m[2]!) : null;
  return m && at !== null ? { label: m[1]!, startsAt: at } : { label: raw.trim() };
}

/** 'GUITAR OPENING' reads better as 'Guitar Opening' on a card; a name with small letters stays as written. */
const calm = (name: string) => (/[a-z]/.test(name) ? name : name.toLowerCase().replace(/(^|[\s(-])(\S)/g, (_, a: string, b: string) => a + b.toUpperCase()));

const ENVS: Record<string, string> = { sov: 'verse', soc: 'chorus', sob: 'bridge', sog: 'grid', sot: 'tab' };
const ENV_ENDS = new Set(['eov', 'eoc', 'eob', 'eog', 'eot']);
/** Blocks that are not words: pictures of music in other notations. */
const SKIP_ENVS = new Set(['tab', 'abc', 'ly', 'svg', 'textblock']);
const ALIAS: Record<string, string> = { t: 'title', st: 'subtitle', c: 'comment', ci: 'comment', cb: 'comment', comment_italic: 'comment', comment_box: 'comment', highlight: 'comment' };
/** The words that start a line of details above a pasted song: 'Style: kitchen folk'. */
const HEAD = /^(title|song|styles?|sound|prompt|lyrics|key|tempo|bpm|meter|time|capo|writer|written by|by|artist)\s*:\s*(.*)$/i;

const KNOWN = /^(x_.*|(start|end)_of_\w+|[se]o[vcbgt]|title|sorttitle|subtitle|artist|composer|lyricist|arranger|copyright|album|year|key|time|tempo|duration|capo|meta|comment|image|chorus|define|chord|transpose|new_song|ns|new_page|np|new_physical_page|npp|column_break|colb|columns|col|pagetype|diagrams|grid|no_grid|g|ng|titles|\w+(font|size|colou?r)|tag)$/;

function directive(line: string): { name: string; value: string } | null {
  // No optional spaces next to each other in this pattern: a long line of spaces would take seconds.
  const m = /^\{\s*([\w-]+)([^]*)\}$/.exec(line);
  if (!m) return null;
  let name = m[1]!.toLowerCase();
  const rest = m[2]!.trim();
  let value = rest.replace(/^:/, '').trim();
  name = Object.hasOwn(ALIAS, name) ? ALIAS[name]! : name;
  // `{oh yeah}` is words in braces, not a directive.
  if (!rest.startsWith(':') && !KNOWN.test(name)) return null;
  if (name === 'meta') {
    const inner = /^(\S+)\s+(.*)$/.exec(value);
    if (!inner) return { name: 'meta', value };
    name = inner[1]!.toLowerCase();
    value = inner[2]!;
  }
  return { name, value };
}

const labelOf = (value: string): string => /\blabel\s*=\s*"([^"]*)"|\blabel\s*=\s*'([^']*)'/.exec(value)?.slice(1).find((x) => x !== undefined) ?? (/^\w+\s*=/.test(value) ? '' : value);

/** The line a `{x_vv_line: G@0 Em@12|words}` of `toChordPro` holds, or null. */
function readGuarded(value: string, makeId: IdFactory): LyricLine | null {
  const cut = value.indexOf('|');
  if (cut < 0) return null;
  const text = value.slice(cut + 1).replace(/\\([\\()])/g, (_, c: string) => (c === '(' ? '{' : c === ')' ? '}' : c));
  const chords: { symbol: string; offset: number }[] = [];
  for (const part of value.slice(0, cut).split(' ').filter(Boolean)) {
    const at = part.lastIndexOf('@');
    const offset = Number(part.slice(at + 1));
    if (at < 1 || !Number.isInteger(offset) || offset < 0 || offset > LINE_MAX) return null;
    chords.push({ symbol: part.slice(0, at), offset });
  }
  const end = Math.max(0, ...chords.map((c) => c.offset));
  return placeChords(text.padEnd(end, ' '), chords, makeId);
}

/** `{define: Cadd9 base-fret 1 frets x 3 2 0 3 3}` */
function readShape(value: string): [string, (number | null)[]] | null {
  const m = /^(\S+)\s+(?:base-fret\s+(\d+)\s+)?frets\s+(\S+(?:\s+\S+){5})(?:\s|$)/i.exec(value);
  if (!m) return null;
  const base = Number(m[2] ?? 1);
  const shape = cleanShape(m[3]!.trim().split(/\s+/).slice(0, 6).map((f) => (/^(x|n|-1)$/i.test(f) ? null : f === '0' ? 0 : Number(f) + base - 1)));
  const symbol = cleanSymbol(m[1]!);
  return shape && symbol ? [symbol, shape] : null;
}

const lineKey = (l: LyricLine) => `${l.text}\u0000${l.chords.map((c) => `${c.symbol}@${c.offset}`).join(',')}`;

const plainWords = (l: LyricLine) => l.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Lyrics with no labels, as Suno's song page shows them: the block that comes again is the chorus. Two blocks are the
 * same one when at least half of their lines are, so a last chorus with new words counts. When all blocks repeat,
 * nothing says which is the chorus, and they stay verses.
 */
function findChorus(drafts: Draft[]): void {
  const blocks = drafts.filter((d) => d.auto && !d.name).slice(0, SECTIONS_MAX).map((draft) => ({ draft, lines: new Set(draft.lines.map(plainWords).filter(Boolean)) })).filter((b) => b.lines.size);
  const same = (a: Set<string>, b: Set<string>) => [...a].filter((l) => b.has(l)).length * 2 >= Math.max(a.size, b.size);
  const groups = blocks.map((b) => blocks.filter((o) => same(b.lines, o.lines)));
  const best = groups.reduce<typeof blocks>((top, g) => (g.length > top.length || (g.length === top.length && g.length > 1 && g[0]!.lines.size > top[0]!.lines.size) ? g : top), []);
  if (best.length < 2 || groups.every((g) => g.length > 1)) return;
  for (const b of best) b.draft.kind = 'chorus';
}

/**
 * A new song from text. A part that comes again with the same name, words and chords becomes a linked repeat.
 * A label with no words that names a part from before (`[Chorus]`) plays that part again.
 */
export function readSongText(input: SongTextInput, now: number, makeId: IdFactory = newId): ReadSong {
  const skipped = new Set<string>();
  const source = cutText(input.text.replace(/^\uFEFF/, ''), SONG_TEXT_MAX);
  const rows = source.split(/\r\n|\r|\n/).map((l) => {
    const row = plainRow(l.replace(/\t/g, '    ').replace(/\u00a0/g, ' ').trimEnd());
    if (row.length > LINE_MAX) skipped.add('text');
    return cutText(row, LINE_MAX).trimEnd();
  });
  /** With a 'Lyrics:' line, all lines under 'Style:' are the style. Without one, a style on the same line is all of it. */
  const lyricsHead = rows.some((l) => /^\s*lyrics\s*:/i.test(l));
  const chordpro = rows.some((l) => directive(l.trim()) !== null);
  const tagName = (l: string): string | null => {
    const m = /^\s*\[([^[\]]+)\]\s*(\d{1,2}:\d{2}(?:\.\d+)?)?$/.exec(l);
    return m && !isChordName(m[1]!.trim()) && !(chordpro && /^(\*|[A-G]\S{0,11}$)/.test(m[1]!.trim())) ? `${m[1]!.trim()}${m[2] ? ` ${m[2]}` : ''}` : null;
  };
  const tags = rows.some((l) => tagName(l) !== null);
  /**
   * A label with no brackets, such as 'Verse 1', 'Chorus:', 'Chorus (x2)' or 'BRIDGE 1:55.0'. In a text that has
   * clearer labels, only a line that can hardly be a lyric: the name of a main part, with a mark or a blank line before it.
   */
  const heading = (l: string, afterBlank: boolean): string | null => {
    const name = l.trim().replace(/:\s*$/, '');
    const { label } = splitTime(name);
    if (!tags && !chordpro) return LABEL.test(label) ? name : partLabel(l.trim());
    if (env) return null;
    const part = LABEL.test(label) && SURE_PART.test(label) ? name : partLabel(l.trim());
    return part && (afterBlank || part !== l.trim()) ? part : null;
  };
  /** '[Chorus] First words of it': the label, and the words after it. */
  const labelAndWords = (l: string): [string, string] | null => {
    const m = /^\[([^[\]]+)\]\s*(\S.*)$/.exec(l);
    if (!m || (chordpro && env) || !LABEL.test(m[1]!.trim()) || /^\d{1,2}:\d{2}/.test(m[2]!)) return null;
    return [m[1]!.trim(), m[2]!];
  };

  const meta: { title?: string; key?: string; bpm?: number; capo?: number; meter?: string; writer?: string; copyright?: string; sound?: string } = {};
  const songNotes: string[] = [];
  const shapes: Record<string, (number | null)[]> = {};
  const players: string[] = [];
  const playerNames: string[] = [];
  let instrumental = false;
  const drafts: Draft[] = [];
  let cur: Draft | null = null;
  let env: string | null = null;
  let nextKind: SectionKind | undefined;
  let nextStart: number | undefined;
  /** The line of the last `x_vv_line`: it replaces the next row, whatever that row looks like. */
  let guarded: LyricLine | null = null;
  let pending: { symbol: string; offset: number }[] | null = null;
  let headField: 'sound' | 'lyrics' | null = null;

  const open = (kind: SectionKind, name: string, more: Partial<Draft> = {}): Draft => {
    flush();
    cur = { kind: nextKind ?? kind, name: Array.from(name.trim()).slice(0, SECTION_NAME_MAX).join('').trim(), lines: [], bars: [], notes: [], startsAt: nextStart, ...more };
    if (more.startsAt === undefined) cur.startsAt = nextStart;
    nextKind = undefined;
    nextStart = undefined;
    drafts.push(cur);
    return cur;
  };
  const here = (): Draft => cur ?? open('verse', '', { auto: true });
  /** A row of chords with no words under it keeps its chords on a line of spaces. */
  const flush = () => {
    if (!pending) return;
    const chords = pending;
    pending = null;
    here().lines.push(overLyrics(chords, '', makeId));
  };
  /** '[Verse 1: soft, close]' keeps its cue in the name when it fits, so it goes back to Suno the same. */
  const openLabel = (raw: string) => {
    const { label, startsAt } = splitTime(raw);
    const fits = Array.from(label).length <= SECTION_NAME_MAX;
    const colon = label.search(/\s*[:|–—]\s*|\s-\s/);
    const name = fits || colon < 1 ? label : label.slice(0, colon);
    const d = open(kindOfName(name), calm(name), { recall: true, ...(startsAt === undefined ? {} : { startsAt }) });
    if (!fits) d.notes.push(colon < 1 ? label : label.slice(colon).replace(/^[\s:|–—-]+/, ''));
  };
  const setMeta = (name: string, value: string): boolean => {
    const v = value.trim();
    if (/^(title|song)$/.test(name)) meta.title ??= v;
    else if (name === 'key') {
      const key = readKey(v);
      if (!key) return false;
      meta.key ??= key;
    } else if (name === 'tempo' || name === 'bpm') {
      const bpm = cleanBpm(/\d+(\.\d+)?/.exec(v)?.[0] ?? '');
      if (!bpm) return false;
      meta.bpm ??= bpm;
    } else if (name === 'time' || name === 'meter') {
      const meter = cleanMeter(v === 'C' ? '4/4' : v);
      if (!meter) return false;
      meta.meter ??= meter;
    } else if (name === 'capo') {
      const fret = /\d+/.exec(v)?.[0];
      if (!fret) return false;
      meta.capo ??= cleanCapo(Number(fret));
    }
    else if (/^(composer|writer|written by|by)$/.test(name)) meta.writer = meta.writer && name !== 'composer' ? meta.writer : v;
    else if (/^(artist|lyricist|subtitle)$/.test(name)) meta.writer ??= v.replace(/^by\s+/i, '');
    else if (name === 'copyright') meta.copyright ??= v;
    else if (/^(styles?|sound|prompt)$/.test(name)) meta.sound ??= v;
    else return false;
    return true;
  };
  const runDirective = (name: string, value: string) => {
    if (setMeta(name, value)) return;
    const start = /^start_of_(\w+)$/.exec(name)?.[1] ?? (Object.hasOwn(ENVS, name) ? ENVS[name]! : undefined);
    if (start) {
      flush();
      const label = labelOf(value).trim();
      env = start;
      if (SKIP_ENVS.has(start)) skipped.add(start);
      else if (start === 'grid') {
        // A grid inside or right after a part with no label of its own belongs to that part.
        if (label || !cur || cur.bars.length) open(kindOfName(label), label || 'Instrumental');
      } else if (cur && label && cur.name === label && cur.bars.length && !cur.lines.length) {
        if (nextKind) cur.kind = nextKind;
        else cur.kind = kindOfEnv(start, label);
        nextKind = undefined;
        nextStart = undefined;
        cur.auto = false;
      } else open(kindOfEnv(start, label), label || (start === 'verse' ? '' : calm(start.replace(/_/g, ' ').toUpperCase())));
    } else if (/^end_of_/.test(name) || ENV_ENDS.has(name)) {
      flush();
      if (env && !SKIP_ENVS.has(env) && env !== 'grid') cur = null;
      env = null;
    } else if (name === 'chorus') {
      open('chorus', labelOf(value) || 'Chorus', { recall: true });
      cur = null;
    } else if (name === 'comment') {
      // Some charts (ChatGPT writes them) hold the whole plan in comments: 'Verse 1 | 0:23.4', then '| Em7 | D |'.
      const text = value.replace(/:\s*$/, '');
      const { label, startsAt } = splitTime(text);
      const bars = value.startsWith('|') ? parseBarRow(value, beatsPerBar(meta.meter), cur?.bars[cur.bars.length - 1]?.bars.slice(-1)[0]) : null;
      if (bars) {
        flush();
        here().bars.push(bars);
      } else if (!env && (LABEL.test(label) || (startsAt !== undefined && /\|\s*[\d:.]+$/.test(text)))) openLabel(text);
      else if (/^(?:©|\(c\)|copyright\b)/i.test(value) && !meta.copyright) meta.copyright = value.replace(/^(?:©|\(c\)|copyright\b|\s)+/i, '');
      else {
        const into = cur ?? (drafts.length ? drafts[drafts.length - 1]! : null);
        if (into) into.notes.push(value);
        else songNotes.push(value);
      }
    } else if (name === 'define' || name === 'chord') {
      const shape = readShape(value);
      if (shape && shape[0] !== '__proto__') shapes[shape[0]] = shape[1];
    } else if (name === 'x_vv_note') songNotes.push(value);
    else if (name === 'x_vv_sound') meta.sound ??= unescapeValue(value);
    else if (name === 'x_vv_player') players.push(value);
    else if (name === 'x_vv_player_name') playerNames[Math.max(0, players.length - 1)] = value;
    else if (name === 'x_vv_instrumental') instrumental = value.trim() === 'yes';
    else if (name === 'x_vv_kind' && ['verse', 'chorus', 'bridge', 'intro', 'outro', 'custom'].includes(value.trim())) nextKind = value.trim() as SectionKind;
    else if (name === 'x_vv_start') nextStart = cleanStart(Number(value));
  };

  let before = '';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const line = row.trim();
    const afterBlank = !before;
    before = line;
    if (guarded) {
      here().lines.push(guarded);
      guarded = null;
      continue;
    }
    const d = directive(line);
    if (d) {
      if (d.name === 'x_vv_line') {
        flush();
        guarded = readGuarded(d.value, makeId);
        continue;
      }
      runDirective(d.name, d.value);
      continue;
    }
    if (env && SKIP_ENVS.has(env)) continue;
    if (chordpro && /^#(\s|#|$)/.test(line)) continue;
    const label = tagName(line) ?? heading(line, afterBlank);
    if (label !== null) {
      headField = null;
      openLabel(label);
      continue;
    }
    const both = labelAndWords(line);
    if (both) {
      headField = null;
      if (REPEAT.test(both[1]) && !both[1].replace(REPEAT, '').trim()) openLabel(`${both[0]} ${both[1]}`);
      else {
        openLabel(both[0]);
        rows[i--] = both[1]; // the words are a line of their own
      }
      continue;
    }
    // Details above the song: 'Title: …', 'Style: …' (one line, or the lines under it), 'Lyrics:'.
    if (!chordpro && !drafts.length) {
      const h = HEAD.exec(line);
      const field = h?.[1]!.toLowerCase();
      if (h && field) {
        if (field === 'lyrics') {
          headField = 'lyrics';
          if (!h[2]) continue;
        } else if (headField !== 'lyrics') {
          const style = /^(styles?|sound|prompt)$/.test(field);
          // 'Time: it waits for no one' is a lyric, not a time signature.
          if (style || !h[2] || setMeta(field, h[2])) {
            headField = style && (!h[2] || lyricsHead) ? 'sound' : null;
            if (style) setMeta(field, h[2]!);
            continue;
          }
        }
      } else if (headField === 'sound' && line) {
        meta.sound = meta.sound ? `${meta.sound}\n${line}` : line;
        continue;
      } else if (headField === 'sound' && meta.sound && !lyricsHead) headField = null;
    }
    if (!line) {
      const draft = cur as Draft | null;
      flush();
      if (draft?.auto) cur = null;
      else if (draft?.lines.length || (draft && env)) draft.lines.push(emptyLine(makeId));
      continue;
    }
    const perBar = beatsPerBar(meta.meter);
    if (env === 'grid' || /^\|/.test(line) || /^\S{0,12}\s*\|.*\|/.test(line)) {
      const soFar: BarRow[] | undefined = (cur as Draft | null)?.bars;
      const bars = parseBarRow(line, perBar, soFar?.[soFar.length - 1]?.bars.slice(-1)[0]);
      if (bars) {
        flush();
        here().bars.push(bars);
        continue;
      }
      if (env === 'grid') {
        skipped.add('grid');
        continue;
      }
    }
    const chords = line.includes('[') ? null : chordRow(row);
    if (chords) {
      flush();
      here();
      pending = chords;
      continue;
    }
    const into = here();
    if (pending) {
      // Both rows lose the same indent, so the columns still match.
      const indent = Math.min(row.length - row.trimStart().length, pending[0]!.offset);
      into.lines.push(overLyrics(pending.map((c) => ({ ...c, offset: c.offset - indent })), row.slice(indent), makeId));
      pending = null;
    } else into.lines.push(readInlineChords(chordpro ? row : line, chordpro, makeId));
  }
  flush();

  const cut = (text: string, max: number, what: string): string => {
    if (text.length > max) skipped.add(what);
    return cutText(text, max);
  };
  if (!drafts.some((d) => d.kind === 'chorus')) findChorus(drafts);
  // Build the song: name the parts with no name, link repeats, then the details.
  const blank = createSong(now, makeId);
  let song: Song = { ...blank, sections: {}, arrangement: [] };
  const seen = new Map<string, string>();
  for (const d of drafts.slice(0, SECTIONS_MAX)) {
    while (d.lines.length && !d.lines[d.lines.length - 1]!.text.trim() && !d.lines[d.lines.length - 1]!.chords.length) d.lines.pop();
    if (d.auto && !d.lines.length && !d.bars.length) continue;
    const at = d.startsAt === undefined ? {} : { startsAt: d.startsAt };
    const notes = cut(d.notes.map((n) => n.trim()).filter(Boolean).join(' · '), PLAY_NOTE_MAX, 'notes');
    const sameName = Object.values(song.sections).filter((s) => s.name.toLowerCase() === d.name.toLowerCase());
    const empty = !d.lines.length && !d.bars.length;
    const again = d.name.replace(REPEAT, '').replace(/^repeat /i, '').toLowerCase();
    const before = d.recall && empty ? (sameName.at(-1) ?? (again === 'chorus' ? Object.values(song.sections).filter((s) => s.kind === 'chorus').at(-1) : undefined)) : undefined;
    const body = JSON.stringify([d.kind, d.lines.map(lineKey), d.bars, notes]);
    const linked = before?.id ?? (empty && d.recall ? undefined : seen.get(`${d.auto || !d.name ? '' : d.name.toLowerCase()}\u0000${body}`));
    if (linked) {
      const m = before && !sameName.length ? REPEAT.exec(d.name) : null; // '[Chorus] x2' with no words plays it twice
      const times = Math.min(8, Math.max(1, Number(m?.[1] ?? m?.[2] ?? 1)));
      song = { ...song, arrangement: [...song.arrangement, ...Array.from({ length: times }, (_, k) => ({ id: makeId(), sectionId: linked, ...(k ? {} : at) }))] };
      continue;
    }
    const section: Section = { id: makeId(), kind: d.kind, name: d.name || nextSectionName(song, d.kind), lines: d.lines.length ? d.lines : [emptyLine(makeId)] };
    seen.set(`${d.auto || !d.name ? '' : d.name.toLowerCase()}\u0000${body}`, section.id);
    song = { ...song, sections: { ...song.sections, [section.id]: section }, arrangement: [...song.arrangement, { id: makeId(), sectionId: section.id, ...at }] };
    song = setSectionChart(song, section.id, { bars: d.bars, playNote: notes });
  }
  if (drafts.length > SECTIONS_MAX) skipped.add('parts');
  if (input.text.length > SONG_TEXT_MAX) skipped.add('text');
  if (!song.arrangement.length) song = { ...song, sections: blank.sections, arrangement: blank.arrangement };

  // An export of a song with no title says so; that is not its name.
  if (meta.title === UNTITLED) meta.title = '';
  const sound = input.sound?.trim() || meta.sound?.trim() || '';
  if (sound.length > SOUND_MAX || (input.sound?.trim() && meta.sound?.trim() && meta.sound.trim() !== sound)) skipped.add('style');
  if (sound) song = setSound(song, sound);
  song = {
    ...song,
    title: cutText((input.title?.trim() || meta.title || '').replace(/\s+/g, ' '), 200),
    key: meta.key ?? '',
    // Suno keeps the tempo in the style: 'kitchen folk, 104 BPM'.
    bpm: meta.bpm ?? cleanBpm(/(\d{2,3})\s*bpm\b/i.exec(sound)?.[1] ?? ''),
    ...(instrumental ? { instrumental } : {}),
    ...(Object.keys(shapes).length ? { shapes } : {}),
  };
  const own = cleanPlayers(playersFromPrompts(players).map((p, i) => ({ ...p, ...(playerNames[i] ? { name: playerNames[i] } : {}) })));
  if (own.length) song.players = own;
  song = setSongInfo(song, {
    ...(meta.capo ? { capo: meta.capo } : {}),
    ...(meta.meter ? { meter: meta.meter } : {}),
    ...(meta.writer ? { writer: cut(meta.writer, CREDIT_MAX, 'credits') } : {}),
    ...(meta.copyright ? { copyright: cut(meta.copyright, CREDIT_MAX, 'credits') } : {}),
    ...(songNotes.length ? { playNote: cut(songNotes.join(' · '), PLAY_NOTE_MAX, 'notes') } : {}),
  });
  return { song, format: chordpro ? 'chordpro' : tags ? 'tags' : 'lyrics', skipped: [...skipped] };
}
