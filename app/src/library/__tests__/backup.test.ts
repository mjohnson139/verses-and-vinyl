import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { UNSAVED_CHANGES, BACKUP_FAILED, BACKUP_MIME, NOTHING_TO_BACK_UP, albumBackupFiles, backUpSongs, bandBackupFiles, backupFiles, backupName, songFileName, zipBackup } from '../backup';
import type { ExportedAlbum, ExportedSong } from '../../store';

const song = (id: string, title: string, updatedAt = Date.UTC(2026, 10, 1)): ExportedSong => ({
  id,
  title,
  updatedAt,
  text: JSON.stringify({ id, title, updatedAt }),
});

describe('backupName', () => {
  it('uses the local date', () => {
    expect(backupName(new Date(2026, 0, 5, 23, 59))).toBe('My Songs 2026-01-05');
    expect(backupName(new Date(2026, 11, 2, 0, 1))).toBe('My Songs 2026-12-02');
  });
});

describe('songFileName', () => {
  it('keeps an ordinary title, accents and emoji', () => {
    expect(songFileName('Morning Light')).toBe('Morning Light');
    expect(songFileName('Café Señora 🎸')).toBe('Café Señora 🎸');
  });
  it('names an untitled song', () => {
    expect(songFileName('')).toBe('Untitled song');
    expect(songFileName('   ')).toBe('Untitled song');
    expect(songFileName('...')).toBe('Untitled song');
  });
  it('replaces separators and reserved characters', () => {
    expect(songFileName('AC/DC: "Back\\in*black"?')).toBe('AC-DC- -Back-in-black--');
    expect(songFileName('a<b>c|d')).toBe('a-b-c-d');
    expect(songFileName('tab\there\nnew')).toBe('tab-here-new');
  });
  it('trims dots and spaces and collapses whitespace', () => {
    expect(songFileName('  .hidden.  ')).toBe('hidden');
    expect(songFileName('two   spaces')).toBe('two spaces');
  });
  it('caps the length without splitting an emoji', () => {
    const long = `${'a'.repeat(79)}🎸🎸`;
    expect(Array.from(songFileName(long))).toHaveLength(80);
    expect(songFileName(long).endsWith('🎸')).toBe(true);
  });
  it('steers clear of names Windows reserves', () => {
    expect(songFileName('CON')).toBe('CON (song)');
    expect(songFileName('lpt1')).toBe('lpt1 (song)');
    expect(songFileName('Console')).toBe('Console');
    expect(songFileName('aux.final')).toBe('aux.final (song)');
    expect(songFileName('COM¹')).toBe('COM¹ (song)');
  });
});

describe('backupFiles', () => {
  it('puts one file per song in the folder, keeping text and date', () => {
    const files = backupFiles([song('a', 'Morning Light', 1000), song('b', '', 2000)], 'My Songs 2026-12-02');
    expect(files).toEqual([
      { path: 'My Songs 2026-12-02/Morning Light.json', text: song('a', 'Morning Light', 1000).text, modifiedAt: 1000 },
      { path: 'My Songs 2026-12-02/Untitled song.json', text: song('b', '', 2000).text, modifiedAt: 2000 },
    ]);
  });
  it('numbers songs that would share a name, ignoring case', () => {
    const paths = backupFiles([song('a', 'Home'), song('b', 'home'), song('c', 'HOME'), song('d', 'Home (2)'), song('e', '')], 'f').map((f) => f.path);
    expect(paths).toEqual(['f/Home.json', 'f/home (2).json', 'f/HOME (3).json', 'f/Home (2) (2).json', 'f/Untitled song.json']);
  });

  it('numbers names that differ only in how an accent is encoded', () => {
    const paths = backupFiles([song('a', 'Caf\u00e9'), song('b', 'Cafe\u0301')], 'f').map((f) => f.path);
    expect(paths).toEqual(['f/Caf\u00e9.json', 'f/Cafe\u0301 (2).json']);
  });
  it('numbers titles that only collide after the length cap', () => {
    const paths = backupFiles([song('a', `${'x'.repeat(80)}one`), song('b', `${'x'.repeat(80)}two`)], 'f').map((f) => f.path);
    expect(paths).toEqual([`f/${'x'.repeat(80)}.json`, `f/${'x'.repeat(80)} (2).json`]);
  });
});

describe('zipBackup', () => {
  it('round-trips every file with its name and text', () => {
    const songs = [song('a', 'Morning Light'), song('b', 'Café 🎸'), song('c', 'Morning light')];
    const zip = zipBackup(backupFiles(songs, 'My Songs 2026-12-02'), Date.UTC(2026, 11, 2));
    const out = unzipSync(zip);
    expect(Object.keys(out).sort()).toEqual(
      ['My Songs 2026-12-02/Café 🎸.json', 'My Songs 2026-12-02/Morning Light.json', 'My Songs 2026-12-02/Morning light (2).json'].sort(),
    );
    expect(JSON.parse(strFromU8(out['My Songs 2026-12-02/Café 🎸.json']!))).toEqual({ id: 'b', title: 'Café 🎸', updatedAt: songs[1]!.updatedAt });
  });
  it('does not throw for a date a zip cannot hold', () => {
    const files = [{ path: 'f/a.json', text: '{}', modifiedAt: 0 }, { path: 'f/b.json', text: '{}', modifiedAt: 8e15 }];
    expect(Object.keys(unzipSync(zipBackup(files, Date.UTC(2026, 11, 2))))).toEqual(['f/a.json', 'f/b.json']);
  });
});

