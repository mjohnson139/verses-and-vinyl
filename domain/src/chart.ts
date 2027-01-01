/**
 * What a chord chart needs on top of words and chords (epic "move songs between Suno, ChordPro and the app"):
 * capo, meter, credits, playing notes, chord voicings, start times and a bar map. Cleaning, setters and the one-line
 * text form of a bar map: `| Em7 | Em7(2) D/F#(2) | x2`.
 *
 * Chords are written as the shapes the player holds, relative to the capo, and `key` is the key of those shapes, as in
 * ChordPro. `soundingKey` gives the key the listener hears.
 *
 * Functions are pure, never mutate their input and never stamp `updatedAt` (the caller does).
 */
import { MAX_CHORD_SYMBOL, cleanSymbol } from './anchors';
import { NOTES, parseKey } from './details';
import type { Bar, BarChord, BarRow, ID, Section, Song } from './types';

export const CAPO_MAX = 11;
export const CREDIT_MAX = 120;
export const PLAY_NOTE_MAX = 200;
export const BAR_ROWS_MAX = 64;
export const BARS_PER_ROW_MAX = 32;
export const CHORDS_PER_BAR_MAX = 16;
export const BEATS_MAX = 32;
export const REPEAT_MAX = 16;
export const SHAPES_MAX = 60;
const FRET_MAX = 24;
/** The latest start time kept: two hours. */
const START_MAX = 7200;

/** The song fields of this module, as one list: cleaning, comparing and copying use it. */
export const SONG_CHART_FIELDS = ['capo', 'meter', 'writer', 'copyright', 'playNote', 'shapes'] as const;
type SongChart = Pick<Song, (typeof SONG_CHART_FIELDS)[number]>;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const intIn = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi ? x : undefined);

/** One line of text, cut to `max` code points. undefined when it is empty or not a string. Spaces at the ends stay when `typing`. */
function cleanText(x: unknown, max: number, typing = false): string | undefined {
  if (typeof x !== 'string') return undefined;
  const one = x.replace(/[\r\n\t]+/g, ' ');
  const cut = Array.from(typing ? one : one.trim()).slice(0, max).join('');
  return cut.trim() ? cut : undefined;
}

export const cleanCapo = (x: unknown): number | undefined => intIn(x, 1, CAPO_MAX);

/** '4/4', '6/8': 1 to 32 beats over 1, 2, 4, 8 or 16. undefined for anything else. */
export function cleanMeter(x: unknown): string | undefined {
  const m = typeof x === 'string' ? /^\s*(\d{1,2})\s*\/\s*(1|2|4|8|16)\s*$/.exec(x) : null;
  const beats = m ? Number(m[1]) : 0;
  return m && beats >= 1 && beats <= BEATS_MAX ? `${beats}/${m[2]}` : undefined;
}

/** The beats in one bar: the top number of the meter, or 4. */
export function beatsPerBar(meter: string | undefined): number {
  return Number(cleanMeter(meter)?.split('/')[0] ?? 4);
}

/** Six frets from the low E string to the high E string; null is a muted string. undefined when it is not that. */
export function cleanShape(x: unknown): (number | null)[] | undefined {
  if (!Array.isArray(x) || x.length !== 6) return undefined;
  const ok = x.every((f) => f === null || intIn(f, 0, FRET_MAX) !== undefined) && x.some((f) => f !== null);
  return ok ? (x.slice() as (number | null)[]) : undefined;
}

function cleanShapes(x: unknown): Song['shapes'] {
  if (!isObj(x)) return undefined;
  const entries = Object.keys(x).flatMap((k) => {
    const symbol = cleanSymbol(k);
    const shape = cleanShape(x[k]);
    return symbol && symbol !== '__proto__' && shape ? [[symbol, shape] as const] : [];
  });
  return entries.length ? Object.fromEntries(entries.slice(0, SHAPES_MAX)) : undefined;
}

/** A start time in seconds, kept to a tenth. */
export function cleanStart(x: unknown): number | undefined {
  return typeof x === 'number' && x >= 0 && x <= START_MAX ? Math.round(x * 10) / 10 : undefined;
}

