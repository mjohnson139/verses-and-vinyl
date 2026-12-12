/** The album actions. Each one wraps the album function of the same job; none of them changes a song. */
import {
  ALBUM_COLORS, ALBUM_NAME_MAX, addToAlbum, cleanAlbumName, createAlbum, deleteAlbum, moveTrack, nextAlbumColor, removeFromAlbum, renameAlbum, setAlbumColor,
  type AlbumColor,
} from '../albums';
import { defineAction, findAlbum, findSong, idField, mapAlbum, objectSchema } from './define';
import type { AppState } from './types';

/** Roomy: Undo of a deleted album sends all of its tracks in one call. */
const ALBUM_TRACKS_MAX = 5000;

const albumId = idField('The id of the album.');
const songIdField = idField('The id of the song.');
const name = { type: 'string' as const, maxLength: ALBUM_NAME_MAX };
const color = { type: 'string' as const, enum: [...ALBUM_COLORS] };

interface AlbumOnly { albumId: string }

/** A reason when any id is not a song in the state. */
function missingSong(state: AppState, ids: string[]): string | null {
  for (const id of ids) {
    const s = findSong(state, id);
    if (typeof s === 'string') return s;
  }
  return null;
}

/** A reason when the album is missing, or does not hold the song. */
function trackReason(state: AppState, i: AlbumOnly & { songId: string }): string | null {
  const album = findAlbum(state, i.albumId);
  if (typeof album === 'string') return album;
  return album.trackIds.includes(i.songId) ? null : `Song "${i.songId}" is not on that album.`;
}

const albumReason = (state: AppState, id: string) => {
  const a = findAlbum(state, id);
  return typeof a === 'string' ? a : null;
};

export const createAlbumAction = defineAction<{ name: string; color?: AlbumColor; songIds?: string[] }>({
  name: 'createAlbum',
  description: 'Make an album. Optional: a colour and songs to put on it, in order.',
  input: objectSchema({ name, color, songIds: { type: 'array', items: songIdField, maxItems: ALBUM_TRACKS_MAX } }, ['name']),
  examples: [{ name: 'Road songs' }, { name: 'Set for Friday', color: 'gold', songIds: ['s1', 's2'] }],
  refine: (i, state) => {
    const clean = cleanAlbumName(i.name);
    if (!clean) return 'name: must not be empty.';
    return missingSong(state, i.songIds ?? []) ?? { ...i, name: clean };
  },
  apply: (state, i, ctx) => {
    const album = createAlbum(i.name, ctx.now, { color: i.color ?? nextAlbumColor(state.albums), trackIds: i.songIds, makeId: ctx.makeId });
    return album ? { ...state, albums: [...state.albums, album] } : state;
  },
});

export const renameAlbumAction = defineAction<AlbumOnly & { name: string }>({
  name: 'renameAlbum',
  description: "Change an album's name.",
  input: objectSchema({ albumId, name }, ['albumId', 'name']),
  examples: [{ albumId: 'a1', name: 'Road songs' }],
  refine: (i, state) => albumReason(state, i.albumId) ?? (cleanAlbumName(i.name) ? { ...i, name: cleanAlbumName(i.name) } : 'name: must not be empty.'),
  apply: (state, i, ctx) => mapAlbum(state, i.albumId, ctx, (a) => renameAlbum(a, i.name)),
});

export const setAlbumColorAction = defineAction<AlbumOnly & { color: AlbumColor }>({
  name: 'setAlbumColor',
  description: "Change an album's colour.",
  input: objectSchema({ albumId, color }, ['albumId', 'color']),
  examples: [{ albumId: 'a1', color: 'violet' }],
  refine: (i, state) => albumReason(state, i.albumId) ?? i,
  apply: (state, i, ctx) => mapAlbum(state, i.albumId, ctx, (a) => setAlbumColor(a, i.color)),
});

export const addToAlbumAction = defineAction<AlbumOnly & { songIds: string[]; at?: number }>({
  name: 'addToAlbum',
  description: 'Put songs on an album, at the end or at a track position (0 is first). A song already on it stays where it is.',
  input: objectSchema(
    { albumId, songIds: { type: 'array', items: songIdField, minItems: 1, maxItems: ALBUM_TRACKS_MAX }, at: { type: 'integer', minimum: 0, description: 'The track position: 0 is first.' } },
    ['albumId', 'songIds'],
  ),
  examples: [{ albumId: 'a1', songIds: ['s1'] }, { albumId: 'a1', songIds: ['s2', 's3'], at: 0 }],
  refine: (i, state) => albumReason(state, i.albumId) ?? missingSong(state, i.songIds) ?? i,
  apply: (state, i, ctx) =>
    mapAlbum(state, i.albumId, ctx, (album) => {
      let next = album;
      let pos = i.at;
      for (const id of i.songIds) {
        const added = addToAlbum(next, id, pos);
        if (added !== next && pos !== undefined) pos += 1;
        next = added;
      }
      return next;
    }),
});

export const removeFromAlbumAction = defineAction<AlbumOnly & { songId: string }>({
  name: 'removeFromAlbum',
  description: 'Take a song off an album. The song itself is kept.',
  input: objectSchema({ albumId, songId: songIdField }, ['albumId', 'songId']),
  examples: [{ albumId: 'a1', songId: 's1' }],
  refine: (i, state) => trackReason(state, i) ?? i,
  apply: (state, i, ctx) => mapAlbum(state, i.albumId, ctx, (a) => removeFromAlbum(a, i.songId)),
});

export const moveTrackAction = defineAction<AlbumOnly & { songId: string; to: number }>({
  name: 'moveTrack',
  description: 'Move a song to a new track position on an album (0 is first).',
  input: objectSchema({ albumId, songId: songIdField, to: { type: 'integer', minimum: 0 } }, ['albumId', 'songId', 'to']),
  examples: [{ albumId: 'a1', songId: 's2', to: 0 }],
  refine: (i, state) => trackReason(state, i) ?? i,
  apply: (state, i, ctx) => mapAlbum(state, i.albumId, ctx, (a) => moveTrack(a, a.trackIds.indexOf(i.songId), i.to)),
});

export const deleteAlbumAction = defineAction<AlbumOnly>({
  name: 'deleteAlbum',
  description: 'Delete an album. Its songs are kept.',
  destructive: true,
  input: objectSchema({ albumId }, ['albumId']),
  examples: [{ albumId: 'a1' }],
  refine: (i, state) => albumReason(state, i.albumId) ?? i,
  apply: (state, i) => ({ ...state, albums: deleteAlbum(state.albums, i.albumId) }),
});

export const albumActions = [createAlbumAction, renameAlbumAction, setAlbumColorAction, addToAlbumAction, removeFromAlbumAction, moveTrackAction, deleteAlbumAction];