describe('backUpSongs', () => {
  const now = () => new Date(2026, 11, 2, 9).getTime();
  it('shares one zip named for the day', async () => {
    const shared: { name: string; bytes: Uint8Array; mime: string }[] = [];
    const said = await backUpSongs({
      saveAll: async () => true,
      exportSongs: async () => [song('a', 'Morning Light')],
      share: async (name, bytes, mime) => void shared.push({ name, bytes, mime }),
      now,
    });
    expect(said).toBeNull();
    expect(shared).toHaveLength(1);
    expect(shared[0]!.name).toBe('My Songs 2026-12-02.zip');
    expect(shared[0]!.mime).toBe(BACKUP_MIME);
    expect(Object.keys(unzipSync(shared[0]!.bytes))).toEqual(['My Songs 2026-12-02/Morning Light.json']);
  });
  it('says so when there is nothing to back up, and shares nothing', async () => {
    let calls = 0;
    const said = await backUpSongs({ saveAll: async () => true, exportSongs: async () => [], share: async () => void calls++, now });
    expect(said).toBe(NOTHING_TO_BACK_UP);
    expect(calls).toBe(0);
  });
  it('refuses to back up while a change is unsaved, so the zip never misses words', async () => {
    let exported = 0;
    const said = await backUpSongs({ saveAll: async () => false, exportSongs: async () => (exported++, [song('a', 'x')]), share: async () => {}, now });
    expect(said).toBe(UNSAVED_CHANGES);
    expect(exported).toBe(0);
  });
  it('turns a failure into a line of copy', async () => {
    expect(await backUpSongs({ saveAll: async () => true, exportSongs: async () => Promise.reject(new Error('disk')), share: async () => {}, now })).toBe(BACKUP_FAILED);
    expect(await backUpSongs({ saveAll: async () => true, exportSongs: async () => [song('a', 'x')], share: async () => Promise.reject(new Error('no sheet')), now })).toBe(BACKUP_FAILED);
  });
});

describe('albums in a backup', () => {
  const album = (id: string, name: string): ExportedAlbum => ({ id, name, updatedAt: Date.UTC(2026, 10, 1), text: JSON.stringify({ id, name, trackIds: [] }) });
  const now = () => new Date(2026, 11, 2, 9).getTime();

  it('names album files in an Albums folder, with " (2)" among albums only', () => {
    const files = albumBackupFiles([album('a', 'Road'), album('b', 'road'), album('c', '')], 'My Songs 2026-12-02');
    expect(files.map((f) => f.path)).toEqual([
      'My Songs 2026-12-02/Albums/Road.json',
      'My Songs 2026-12-02/Albums/road (2).json',
      'My Songs 2026-12-02/Albums/Untitled song.json',
    ]);
    expect(backupFiles([song('s', 'Road')], 'F')[0]!.path).toBe('F/Road.json');
  });

  it('puts albums in the zip next to the songs', async () => {
    let bytes: Uint8Array = new Uint8Array();
    await backUpSongs({
      saveAll: async () => true,
      exportSongs: async () => [song('a', 'Morning Light')],
      exportAlbums: async () => [album('x', 'Road')],
      share: async (_n, b) => void (bytes = b),
      now,
    });
    expect(Object.keys(unzipSync(bytes)).sort()).toEqual(['My Songs 2026-12-02/Albums/Road.json', 'My Songs 2026-12-02/Morning Light.json']);
  });

  it('still says there is nothing to back up when there are no songs, albums or not', async () => {
    const said = await backUpSongs({
      saveAll: async () => true,
      exportSongs: async () => [],
      exportAlbums: async () => [album('x', 'Road')],
      share: async () => {},
      now,
    });
    expect(said).toBe(NOTHING_TO_BACK_UP);
  });
});

describe('bands in a backup', () => {
  const band = (id: string, name: string) => ({ id, name, updatedAt: Date.UTC(2026, 10, 1), text: JSON.stringify({ id, name, players: [] }) });

  it('R4: names band files in a Bands folder', () => {
    expect(bandBackupFiles([band('a', 'Porch'), band('b', 'porch')], 'F').map((f) => f.path)).toEqual(['F/Bands/Porch.json', 'F/Bands/porch (2).json']);
  });

  it('R4: puts bands in the zip next to the songs', async () => {
    let bytes: Uint8Array = new Uint8Array();
    await backUpSongs({
      saveAll: async () => true,
      exportSongs: async () => [song('a', 'Morning Light')],
      exportBands: async () => [band('x', 'Porch')],
      share: async (_n, b) => void (bytes = b),
      now: () => new Date(2026, 11, 2, 9).getTime(),
    });
    expect(Object.keys(unzipSync(bytes)).sort()).toEqual(['My Songs 2026-12-02/Bands/Porch.json', 'My Songs 2026-12-02/Morning Light.json']);
  });
});
