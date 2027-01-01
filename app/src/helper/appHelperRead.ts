/**
 * The app helper's read tools (epic #137, #147): listSongs, listAlbums, readSong, searchSongs, listBands.
 * They read the draft state and change nothing. Each returns text for the model, or a reason.
 */
import { checkSchema, cutText, displayTitle, songSummary, songsInView, songsUsingBand, sortBands, toChordPro, type AppState, type JsonSchema, type Song, type SongView } from '@verses-and-vinyl/domain';
import type { ToolDef } from './chatProvider';

const LIST_MAX = 200;
const SEARCH_MAX = 50;
const REPLY_MAX = 40_000;

const idString: JsonSchema = { type: 'string', minLength: 1, maxLength: 200 };

const READ_SCHEMAS: Record<string, JsonSchema> = {
  listSongs: { type: 'object', properties: { view: { type: 'string', enum: ['all', 'singles', 'recent', 'new'] } }, additionalProperties: false },
  listAlbums: { type: 'object', properties: {}, additionalProperties: false },
  readSong: { type: 'object', properties: { songId: idString }, required: ['songId'], additionalProperties: false },
  searchSongs: { type: 'object', properties: { text: { type: 'string', minLength: 1, maxLength: 200 } }, required: ['text'], additionalProperties: false },
  listBands: { type: 'object', properties: {}, additionalProperties: false },
};

export const READ_TOOLS: ToolDef[] = [
  { name: 'listSongs', description: 'List songs: id, title, key, tempo, first line, last edit. View: all (default), singles (on no album), recent, or new.', input_schema: READ_SCHEMAS.listSongs },
  { name: 'listAlbums', description: 'List albums: id, name, colour and the songs on each, in track order.', input_schema: READ_SCHEMAS.listAlbums },
  { name: 'readSong', description: 'Read one whole song as ChordPro, with the ids of its sections, lines and chords, so a change tool can name them.', input_schema: READ_SCHEMAS.readSong },
  { name: 'searchSongs', description: 'Find songs whose title, lyrics or sound contain some text.', input_schema: READ_SCHEMAS.searchSongs },
  { name: 'listBands', description: 'List saved bands: id, name, players (instrument, qualities, name) and the songs that use each.', input_schema: READ_SCHEMAS.listBands },
];

export const isReadTool = (name: string) => Object.prototype.hasOwnProperty.call(READ_SCHEMAS, name);

export interface ReadCtx {
  now: number;
  /** When each song was made, by song id (the library index has it; a song does not). */
  createdAt?: Record<string, number>;
}

export type ReadResult = { ok: true; text: string } | { ok: false; reason: string };

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const json = (v: unknown) => JSON.stringify(v);

function cut(text: string): string {
  return text.length > REPLY_MAX ? `${cutText(text, REPLY_MAX)}\n(Cut: too long. Ask for less.)` : text;
}

export function runReadTool(name: string, raw: unknown, state: AppState, ctx: ReadCtx): ReadResult {
  const bad = isReadTool(name) ? checkSchema(READ_SCHEMAS[name]!, raw) : `There is no tool called "${name.slice(0, 80)}".`;
  if (bad) return { ok: false, reason: bad };
  const input = (raw ?? {}) as Record<string, unknown>;
  switch (name) {
    case 'listSongs': return { ok: true, text: cut(listSongs(state, ctx, (input.view as SongView | undefined) ?? 'all')) };
    case 'listAlbums': return { ok: true, text: cut(listAlbums(state)) };
    case 'readSong': return readSong(state, String(input.songId));
    case 'listBands': return { ok: true, text: cut(listBands(state)) };
    default: return { ok: true, text: cut(searchSongs(state, String(input.text))) };
  }
}

function listSongs(state: AppState, ctx: ReadCtx, view: SongView): string {
  const entries = state.songs.map((s) => ({ id: s.id, updatedAt: s.updatedAt, createdAt: ctx.createdAt?.[s.id] }));
  const ids = songsInView(view, entries, ctx.now, state.albums).map((e) => e.id);
  const byId = new Map(state.songs.map((s) => [s.id, s]));
  const rows = ids.slice(0, LIST_MAX).map((id) => {
    const s = byId.get(id)!;
    return { id, title: displayTitle(s), key: s.key || '', bpm: s.bpm ?? null, firstLine: songSummary(s).firstLine, updated: Number.isFinite(s.updatedAt) ? day(s.updatedAt) : '' };
  });
  const more = ids.length > rows.length ? `\n(${ids.length - rows.length} more songs not shown.)` : '';
  const note = view === 'new' && !ctx.createdAt ? '\n(The app has no made-on dates here, so "new" is empty.)' : '';
  return `${json(rows)}${more}${note}`;
}

function listAlbums(state: AppState): string {
  const title = new Map(state.songs.map((s) => [s.id, displayTitle(s)]));
  return json(state.albums.map((a) => ({ id: a.id, name: a.name, colour: a.color, tracks: a.trackIds.map((id) => ({ id, title: title.get(id) ?? '(missing song)' })) })));
}

function listBands(state: AppState): string {
  return json(sortBands(state.bands ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    players: b.players,
    songs: songsUsingBand(state.songs, b.id).map((s) => ({ id: s.id, title: displayTitle(s) })),
  })));
}

function readSong(state: AppState, id: string): ReadResult {
  const song = state.songs.find((s) => s.id === id);
  if (!song) return { ok: false, reason: `No song with id "${id}".` };
  const structure = {
    key: song.key || '',
    bpm: song.bpm ?? null,
    sound: song.sound || '',
    instrumental: song.instrumental === true,
    // With a band, the band's players play the song (listBands); `players` are its own, used with no band.
    bandId: song.bandId ?? null,
    players: song.players ?? [],
    // Each play-order place has its own id (occurrenceId); a linked repeat points at the same section.
    playOrder: song.arrangement.map((o) => ({ occurrenceId: o.id, sectionId: o.sectionId })),
    sections: Object.values(song.sections).map((sec) => ({
      id: sec.id,
      kind: sec.kind,
      name: sec.name,
      lines: sec.lines.map((l) => ({ id: l.id, text: cutText(oneLine(l.text), 30), chords: l.chords.map((c) => ({ id: c.id, symbol: c.symbol, offset: c.offset })) })),
    })),
  };
  // Ids first, so a cut keeps them. The short line text only tells the lines apart.
  return { ok: true, text: cut(`Ids (lines in the order of the song below):\n${json(structure)}\n\n${toChordPro(song)}`) };
}

function searchSongs(state: AppState, text: string): string {
  const needle = text.toLowerCase();
  const hits: { id: string; title: string; in: string[]; match: string }[] = [];
  for (const s of state.songs) {
    const where: string[] = [];
    let match = '';
    if (s.title.toLowerCase().includes(needle)) where.push('title');
    const lyric = lyricMatch(s, needle);
    if (lyric !== null) {
      where.push('lyrics');
      match = lyric;
    }
    if ((s.sound ?? '').toLowerCase().includes(needle)) where.push('sound');
    if (where.length) hits.push({ id: s.id, title: displayTitle(s), in: where, match });
  }
  const more = hits.length > SEARCH_MAX ? `\n(${hits.length - SEARCH_MAX} more songs match.)` : '';
  return `${json(hits.slice(0, SEARCH_MAX))}${more}`;
}

function lyricMatch(song: Song, needle: string): string | null {
  for (const sec of Object.values(song.sections)) {
    for (const l of sec.lines) if (l.text.toLowerCase().includes(needle)) return oneLine(l.text).slice(0, 80);
  }
  return null;
}
