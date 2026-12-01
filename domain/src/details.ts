/**
 * A song's key and tempo. Ported from prototype/index.html: NOTES and KEYS,
 * `cleanBpm`, `keyOpts`, `setSongField` and the key/tempo tag text.
 * Edits return a new song and never stamp updatedAt (the caller does).
 */
import type { Song } from './types';

export const NOTES: readonly string[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
/** The 24 keys: every major, then every minor. */
export const KEYS: readonly string[] = [...NOTES.map((n) => `${n} major`), ...NOTES.map((n) => `${n} minor`)];

export function isKey(v: unknown): v is string {
  return typeof v === 'string' && KEYS.includes(v);
}

/** 'G major' -> { tonic: 'G', mode: 'major' }; '' or an unknown key -> null. */
export function parseKey(key: string | undefined): { tonic: string; mode: 'major' | 'minor' } | null {
  if (!isKey(key)) return null;
  const [tonic, mode] = key.split(' ') as [string, 'major' | 'minor'];
  return { tonic, mode };
}

/**
 * A whole tempo from 30 to 300 bpm (rounded), else null. Takes a number or field text.
 * Like the prototype it uses `+v`, so '1e2' or '0x60' also parse; harmless, and kept for parity with stored files.
 */
export function cleanBpm(v: unknown): number | null {
  const n = Math.round(+(v as number));
  return Number.isFinite(n) && n >= 30 && n <= 300 ? n : null;
}

/** Anything that is not one of the 24 keys (including '') clears the key. */
export function setKey<S extends Pick<Song, 'key'>>(song: S, key: string): S {
  const next = isKey(key) ? key : '';
  return (song.key ?? '') === next ? song : { ...song, key: next };
}

/** Sets the tempo from field text or a number; an invalid one clears it. */
export function setBpm<S extends Pick<Song, 'bpm'>>(song: S, raw: unknown): S {
  const next = cleanBpm(raw);
  return (song.bpm ?? null) === next ? song : { ...song, bpm: next };
}

/**
 * The Tempo field, typed into. Unlike the prototype (whose Undo coalesced it), a
 * half-typed tempo ('12' on the way from 120 to 125) keeps the stored one; only an
 * empty field clears it. Same object when nothing changes.
 */
export function typeBpm<S extends Pick<Song, 'bpm'>>(song: S, text: string): S {
  if (!text.trim()) return setBpm(song, null);
  return cleanBpm(text) === null ? song : setBpm(song, text);
}

/** 'Key of G major', or '' when no key is set. */
export function keyTag(song: Pick<Song, 'key'>): string {
  return song.key ? `Key of ${song.key}` : '';
}

/** '96 bpm', or '' when no tempo is set. */
export function bpmTag(song: Pick<Song, 'bpm'>): string {
  return song.bpm ? `${song.bpm} bpm` : '';
}
