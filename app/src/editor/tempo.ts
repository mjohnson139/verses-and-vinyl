import { cleanBpm } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';

/**
 * The Tempo field, typed into (the old `typeBpm`): a half-typed tempo ('12' on the way from 120 to 125)
 * keeps the stored one; an empty field clears it. The same song when nothing changes, else the catalog's `setTempo`.
 */
export function setTempoFromText(song: Song, text: string): Song {
  const bpm = text.trim() ? cleanBpm(text) : null;
  if (text.trim() && bpm === null) return song;
  if ((song.bpm ?? null) === bpm) return song;
  return runSongAction(song, 'setTempo', { bpm });
}
