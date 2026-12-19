/**
 * Version history: snapshots, not diffs, and the latest 60 per song.
 * Ported from prototype/index.html: `vbody`, `addVersion`, `lineSig`, `sig`
 * and `isCurrent`. Compare and partial restore come with the Phase 2 editor.
 */
import { newId } from './ids';
import { lineSig } from './lineDiff';
import type { IdFactory, Song, SongSnapshot, Version } from './types';

export const MAX_VERSIONS = 60;
export const MAX_VERSION_MSG = 200;

/** The song without its identity and clock: what a version keeps. */
export function snapshotOf(song: Song): SongSnapshot {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, updatedAt, ...snapshot } = song;
  // Songs are plain JSON, and Hermes doesn't promise structuredClone.
  return JSON.parse(JSON.stringify(snapshot)) as SongSnapshot;
}

/**
 * A string that is equal for two songs exactly when what the songwriter
 * wrote is equal: title, key, tempo, the sound fields, players and band, the play order,
 * section names and every line's words and chords. Ids of lines and chords,
 * `updatedAt` and `schemaVersion` don't count.
 */
export function contentSignature(song: SongSnapshot): string {
  return JSON.stringify([
    song.title,
    song.sound ?? '',
    song.key ?? '',
    song.bpm || '', // 0, null and missing all mean "not set", as in the prototype
    !!song.instrumental,
    song.arrangement.map((o) => o.sectionId),
    Object.keys(song.sections)
      .sort()
      .map((k) => {
        const s = song.sections[k];
        return [k, s?.name ?? '', (s?.lines ?? []).map(lineSig)];
      }),
    // Added at the end, and only when there are rows, so a song with no players keeps its old signature. A player
    // with only an instrument is its string, so a song moved from the old `instruments` list keeps its signature too.
    ...(song.players?.length ? [song.players.map((p) => (p.name || p.qualities ? [p.name ?? '', p.instrument, p.qualities ?? ''] : p.instrument))] : []),
    ...(song.bandId ? [{ bandId: song.bandId }] : []),
  ]);
}

export function sameContent(a: SongSnapshot, b: SongSnapshot): boolean {
  return contentSignature(a) === contentSignature(b);
}

export function makeVersion(song: Song, msg: string, by: Version['by'], at: number, makeId: IdFactory = newId): Version {
  return { id: makeId(), at, by, msg: (msg.trim() || 'Saved version').slice(0, MAX_VERSION_MSG), snapshot: snapshotOf(song) };
}

/**
 * Adds a version to the front of the list and keeps the latest 60 added. The
 * new version is always kept, even when its clock is older (a copy from
 * another device). Returns the versions that fell off, so the store can
 * delete their files.
 */
export function addVersion(versions: Version[], version: Version): { versions: Version[]; dropped: Version[] } {
  const all = [version, ...versions];
  return { versions: all.slice(0, MAX_VERSIONS), dropped: all.slice(MAX_VERSIONS) };
}

/**
 * Before a change that should be undoable from history (a restore, a copy
 * from another device), keep "Your edits" unless the newest version already
 * matches the song. Returns the version to add, or null.
 */
export function checkpoint(versions: Version[], song: Song, at: number, makeId: IdFactory = newId): Version | null {
  const top = versions[0];
  if (top && sameContent(top.snapshot, snapshotOf(song))) return null;
  return makeVersion(song, 'Your edits', 'you', at, makeId);
}
