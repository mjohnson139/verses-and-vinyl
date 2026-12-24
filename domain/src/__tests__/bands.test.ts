import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  BAND_NAME_MAX, PLAYERS_MAX, cleanPlayers, createBand, deleteBand, isBandFile, isNewerBand, makeBandTombstone, playerPrompt, readBand, renameBand, hasPlayerText,
  setBand, setBandPlayers, sortBands, songPlayers, songWithBand, songsUsingBand, type Band,
} from '../bands';
import { demoPrompt, flowMusicText, soundBrief, soundPrompt } from '../sound';
import { parseStoredSong } from '../stored';
import type { Player, Song } from '../types';
import { paperPlanets } from './fixtures';

let n = 0;
const ids = () => `id${++n}`;
const band = (players: Player[], id = 'b1'): Band => ({ ...createBand('The Porch', 1, { players, makeId: () => id })! });
const song = (id: string, extra: Partial<Song> = {}): Song => ({ ...paperPlanets(), id, key: 'G major', bpm: 96, ...extra });
/** Every text a music tool gets from a song. */
const prompts = (s: Song) => [soundPrompt(s), demoPrompt(s), flowMusicText(s), soundBrief(s)].join('\n');

describe('R1: one band, many songs', () => {
  it('two songs use one band, and one edit to the band changes the prompt of both', () => {
    const b = band([{ instrument: 'banjo', qualities: 'bright' }]);
    const songs = [setBand(song('s1'), b.id), setBand(song('s2', { sound: 'porch folk' }), b.id)];
    for (const s of songs) expect(soundPrompt(songWithBand(s, [b]))).toContain('banjo (bright)');
    const edited = setBandPlayers(b, [{ instrument: 'pedal steel', qualities: 'weeping' }]);
    for (const s of songs) {
      const p = soundPrompt(songWithBand(s, [edited]));
      expect(p).toContain('pedal steel (weeping)');
      expect(p).not.toContain('banjo');
    }
    expect(songsUsingBand(songs, b.id).map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it('the band takes the place of the song own players, and a missing band falls back to them', () => {
    const own = song('s1', { players: [{ instrument: 'kazoo' }] });
    const b = band([{ instrument: 'banjo' }]);
    const s = setBand(own, b.id);
    expect(songPlayers(s, [b])).toEqual([{ instrument: 'banjo' }]);
    expect(soundPrompt(songWithBand(s, [b]))).not.toContain('kazoo');
    expect(songPlayers(s, [])).toEqual([{ instrument: 'kazoo' }]);
    expect(songWithBand(s, [])).toBe(s);
    expect(songWithBand(own, [b])).toBe(own);
  });

  it('setBand: same object for no change, and null clears the field', () => {
    const s = song('s1');
    expect(setBand(s, null)).toBe(s);
    const b = setBand(s, 'b1');
    expect(setBand(b, 'b1')).toBe(b);
    expect(setBand(b, null)).not.toHaveProperty('bandId');
  });
});

describe('R2: an old song with instruments sounds the same', () => {
  // Made with the code on main before epic #211 (76804ad), from songs saved with `instruments`.
  const golden = JSON.parse(readFileSync(new URL('./instruments-golden.json', import.meta.url), 'utf8')) as {
    instruments: string[]; key: string; bpm: number; sound: string; soundPrompt: string; demoPrompt: string; flow: string; brief: string;
  }[];

  it.each(golden.map((g, i) => [i, g] as const))('fixture %i', (_i, g) => {
    const raw = { ...paperPlanets(), key: g.key, bpm: g.bpm, sound: g.sound, instruments: g.instruments };
    const s = (parseStoredSong(JSON.stringify(raw), raw.id) as { value: Song }).value;
    expect(soundPrompt(s)).toBe(g.soundPrompt);
    expect(demoPrompt(s)).toBe(g.demoPrompt);
    expect(flowMusicText(s)).toBe(g.flow);
    // The brief says "Band" now (R7); the rest of it is the same.
    expect(soundBrief(s)).toBe(g.brief.replace(/^Instruments: /m, 'Band: '));
  });
});

describe('R3: players in the prompt', () => {
  const name = fc.stringMatching(/^Zq[A-Za-z]{3,10}$/);
  const word = fc.stringMatching(/^[a-z]{1,12}( [a-z]{1,12}){0,3}$/);
  const player = fc.record({ name, instrument: word, qualities: fc.option(word, { nil: undefined }) });

  it('keeps the order and the qualities, and never holds a player name', () => {
    fc.assert(
      fc.property(fc.array(player, { maxLength: PLAYERS_MAX }), fc.boolean(), (players, typed) => {
        const b = band(players);
        const s = songWithBand(setBand(song('s1', typed ? { sound: 'warm folk' } : {}), b.id), [b]);
        const text = prompts(s);
        for (const p of players) expect(text).not.toContain(p.name);
        const parts = players.map(playerPrompt);
        let at = -1;
        for (const part of parts) {
          const i = soundPrompt(s).indexOf(part, at + 1);
          expect(i).toBeGreaterThan(at);
          at = i;
        }
        if (players.length) expect(demoPrompt(s)).toContain(`Instruments: ${parts.join('; ')}.`);
      }),
    );
  });

  it('playerPrompt gives the instrument, then the qualities in brackets', () => {
    expect(playerPrompt({ instrument: ' nylon   guitar ', qualities: '' })).toBe('nylon guitar');
    expect(playerPrompt({ instrument: 'nylon guitar', qualities: 'warm, behind the beat' })).toBe('nylon guitar (warm, behind the beat)');
    expect(playerPrompt({ instrument: '', qualities: 'warm' })).toBe('');
  });
});

describe('R5: deleting a band keeps the sound', () => {
  it('each song that used the band gets its players, with the same prompt', () => {
    const b = band([{ instrument: 'banjo', qualities: 'bright', name: 'Nava' }, { instrument: 'upright bass' }]);
    const other = band([{ instrument: 'tuba' }], 'b2');
    const songs = [setBand(song('s1'), b.id), setBand(song('s2', { players: [{ instrument: 'kazoo' }] }), b.id), setBand(song('s3'), other.id), song('s4')];
    const before = songs.map((s) => prompts(songWithBand(s, [b, other])));
    const out = deleteBand(songs, [b, other], b.id);
    expect(out.changedSongIds).toEqual(['s1', 's2']);
    expect(out.bands.map((x) => x.id)).toEqual(['b2']);
    expect(out.songs.map((s) => prompts(songWithBand(s, out.bands)))).toEqual(before);
    expect(out.songs[0]).not.toHaveProperty('bandId');
    expect(out.songs[1]!.players).toEqual(b.players);
    expect(out.songs[2]).toBe(songs[2]);
    expect(out.songs[3]).toBe(songs[3]);
  });

  it('a band that is not in the list changes nothing', () => {
    const songs = [setBand(song('s1'), 'gone')];
    const out = deleteBand(songs, [], 'gone');
    expect(out.changedSongIds).toEqual([]);
    expect(out.songs[0]).toBe(songs[0]);
  });
});

describe('R8: damaged band files', () => {
  it('heals bad fields and keeps the band', () => {
    const b = readBand({ id: 'b1', name: 42, players: [{ instrument: 'banjo', name: 9 }, 'kazoo', null, { qualities: 'warm' }], updatedAt: 'x', schemaVersion: 1 });
    expect(b).toEqual({ id: 'b1', name: 'Untitled band', players: [{ instrument: 'banjo' }, { instrument: 'kazoo' }, { instrument: '', qualities: 'warm' }], createdAt: 0, updatedAt: 0, schemaVersion: 1 });
    expect(readBand({ id: 'b1', name: 'X', players: 'no' })!.players).toEqual([]);
  });

  it('returns null for no safe id, a tombstone, a newer file or a value that is not an object', () => {
    for (const raw of [null, 7, [], { id: '../x', name: 'X' }, { name: 'X' }, makeBandTombstone('b1', 5), { id: 'b1', name: 'X', schemaVersion: 99 }]) {
      expect(readBand(raw)).toBeNull();
    }
    expect(isNewerBand({ id: 'b1', schemaVersion: 2 })).toBe(true);
  });

  it('cuts the list and the names to the limits', () => {
    expect(cleanPlayers(Array.from({ length: 12 }, () => ({ instrument: 'x' })))).toHaveLength(PLAYERS_MAX);
    expect(cleanPlayers([{ instrument: 'x', name: 'n'.repeat(99), qualities: 'q'.repeat(99) }])[0]).toEqual({ instrument: 'x', name: 'n'.repeat(40), qualities: 'q'.repeat(80) });
    expect(readBand({ id: 'b1', name: ' a   b '.repeat(20) })!.name.length).toBeLessThanOrEqual(BAND_NAME_MAX);
  });
});

describe('band edits', () => {
  it('createBand needs a name; rename and setBandPlayers keep the band when nothing changes', () => {
    expect(createBand('   ', 1, { makeId: ids })).toBeNull();
    const b = createBand(' The   Porch ', 7, { makeId: ids, players: [{ instrument: 'banjo' }] })!;
    expect(b).toMatchObject({ name: 'The Porch', createdAt: 7, updatedAt: 7, players: [{ instrument: 'banjo' }] });
    expect(renameBand(b, 'The Porch')).toBe(b);
    expect(renameBand(b, '  ')).toBe(b);
    expect(renameBand(b, 'Night Bus').name).toBe('Night Bus');
    expect(setBandPlayers(b, [{ instrument: 'banjo' }])).toBe(b);
    expect(setBandPlayers(b, []).players).toEqual([]);
  });
});

describe('band files and order', () => {
  it('isBandFile takes a players list with no sections and no trackIds', () => {
    expect(isBandFile({ id: 'a', players: [] })).toBe(true);
    for (const raw of [null, [], {}, { players: 'x' }, { players: [], sections: {} }, { players: [], trackIds: [] }]) expect(isBandFile(raw)).toBe(false);
  });

  it('sortBands orders by name ignoring case, then id', () => {
    const list = [{ id: '2', name: 'bravo' }, { id: '3', name: 'Alpha' }, { id: '1', name: 'Bravo' }];
    expect(sortBands(list).map((b) => b.id)).toEqual(['3', '1', '2']);
  });
});

describe('hasPlayerText', () => {
  it('is false only when instrument, qualities and name are all blank', () => {
    expect(hasPlayerText({ instrument: '  ', qualities: ' ', name: '' })).toBe(false);
    expect(hasPlayerText({ instrument: '' })).toBe(false);
    for (const p of [{ instrument: 'cello' }, { instrument: '', qualities: 'warm' }, { instrument: '', name: 'Sam' }]) expect(hasPlayerText(p)).toBe(true);
  });
});
