import { instrumentsUsed, playersFromPrompts } from '@verses-and-vinyl/domain';
import type { Band, DemoSound, Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';

/**
 * "Use these settings" (#210): puts a demo's key, tempo, sound, players and Instrumental back into the song.
 * The caller sends it as one edit, so one Undo puts all five back. Each step goes through the action catalog,
 * like every other change a button makes.
 *
 * Bands (epic #211, #216): when the demo's band still exists and plays what the demo saved, the song uses that band
 * again. Else a band the song uses now stays when it plays what the demo saved. Otherwise the song gets the demo's
 * players as its own (with their names, from the band copy) and its band link is cleared.
 */
/** True when the demo's band still plays what the demo saved, and the song does not use it now (#216). */
export function picksBandAgain(song: Pick<Song, 'bandId'>, s: DemoSound, bands: readonly Band[]): boolean {
  if (!s.band || song.bandId === s.band.id) return false;
  const band = bands.find((b) => b.id === s.band!.id);
  return !!band && instrumentsUsed(band).join('\n') === s.instruments.join('\n');
}

export function applyDemoSound(song: Song, s: DemoSound, bands: readonly Band[] = []): Song {
  let next = runSongAction(song, 'setKey', { key: s.key });
  next = runSongAction(next, 'setTempo', { bpm: s.bpm });
  next = runSongAction(next, 'setSound', { sound: s.sound });
  const saved = s.instruments.join('\n');
  const plays = (bandId: string | undefined) => {
    const band = bandId ? bands.find((b) => b.id === bandId) : undefined;
    return !!band && instrumentsUsed(band).join('\n') === saved;
  };
  if (s.band && plays(s.band.id)) {
    if (next.bandId !== s.band.id) next = runSongAction(next, 'setBand', { bandId: s.band.id }, undefined, [...bands]);
  } else if (!plays(next.bandId)) {
    if (next.bandId) next = runSongAction(next, 'setBand', { bandId: null });
    const copy = s.band && instrumentsUsed(s.band).join('\n') === saved ? s.band.players : playersFromPrompts(s.instruments);
    if (instrumentsUsed(next).join('\n') !== saved) next = runSongAction(next, 'setPlayers', { players: copy });
  }
  return runSongAction(next, 'setInstrumental', { on: s.instrumental });
}
