/**
 * Undo of an album change, as the catalog action that reverses it (epic #137, #146). The Undo toast runs it
 * like any other action, so it stamps and saves the same way.
 */
import type { ActionCtx, AppState, ID } from '@verses-and-vinyl/domain';

export interface AlbumCall {
  name: string;
  input: object;
  ctx?: Partial<ActionCtx>;
}

/** The call that reverses `name` with `input`, from the state before it ran. null for a change with no Undo. */
export function undoCall(before: AppState, name: string, input: { albumId: ID; songId?: ID }): AlbumCall | null {
  const album = before.albums.find((a) => a.id === input.albumId);
  if (!album) return null;
  const at = input.songId === undefined ? -1 : album.trackIds.indexOf(input.songId);
  if (name === 'removeFromAlbum' && input.songId !== undefined && at >= 0) return { name: 'addToAlbum', input: { albumId: album.id, songIds: [input.songId], at } };
  if (name === 'moveTrack' && input.songId !== undefined && at >= 0) return { name: 'moveTrack', input: { albumId: album.id, songId: input.songId, to: at } };
  // The album comes back with its own id, name, colour and tracks.
  if (name === 'deleteAlbum') return { name: 'createAlbum', input: { name: album.name, color: album.color, songIds: album.trackIds }, ctx: { makeId: () => album.id } };
  return null;
}

/**
 * The call, ready to run on the state as it is now: a restored album lists only the songs that still exist.
 * null when an album with that id is already there (a second tap on Undo): it must not make a copy.
 */
export function readyToRun(call: AlbumCall, now: AppState): AlbumCall | null {
  if (call.name !== 'createAlbum') return call;
  if (call.ctx?.makeId && now.albums.some((a) => a.id === call.ctx!.makeId!())) return null;
  const input = call.input as { songIds: ID[] };
  const have = new Set(now.songs.map((s) => s.id));
  return { ...call, input: { ...input, songIds: input.songIds.filter((id) => have.has(id)) } };
}
