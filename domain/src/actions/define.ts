/** Shared plumbing for the actions: building one, finding things in the state, and stamping changes. */
import type { Album } from '../albums';
import { INSTRUMENT_MAX, PLAYERS_MAX, PLAYER_NAME_MAX, QUALITIES_MAX } from '../bands';
import { touch } from '../song';
import type { ID, LyricLine, Section, Song } from '../types';
import { checkSchema, type JsonSchema } from './schema';
import type { Action, ActionCtx, AppState } from './types';

/** Roomy: the editor's title field had no limit before the catalog, so a long title must still type. */
export const SONG_TITLE_MAX = 300;
/** Roomy: a paste of a whole song arrives as one setLineText call (its line breaks make the lines), so it must fit. */
export const LINE_TEXT_MAX = 100_000;

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

// ---- Schema pieces ----
export const idField = (description: string): JsonSchema => ({ type: 'string', minLength: 1, maxLength: 200, description });
export const objectSchema = (properties: Record<string, JsonSchema>, required: string[]): JsonSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

/** A player list, as `setPlayers` and the band actions take it. */
export const playersSchema: JsonSchema = {
  type: 'array',
  maxItems: PLAYERS_MAX,
  items: objectSchema(
    {
      instrument: { type: 'string', maxLength: INSTRUMENT_MAX },
      qualities: { type: 'string', maxLength: QUALITIES_MAX },
      name: { type: 'string', maxLength: PLAYER_NAME_MAX },
    },
    ['instrument'],
  ),
};

// ---- Building an action ----
interface Spec<I> {
  name: string;
  description: string;
  input: JsonSchema;
  examples: I[];
  destructive?: boolean;
  /** Checks against the state. Returns a reason (a string), or the input, normalised. */
  refine?: (input: I, state: AppState) => string | I;
  apply: (state: AppState, input: I, ctx: ActionCtx) => AppState;
}

export function defineAction<I>(spec: Spec<I>): Action<I> {
  const { refine, ...rest } = spec;
  return {
    ...rest,
    validate(raw, state) {
      try {
        const bad = checkSchema(spec.input, raw);
        if (bad) return { ok: false, reason: bad };
        const out = refine ? refine(raw as I, state) : (raw as I);
        return typeof out === 'string' ? { ok: false, reason: out } : { ok: true, input: out };
      } catch {
        return { ok: false, reason: 'The input could not be read.' };
      }
    },
  };
}

// ---- Finding things ----
export function findSong(state: AppState, songId: ID): Song | string {
  return state.songs.find((s) => s.id === songId) ?? `No song with id "${songId}".`;
}

export function findAlbum(state: AppState, albumId: ID): Album | string {
  return state.albums.find((a) => a.id === albumId) ?? `No album with id "${albumId}".`;
}

export function findSection(song: Song, sectionId: ID): Section | string {
  return hasOwn(song.sections, sectionId) ? song.sections[sectionId]! : `No section with id "${sectionId}" in that song.`;
}

export function findOccurrence(song: Song, occurrenceId: ID): number | string {
  const i = song.arrangement.findIndex((o) => o.id === occurrenceId);
  return i < 0 ? `No section in the play order with id "${occurrenceId}".` : i;
}

export function findLine(state: AppState, ids: { songId: ID; sectionId: ID; lineId: ID }): { song: Song; section: Section; line: LyricLine } | string {
  const song = findSong(state, ids.songId);
  if (typeof song === 'string') return song;
  const section = findSection(song, ids.sectionId);
  if (typeof section === 'string') return section;
  const line = section.lines.find((l) => l.id === ids.lineId);
  return line ? { song, section, line } : `No line with id "${ids.lineId}" in that section.`;
}

// ---- Applying ----
/** Changes one song. A song that comes back as the same object is not touched. */
export function mapSong(state: AppState, songId: ID, ctx: ActionCtx, fn: (song: Song) => Song): AppState {
  let changed = false;
  const songs = state.songs.map((s) => {
    if (s.id !== songId) return s;
    const next = fn(s);
    if (next === s) return s;
    changed = true;
    return touch(next, ctx.now);
  });
  return changed ? { ...state, songs } : state;
}

/** Changes one album. An album that comes back as the same object is not touched. */
export function mapAlbum(state: AppState, albumId: ID, ctx: ActionCtx, fn: (album: Album) => Album): AppState {
  let changed = false;
  const albums = state.albums.map((a) => {
    if (a.id !== albumId) return a;
    const next = fn(a);
    if (next === a) return a;
    changed = true;
    return { ...next, updatedAt: ctx.now };
  });
  return changed ? { ...state, albums } : state;
}
