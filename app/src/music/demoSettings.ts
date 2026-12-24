import type { DemoSound, Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';

/**
 * "Use these settings" (#210): puts a demo's key, tempo, sound, instruments and Instrumental back into the song.
 * The caller sends it as one edit, so one Undo puts all five back. Each step goes through the action catalog,
 * like every other change a button makes.
 */
export function applyDemoSound(song: Song, s: DemoSound): Song {
  let next = runSongAction(song, 'setKey', { key: s.key });
  next = runSongAction(next, 'setTempo', { bpm: s.bpm });
  next = runSongAction(next, 'setSound', { sound: s.sound });
  next = runSongAction(next, 'setInstruments', { instruments: s.instruments });
  return runSongAction(next, 'setInstrumental', { on: s.instrumental });
}
