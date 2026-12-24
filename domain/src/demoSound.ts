/**
 * The sound settings that made a demo (epic #207, #208). A demo record keeps a copy of the song's key, tempo,
 * typed sound, instruments and Instrumental at the time of the tap, so the songwriter can tell demos apart. Only
 * these five fields: never the lyrics, never a key to an account.
 */
import { cleanBpm, isKey } from './details';
import { INSTRUMENT_MAX, PLAYERS_MAX, QUALITIES_MAX } from './bands';
import { cutText } from './song';
import { instrumentsUsed, SOUND_MAX } from './sound';
import type { Song } from './types';

/** The most one player's prompt can hold: "instrument (qualities)". */
const PROMPT_MAX = INSTRUMENT_MAX + QUALITIES_MAX + 3;

/** The player prompts as `demoPrompt` sends them (`instrumentsUsed`), from any stored list: strings only, trimmed, no blanks. */
const used = (list: readonly unknown[]) =>
  list
    .filter((x): x is string => typeof x === 'string')
    .map((x) => cutText(x, PROMPT_MAX).trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .slice(0, PLAYERS_MAX);

export interface DemoSound {
  /** One of the 24 keys, or '' for no key. */
  key: string;
  bpm: number | null;
  /** The typed sound, trimmed; '' when the songwriter typed none. */
  sound: string;
  instruments: string[];
  instrumental: boolean;
}

/**
 * The snapshot of a song's sound settings, for a new demo. `instruments` holds the player prompts that went into the
 * request (epic #211): for a song with a band, pass `songWithBand(song, bands)`. A player name is never in it.
 */
export function demoSoundOf(song: Pick<Song, 'key' | 'bpm' | 'sound' | 'players' | 'instrumental'>): DemoSound {
  return {
    key: isKey(song.key) ? song.key : '',
    bpm: cleanBpm(song.bpm),
    sound: (song.sound ?? '').trim().slice(0, SOUND_MAX),
    instruments: instrumentsUsed(song),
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

export type DemoSoundField = keyof DemoSound;

/**
 * The settings of `now` that are different from `before`, the demo made just before it (#209). No marks when
 * either demo has no snapshot (a demo from before #208): there is nothing to compare.
 */
export function demoSoundChanges(now: DemoSound | null | undefined, before: DemoSound | null | undefined): DemoSoundField[] {
  if (!now || !before) return [];
  const out: DemoSoundField[] = [];
  if (now.key !== before.key) out.push('key');
  if (now.bpm !== before.bpm) out.push('bpm');
  if (now.sound !== before.sound) out.push('sound');
  if (now.instruments.join('\n') !== before.instruments.join('\n')) out.push('instruments');
  if (now.instrumental !== before.instrumental) out.push('instrumental');
  return out;
}

/** One part of the row line: its text, and whether it changed since the demo before. */
export interface DemoSoundPart {
  field: DemoSoundField;
  text: string;
  changed: boolean;
}

/**
 * The row line as parts (#209): the key and tempo when set, then a short word for each other setting that changed
 * ("New sound", "New instruments", "Instrumental" or "With vocals"). A removed key or tempo shows "No key" or
 * "No tempo" when it changed, so a change is never invisible.
 */
export function demoSoundParts(now: DemoSound | null | undefined, before: DemoSound | null | undefined): DemoSoundPart[] {
  if (!now) return [];
  const changed = new Set(demoSoundChanges(now, before));
  const parts: DemoSoundPart[] = [];
  if (now.key || changed.has('key')) parts.push({ field: 'key', text: now.key || 'No key', changed: changed.has('key') });
  if (now.bpm || changed.has('bpm')) parts.push({ field: 'bpm', text: now.bpm ? `${now.bpm}\u00a0bpm` : 'No tempo', changed: changed.has('bpm') });
  if (changed.has('sound')) parts.push({ field: 'sound', text: now.sound ? 'New sound' : 'No sound', changed: true });
  if (changed.has('instruments')) parts.push({ field: 'instruments', text: now.instruments.length ? 'New instruments' : 'No instruments', changed: true });
  if (changed.has('instrumental')) parts.push({ field: 'instrumental', text: now.instrumental ? 'Instrumental' : 'With vocals', changed: true });
  return parts;
}

/**
 * The players for a demo's saved prompts, for "Use these settings" (#210, epic #211): each prompt goes back as a
 * player, and "instrument (qualities)" splits into its two fields, so the player gives the same prompt again.
 */
export function playersFromPrompts(prompts: readonly string[]): { instrument: string; qualities?: string }[] {
  return prompts.map((p) => {
    const m = /^(.+?) \((.+)\)$/.exec(p);
    return m && m[1]!.length <= INSTRUMENT_MAX && m[2]!.length <= QUALITIES_MAX ? { instrument: m[1]!, qualities: m[2]! } : { instrument: p };
  });
}
