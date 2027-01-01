import { instrumentsUsed, playersFromPrompts, songWithBand } from '@verses-and-vinyl/domain';
import type { Band, DemoSound, Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';

/**
 * "Use these settings" (#210): puts a demo's key, tempo, sound, players and Instrumental back into the song.
 * The caller sends it as one edit, so one Undo puts all five back. Each step goes through the action catalog,
 * like every other change a button makes.
 *
 * Bands (epic #211): a song that uses a band keeps it when the band still plays what the demo saved. Otherwise
 * the song gets the demo's players as its own, and its band link is cleared, so it plays what the demo saved.
 */
export function applyDemoSound(song: Song, s: DemoSound, bands: readonly Band[] = []): Song {
  let next = runSongAction(song, 'setKey', { key: s.key });
  next = runSongAction(next, 'setTempo', { bpm: s.bpm });
  next = runSongAction(next, 'setSound', { sound: s.sound });
  const bandPlays = next.bandId && bands.some((b) => b.id === next.bandId)
    ? instrumentsUsed(songWithBand(next, bands)).join('\n') === s.instruments.join('\n')
    : false;
  if (!bandPlays) {
    if (next.bandId) next = runSongAction(next, 'setBand', { bandId: null });
    if (instrumentsUsed(next).join('\n') !== s.instruments.join('\n')) next = runSongAction(next, 'setPlayers', { players: playersFromPrompts(s.instruments) });
  }
  return runSongAction(next, 'setInstrumental', { on: s.instrumental });
}