function cleanBar(x: unknown): Bar {
  if (!Array.isArray(x)) return [];
  return x.slice(0, CHORDS_PER_BAR_MAX).flatMap((c): BarChord[] => {
    const symbol = isObj(c) && typeof c.symbol === 'string' ? cleanSymbol(c.symbol) : '';
    if (!symbol) return [];
    const beats = intIn((c as Obj).beats, 1, BEATS_MAX);
    return [beats ? { symbol, beats } : { symbol }];
  });
}

/** A bar map as stored. Bars and rows with no chords are dropped; undefined when nothing is left. */
export function cleanBars(x: unknown): BarRow[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const rows = x.slice(0, BAR_ROWS_MAX).flatMap((r): BarRow[] => {
    if (!isObj(r) || !Array.isArray(r.bars)) return [];
    const bars = r.bars.slice(0, BARS_PER_ROW_MAX).map(cleanBar).filter((b) => b.length);
    const repeat = intIn(r.repeat, 2, REPEAT_MAX);
    return bars.length ? [repeat ? { bars, repeat } : { bars }] : [];
  });
  return rows.length ? rows : undefined;
}

/** Drops the fields that are undefined, so a song with none of them is stored as before. */
function defined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** The chart fields of a stored song, each cleaned; a bad one is left out, never the song. */
export function cleanSongChart(x: Obj): SongChart {
  return defined<SongChart>({
    capo: cleanCapo(x.capo),
    meter: cleanMeter(x.meter),
    writer: cleanText(x.writer, CREDIT_MAX, true),
    copyright: cleanText(x.copyright, CREDIT_MAX, true),
    playNote: cleanText(x.playNote, PLAY_NOTE_MAX, true),
    shapes: cleanShapes(x.shapes),
  });
}

/** The chart fields of a stored section. */
export function cleanSectionChart(x: Obj): Pick<Section, 'bars' | 'playNote'> {
  return defined<Pick<Section, 'bars' | 'playNote'>>({ bars: cleanBars(x.bars), playNote: cleanText(x.playNote, PLAY_NOTE_MAX, true) });
}

export const hasBars = (section: Pick<Section, 'bars'>): boolean => !!section.bars?.length;

