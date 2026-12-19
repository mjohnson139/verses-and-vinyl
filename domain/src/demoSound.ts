/**
 * The sound settings that made a demo (epic #207, #208). A demo record keeps a copy of the song's key, tempo,
 * typed sound, instruments and Instrumental at the time of the tap, so the songwriter can tell demos apart. Only
 * these five fields: never the lyrics, never a key to an account.
 */
import { cleanBpm, isKey } from './details';
import { cleanInstruments, instrumentsUsed, SOUND_MAX } from './sound';
import type { Song } from './types';

/** The instruments as `demoPrompt` sends them (`instrumentsUsed`), from any stored list. */
const used = (list: readonly unknown[]) => instrumentsUsed({ instruments: cleanInstruments(list) });

export interface DemoSound {
  /** One of the 24 keys, or '' for no key. */
  key: string;
  bpm: number | null;
  /** The typed sound, trimmed; '' when the songwriter typed none. */
  sound: string;
  instruments: string[];
  instrumental: boolean;
}

/** The snapshot of a song's sound settings, for a new demo. */
export function demoSoundOf(song: Pick<Song, 'key' | 'bpm' | 'sound' | 'instruments' | 'instrumental'>): DemoSound {
  return {
    key: isKey(song.key) ? song.key : '',
    bpm: cleanBpm(song.bpm),
    sound: (song.sound ?? '').trim().slice(0, SOUND_MAX),
    instruments: used(song.instruments ?? []),
    instrumental: song.instrumental === true,
  };
}

/**
 * A snapshot read from a demo record. A record from before #208 has none: null. A bad field is dropped (made
 * empty), not the snapshot, and never the demo: a demo costs money.
 */
export function parseDemoSound(x: unknown): DemoSound | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  return {
    key: isKey(o.key) ? o.key : '',
    bpm: o.bpm == null ? null : cleanBpm(o.bpm),
    sound: typeof o.sound === 'string' ? o.sound.trim().slice(0, SOUND_MAX) : '',
    instruments: Array.isArray(o.instruments) ? used(o.instruments) : [],
    instrumental: o.instrumental === true,
  };
}

/** The short line on a demo row, such as "D minor · 90 bpm" (a no-break space keeps "90 bpm" together); '' when the demo has neither. */
export function demoSoundLine(s: DemoSound | null | undefined): string {
  if (!s) return '';
  return [s.key, s.bpm ? `${s.bpm}\u00a0bpm` : ''].filter(Boolean).join(' · ');
}
