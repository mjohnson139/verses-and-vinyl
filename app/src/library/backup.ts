/**
 * "Back up my songs": the whole library as one zip, with one JSON file per
 * song in the same format the store writes, so it can be brought back in
 * later. Pure: what goes in the zip, what everything is called, and what the
 * library says afterwards. The share sheet (or the web download) is the
 * `share` port; nothing here touches a file system or a host.
 */
import { displayTitle } from '@verses-and-vinyl/domain';
import { strToU8, zipSync } from 'fflate';
import type { Zippable } from 'fflate';
import type { ExportedAlbum, ExportedBand, ExportedSong } from '../store';

export interface BackupFile {
  /** Path inside the zip: `<folder>/<song>.json`. */
  path: string;
  text: string;
  /** ms since epoch: the song's last edit, shown as the file's date. */
  modifiedAt: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "My Songs 2026-12-02", in the device's local date. Names the zip and the folder inside it. */
export function backupName(at: Date): string {
  return `My Songs ${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

const MAX_NAME = 80;
// Names Windows will not open as a file, whatever the extension.
// Windows reads the part before the first dot, so "aux.final" is reserved too.
const RESERVED = /^(con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³])$/i;

/**
 * A file name for a song title that opens on macOS, Windows, Android, iOS
 * Files and Google Drive: no path separators or reserved characters, no
 * leading or trailing dots or spaces, at most 80 characters.
 */
export function songFileName(title: string): string {
  let name = displayTitle({ title })
    .replace(/[/\\:*?"<>|\u0000-\u001f\u007f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  name = Array.from(name).slice(0, MAX_NAME).join('').replace(/[\s.]+$/, '');
  if (!name) name = displayTitle({ title: '' });
  if (RESERVED.test(name.split('.')[0]!.trim())) name = `${name} (song)`;
  return name;
}

// macOS and Windows match names ignoring case, and macOS ignores how accents are encoded.
const nameKey = (name: string) => name.normalize('NFC').toLowerCase();

/** Files named by `title`, in `dir`; a second one with the same name (any case) gets " (2)", then " (3)". */
function namedFiles(items: { title: string; text: string; updatedAt: number }[], dir: string): BackupFile[] {
  const taken = new Set<string>();
  return items.map((item) => {
    const base = songFileName(item.title);
    let name = base;
    for (let n = 2; taken.has(nameKey(name)); n++) name = `${base} (${n})`;
    taken.add(nameKey(name));
    return { path: `${dir}/${name}.json`, text: item.text, modifiedAt: item.updatedAt };
  });
}

/** One file per song, named by title; a second song with the same name (any case) gets " (2)", then " (3)". */
export function backupFiles(songs: ExportedSong[], folder: string): BackupFile[] {
  return namedFiles(songs, folder);
}

/** One file per album in `<folder>/Albums/`, named by album name with the same " (2)" rule (names are kept apart from songs'). */
export function albumBackupFiles(albums: ExportedAlbum[], folder: string): BackupFile[] {
  return namedFiles(
    albums.map((a) => ({ title: a.name, text: a.text, updatedAt: a.updatedAt })),
    `${folder}/Albums`,
  );
}

/** One file per band in `<folder>/Bands/`, named as album files are. */
export function bandBackupFiles(bands: ExportedBand[], folder: string): BackupFile[] {
  return namedFiles(
    bands.map((b) => ({ title: b.name, text: b.text, updatedAt: b.updatedAt })),
    `${folder}/Bands`,
  );
}

// A zip can only date a file between 1980 and 2099.
const ZIP_MIN = Date.UTC(1980, 0, 2);
const ZIP_MAX = Date.UTC(2099, 11, 30);

/** The zip's bytes. Each file keeps its song's last-edit date, or `now` when that date will not fit in a zip. */
export function zipBackup(files: BackupFile[], now: number): Uint8Array {
  const entries: Zippable = {};
  for (const f of files) {
    const at = f.modifiedAt >= ZIP_MIN && f.modifiedAt <= ZIP_MAX ? f.modifiedAt : now;
    entries[f.path] = [strToU8(f.text), { mtime: new Date(at) }];
  }
  return zipSync(entries, { level: 6 });
}

export const BACKUP_MIME = 'application/zip';

export interface BackupDeps {
  /** Saves anything still pending; false if a change could not be saved, so the zip would miss it. */
  saveAll: () => Promise<boolean>;
  exportSongs: () => Promise<ExportedSong[]>;
  /** Every album as file text; when missing, no albums go in the zip. */
  exportAlbums?: () => Promise<ExportedAlbum[]>;
  /** Every band as file text; when missing, no bands go in the zip. */
  exportBands?: () => Promise<ExportedBand[]>;
  /** Hands the file to the share sheet (devices) or the browser's download (web). Resolves when the sheet closes. */
  share: (fileName: string, bytes: Uint8Array, mimeType: string) => Promise<void>;
  now: () => number;
}

/** What the library says under the button afterwards, or null to say nothing (the share sheet said it). */
export type BackupResult = string | null;

export const NOTHING_TO_BACK_UP = 'No songs to back up yet';
export const UNSAVED_CHANGES = "Some changes haven't saved yet. Try again in a moment";
export const BACKUP_FAILED = "Couldn't back up your songs. Try again";

/** Builds the zip of every song and hands it to the share sheet. Never throws: a failure is a line of copy. */
export async function backUpSongs(deps: BackupDeps): Promise<BackupResult> {
  try {
    if (!(await deps.saveAll())) return UNSAVED_CHANGES;
    const songs = await deps.exportSongs();
    if (!songs.length) return NOTHING_TO_BACK_UP;
    const now = deps.now();
    const name = backupName(new Date(now));
    const albums = deps.exportAlbums ? await deps.exportAlbums() : [];
    const bands = deps.exportBands ? await deps.exportBands() : [];
    const files = [...backupFiles(songs, name), ...albumBackupFiles(albums, name), ...bandBackupFiles(bands, name)];
    await deps.share(`${name}.zip`, zipBackup(files, now), BACKUP_MIME);
    return null;
  } catch {
    return BACKUP_FAILED;
  }
}