/** What the songwriter may set on the song, each optional. null (or '') clears a field. */
export interface SongInfo {
  capo?: number | null;
  meter?: string | null;
  writer?: string | null;
  copyright?: string | null;
  playNote?: string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Sets the fields that are in `info`; a value that is not valid clears its field. Same object when nothing changes. */
export function setSongInfo<S extends SongChart>(song: S, info: SongInfo): S {
  const clean = cleanSongChart(info as Obj);
  const next: S = { ...song };
  for (const k of ['capo', 'meter', 'writer', 'copyright', 'playNote'] as const) {
    if (!(k in info)) continue;
    if (clean[k] === undefined) delete next[k];
    else Object.assign(next, { [k]: clean[k] });
  }
  return SONG_CHART_FIELDS.every((k) => same(next[k], song[k])) ? song : next;
}

/** Sets a section's bar map or playing note; null clears it, undefined leaves it. Same song when nothing changes. */
export function setSectionChart(song: Song, sectionId: ID, chart: { bars?: BarRow[] | null; playNote?: string | null }): Song {
  const section = Object.hasOwn(song.sections, sectionId) ? song.sections[sectionId] : undefined;
  if (!section) return song;
  const next: Section = { ...section };
  const clean = cleanSectionChart(chart as Obj);
  for (const k of ['bars', 'playNote'] as const) {
    if (chart[k] === undefined) continue;
    if (clean[k] === undefined) delete next[k];
    else Object.assign(next, { [k]: clean[k] });
  }
  if (same(next.bars, section.bars) && next.playNote === section.playNote) return song;
  return { ...song, sections: { ...song.sections, [sectionId]: next } };
}

/** When one place in the play order starts, in seconds; null clears it. Same song when nothing changes. */
export function setStartTime(song: Song, occurrenceId: ID, seconds: number | null): Song {
  const at = cleanStart(seconds);
  const occ = song.arrangement.find((o) => o.id === occurrenceId);
  if (!occ || occ.startsAt === at) return song;
  return {
    ...song,
    arrangement: song.arrangement.map((o) => (o === occ ? { id: o.id, sectionId: o.sectionId, ...(at === undefined ? {} : { startsAt: at }) } : o)),
  };
}

/** The key the listener hears: the written key moved up by the capo. A key the app does not know is returned as it is. */
export function soundingKey(song: Pick<Song, 'key' | 'capo'>): string {
  const k = parseKey(song.key);
  if (!k || !song.capo) return song.key ?? '';
  return `${NOTES[(NOTES.indexOf(k.tonic) + song.capo) % 12]} ${k.mode}`;
}

/** The symbols a chord name may have. Strict, so that `[Bridge]` or the word "Add" is never read as a chord. */
const CHORD = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|omit|no|alt|mi|ma|m|M|Δ|°|ø|o(?=7)|\+|-|\d|[#b♯♭](?=\d)|\((?=[^)]*\)))*(?:[\d,#b♯♭a-z]*\))?(?:\/9)?(?:\/[A-G][#b♯♭]?)?$/;
const NO_CHORD = /^N\.?C\.?$/i;

/** True for a chord name such as G, Em7, D/F#, Bb(add9) or N.C. */
export function isChordName(s: string): boolean {
  return s.length <= MAX_CHORD_SYMBOL + 4 && (CHORD.test(s) || NO_CHORD.test(s));
}

/** A bar map as text, one row a line: `| Em7 | Em7(2) D/F#(2) | x2`. Empty for no bars. */
export function barsToText(rows: readonly BarRow[] | undefined): string {
  return (rows ?? [])
    .map((r) => `| ${r.bars.map((b) => b.map((c) => (c.beats ? `${c.symbol}(${c.beats})` : c.symbol)).join(' ')).join(' | ')} |${r.repeat ? ` x${r.repeat}` : ''}`)
    .join('\n');
}

/** The beats of each chord in a bar: as written, and the beats that are left shared out from the first chord on. */
export function barBeats(bar: Bar, perBar: number): number[] {
  const open = bar.filter((c) => !c.beats).length;
  let left = Math.max(open, perBar - bar.reduce((n, c) => n + (c.beats ?? 0), 0));
  let todo = open;
  return bar.map((c) => {
    if (c.beats) return c.beats;
    const n = Math.ceil(left / todo--);
    left -= n;
    return n;
  });
}

/** A bar map as the lines of a ChordPro grid, one cell for each beat: `| Em7 . D/F# . |`, `|: G . . . :| x3`. */
export function barsToGrid(rows: readonly BarRow[], perBar: number): string[] {
  return rows.map((r) => {
    const bars = r.bars.map((b) => {
      const beats = barBeats(b, perBar);
      return b.flatMap((c, i) => [c.symbol, ...Array<string>(beats[i]! - 1).fill('.')]).join(' ');
    });
    const body = bars.join(' | ');
    return r.repeat ? `|: ${body} :|${r.repeat > 2 ? ` x${r.repeat}` : ''}` : `| ${body} |`;
  });
}

const BAR_LINE = /^(?:\|\||\|:|:\|:?|\|\.|\|\d?|\|)$/;

/**
 * One row of bars, in the text form or as a ChordPro grid line (`.` holds the chord for one more beat, `%` repeats the
 * bar before). null when the line is not a row of bars. Words before the first bar line and after the last are margin
 * notes; only a repeat count (`x2`) is read from them.
 */
export function parseBarRow(line: string, perBar = 4, before?: Bar): BarRow | null {
  const first = line.indexOf('|') - (line[line.indexOf('|') - 1] === ':' ? 1 : 0);
  const last = line.lastIndexOf('|');
  if (last < 0) return null;
  const tail = line.slice(last + 1);
  // A bar line at the end may be missing when a row is typed: `| G | C`.
  const typed = tail.trim() && !/^\s*[:.]?\s*(?:[x×*]\s*\d+\b|\d+\s*[x×]|\*|\()/i.test(tail) && tail.trim().split(/\s+/).every((t) => isCell(t));
  const body = (typed ? `${line.slice(first)} |` : line.slice(first, last + 1)).replace(/(\|\||\|:|:\|:?|\|)/g, ' $1 ');
  const tokens = body.trim().split(/\s+/);
  const cells = tokens.includes('.');
  const bars: Bar[] = [];
  let bar: BarChord[] = [];
  let prev = before;
  const close = () => {
    if (!bar.length) return;
    const done = bar.map((c) => (bar.length === 1 && c.beats === perBar ? { symbol: c.symbol } : c));
    bars.push(done);
    prev = done;
    bar = [];
  };
  for (const t of tokens) {
    if (BAR_LINE.test(t)) close();
    else if (t === '%' || t === '%%') {
      if (!prev) return null;
      bars.push(prev.map((c) => ({ ...c })));
    } else if (t === '.' || t === '/') {
      const c = bar[bar.length - 1];
      if (c) c.beats = Math.min(BEATS_MAX, (c.beats ?? 1) + 1);
      else bar.push({ symbol: 'N.C.', beats: 1 });
    } else {
      const m = /^(.+?)\((\d{1,2})\)$/.exec(t);
      // `G7(13)` is a chord and `G(2)` is two beats: a count of beats fits in the bar, an added note does not.
      const beats = m && Number(m[2]) >= 1 && Number(m[2]) <= Math.max(perBar, 8) ? Number(m[2]) : undefined;
      const name = beats ? m![1]! : t;
      if (!isChordName(name)) return null;
      const symbol = cleanSymbol(name);
      bar.push(beats || cells ? { symbol, beats: beats ?? 1 } : { symbol });
    }
  }
  close();
  if (!bars.length) return null;
  const times = /[x×]\s*(\d{1,2})|(\d{1,2})\s*[x×]/i.exec(typed ? '' : tail);
  const repeat = intIn(Number(times?.[1] ?? times?.[2]), 2, REPEAT_MAX) ?? (/^[^|]*\|:/.test(line) && /:\|[^|]*$/.test(line) ? 2 : undefined);
  return cleanBars([{ bars, repeat }])?.[0] ?? null;
}

/** What may come after the last bar line of a typed row: nothing, `x2`, `(2x)`, or a note in brackets. */
const ROW_END = /^\s*[:.]?\s*\(?\s*(?:[x×*]\s*\d{1,2}|\d{1,2}\s*[x×])?\s*\)?\s*\*?\s*(?:\([^()]*\))?\s*$/i;
const isCell = (t: string) => t === '.' || t === '%' || isChordName(t.replace(/\(\d{1,2}\)$/, ''));

/** A bar map typed or pasted as text. `bad` is the first line that is not a row of bars. Empty text gives no rows. */
export function parseBars(text: string, perBar = 4): { ok: true; rows: BarRow[] } | { ok: false; bad: string } {
  const rows: BarRow[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const full = /^(\||:)/.test(line) ? line : `| ${line}`;
    const row = parseBarRow(full, perBar, rows[rows.length - 1]?.bars.slice(-1)[0]);
    // A typed row keeps every word or is refused: `| G | Dmj` must not become `| G |`.
    const tail = full.slice(full.lastIndexOf('|') + 1);
    if (!row || !(ROW_END.test(tail) || tail.trim().split(/\s+/).every(isCell))) return { ok: false, bad: line };
    rows.push(row);
  }
  return { ok: true, rows };
}

/** 63 → '1:03', 63.5 → '1:03.5'. */
export function formatTime(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}${tenths % 10 ? `.${tenths % 10}` : ''}`;
}

/** '1:03.5', '0:12' or '83' (seconds) as seconds. null when it is not a time. */
export function parseTime(text: string): number | null {
  const m = /^\s*(?:(\d{1,3}):([0-5]?\d(?:\.\d+)?)|(\d{1,4}(?:\.\d+)?))\s*$/.exec(text);
  if (!m) return null;
  return cleanStart(m[3] ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2])) ?? null;
}
