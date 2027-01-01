import type { Album } from '../../albums';
import { counter, paperPlanets } from '../../__tests__/fixtures';
import { songWithBand } from '../../bands';
import { soundPrompt } from '../../sound';
import type { Song } from '../../types';
import { runCatalogAction, type AppState } from '..';

const NOW = 5000;
const album = (id: string, trackIds: string[]): Album => ({ id, name: id, color: 'pink', trackIds, updatedAt: 1, schemaVersion: 1 });
const other = (): Song => ({ ...paperPlanets(), id: 's2', title: 'Other' });
const demo = (): AppState => ({ songs: [{ ...paperPlanets(), id: 's1' }, other()], albums: [album('a1', ['s1', 's2']), album('a2', ['s2'])] });
const ctx = () => ({ now: NOW, makeId: counter('n') });

function run(state: AppState, name: string, raw: unknown): AppState {
  const r = runCatalogAction(state, name, raw, ctx());
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}
function reject(state: AppState, name: string, raw: unknown): string {
  const r = runCatalogAction(state, name, raw, ctx());
  if (r.ok) throw new Error('expected a reject');
  return r.reason;
}
const song = (st: AppState, id = 's1') => st.songs.find((s) => s.id === id)!;
const L = { songId: 's1', sectionId: 'v1', lineId: 'v1a' };

describe('runCatalogAction', () => {
  it('rejects an unknown action', () => {
    expect(reject(demo(), 'nope', {})).toMatch(/no action called "nope"/i);
    expect(reject(demo(), '__proto__', {})).toMatch(/no action/i);
  });
});

describe('song actions', () => {
  it('newSong appends a song with the options', () => {
    const st = run(demo(), 'newSong', { title: '  Hi ', key: 'E minor', bpm: 100, sound: 'warm' });
    const s = st.songs[2]!;
    expect(s).toMatchObject({ id: 'n3', title: 'Hi', key: 'E minor', bpm: 100, sound: 'warm', updatedAt: NOW });
    expect(st.songs.slice(0, 2)).toEqual(demo().songs);
    expect(reject(demo(), 'newSong', { bpm: 10 })).toMatch(/bpm: must be at least 30/);
  });

  describe('newSong with sections', () => {
    const lineTexts = (st: AppState, i = 2) => Object.values(st.songs[i]!.sections).map((s) => s.lines.map((l) => [l.text, l.chords.map((c) => `${c.symbol}@${c.offset}`)]));
    const names = (st: AppState) => st.songs[2]!.arrangement.map((o) => st.songs[2]!.sections[o.sectionId]!.name);

    it('builds the song from the sections in order, with no spare empty verse', () => {
      const st = run(demo(), 'newSong', {
        title: 'Road dust', key: 'D major', bpm: 76, sound: 'folk, slow',
        sections: [
          { kind: 'verse', lines: ['G', 'C', 'Em', 'D'].map((symbol) => ({ chords: [{ symbol }] })) },
          { kind: 'chorus', name: 'Chorus' },
          { kind: 'chorus', name: 'Chorus' },
        ],
      });
      expect(st.songs[2]).toMatchObject({ title: 'Road dust', key: 'D major', bpm: 76, sound: 'folk, slow' });
      expect(names(st)).toEqual(['Verse 1', 'Chorus', 'Chorus']);
      expect(lineTexts(st)[0]).toEqual([['', ['G@0']], ['', ['C@0']], ['', ['Em@0']], ['', ['D@0']]]);
      expect(lineTexts(st)[1]).toEqual([['', []]]);
    });

    it('puts several chords of an empty line on lines of their own, in order', () => {
      const st = run(demo(), 'newSong', { sections: [{ kind: 'verse', lines: [{ chords: [{ symbol: 'G' }, { symbol: 'C' }, { symbol: 'D' }] }] }] });
      expect(lineTexts(st)[0]).toEqual([['', ['G@0']], ['', ['C@0']], ['', ['D@0']]]);
    });

    it('puts a chord at "at", and spreads the others over free letters', () => {
      const st = run(demo(), 'newSong', {
        sections: [{ kind: 'verse', lines: [{ text: 'abcd', chords: [{ symbol: 'G', at: 2 }] }, { text: 'abcd', chords: [{ symbol: 'G' }, { symbol: 'C' }] }, { text: '🎵x', chords: [{ symbol: 'Em', at: 2 }] }] }] },
      );
      expect(lineTexts(st)[0]).toEqual([['abcd', ['G@2']], ['abcd', ['G@0', 'C@2']], ['🎵x', ['Em@2']]]);
    });

    it('rejects a chord that is not on a tap stop, two on one letter, too many for the line and a line break', () => {
      const bad = (lines: unknown[]) => reject(demo(), 'newSong', { sections: [{ kind: 'verse', lines }] });
      expect(bad([{ text: '🎵x', chords: [{ symbol: 'G', at: 1 }] }])).toMatch(/start of a letter/);
      expect(bad([{ text: 'abc', chords: [{ symbol: 'G', at: 9 }] }])).toMatch(/start of a letter/);
      expect(bad([{ text: 'abc', chords: [{ symbol: 'G', at: 1 }, { symbol: 'C', at: 1 }] }])).toMatch(/two chords/);
      expect(bad([{ text: 'a', chords: [{ symbol: 'G' }, { symbol: 'C' }, { symbol: 'D' }] }])).toMatch(/more chords than places/);
      expect(bad([{ chords: [{ symbol: 'G', at: 0 }, { symbol: 'C' }] }])).toMatch(/more chords than places/);
      expect(bad([{ text: 'a\nb' }])).toMatch(/one line/);
      expect(bad([{ chords: [{ symbol: '[G]x'.repeat(5) }] }])).toMatch(/symbol/);
    });

    it('keeps the limits: 20 sections, 16 lines, 12 chords', () => {
      const sec = { kind: 'verse' };
      expect(run(demo(), 'newSong', { sections: Array.from({ length: 20 }, () => sec) }).songs[2]!.arrangement).toHaveLength(20);
      expect(reject(demo(), 'newSong', { sections: Array.from({ length: 21 }, () => sec) })).toMatch(/at most 20/);
      expect(reject(demo(), 'newSong', { sections: [{ kind: 'verse', lines: Array.from({ length: 17 }, () => ({})) }] })).toMatch(/at most 16/);
      expect(reject(demo(), 'newSong', { sections: [{ kind: 'verse', lines: [{ chords: Array.from({ length: 13 }, () => ({ symbol: 'G' })) }] }] })).toMatch(/at most 12/);
      expect(reject(demo(), 'newSong', { sections: [{ kind: 'riff' }] })).toMatch(/kind/);
    });

    it('leaves the input as it was and the default song when sections is empty', () => {
      const raw = { sections: [{ kind: 'verse', lines: [{ chords: [{ symbol: ' G ' }] }] }] };
      const copy = structuredClone(raw);
      run(demo(), 'newSong', raw);
      expect(raw).toEqual(copy);
      expect(names(run(demo(), 'newSong', { sections: [] }))).toEqual(['Verse 1']);
    });
  });

  it('renameSong changes the title and stamps the song only', () => {
    const before = demo();
    const st = run(before, 'renameSong', { songId: 's1', title: ' New ' });
    expect(song(st).title).toBe('New');
    expect(song(st).updatedAt).toBe(NOW);
    expect(st.songs[1]).toBe(before.songs[1]);
    expect(st.albums).toBe(before.albums);
    expect(reject(before, 'renameSong', { songId: 'x', title: 'a' })).toBe('No song with id "x".');
  });

  it('keeps the state when nothing changes', () => {
    const before = demo();
    expect(run(before, 'renameSong', { songId: 's1', title: 'Paper Planets' })).toBe(before);
  });

  it('deleteSong removes the song and takes it off every album', () => {
    const before = demo();
    const st = run(before, 'deleteSong', { songId: 's2' });
    expect(st.songs.map((s) => s.id)).toEqual(['s1']);
    expect(st.albums.map((a) => a.trackIds)).toEqual([['s1'], []]);
    expect(st.albums.every((a) => a.updatedAt === NOW)).toBe(true);
    const st2 = run(before, 'deleteSong', { songId: 's1' });
    expect(st2.albums[1]).toBe(before.albums[1]);
    expect(reject(before, 'deleteSong', { songId: 'x' })).toMatch(/No song/);
  });

  it('setKey, setTempo, setSound and setInstrumental', () => {
    let st = run(demo(), 'setKey', { songId: 's1', key: 'C major' });
    st = run(st, 'setTempo', { songId: 's1', bpm: null });
    st = run(st, 'setSound', { songId: 's1', sound: 'dreamy' });
    st = run(st, 'setInstrumental', { songId: 's1', on: true });
    expect(song(st)).toMatchObject({ key: 'C major', bpm: null, sound: 'dreamy', instrumental: true, updatedAt: NOW });
    st = run(st, 'setPlayers', { songId: 's1', players: [{ instrument: 'nylon guitar', qualities: 'warm' }, { instrument: '' }] });
    expect(song(st).players).toEqual([{ instrument: 'nylon guitar', qualities: 'warm' }, { instrument: '' }]);
    expect(song(run(st, 'setPlayers', { songId: 's1', players: [] }))).not.toHaveProperty('players');
    expect(reject(demo(), 'setPlayers', { songId: 's1', players: Array.from({ length: 9 }, () => ({ instrument: 'x' })) })).toMatch(/at most 8/);
    expect(reject(demo(), 'setPlayers', { songId: 's1', players: [{ qualities: 'warm' }] })).toMatch(/instrument/);
    expect(reject(demo(), 'setBand', { songId: 's1', bandId: 'nope' })).toMatch(/no band/);
    const withBand = { ...demo(), bands: [{ id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 }] };
    const banded = run(withBand, 'setBand', { songId: 's1', bandId: 'b1' });
    expect(song(banded).bandId).toBe('b1');
    expect(song(run(banded, 'setBand', { songId: 's1', bandId: null }))).not.toHaveProperty('bandId');
    expect(run(banded, 'deleteSong', { songId: 's1' }).bands).toBe(banded.bands);
    expect(reject(withBand, 'setBand', { songId: 's1', bandId: '' })).toMatch(/at least 1/);
    expect(reject(demo(), 'setKey', { songId: 's1', key: 'H major' })).toMatch(/key: must be one of/);
    expect(reject(demo(), 'setTempo', { songId: 's1', bpm: 301 })).toMatch(/at most 300/);
  });

  it('addSection and repeatChorus add to the play order', () => {
    let st = run(demo(), 'addSection', { songId: 's1', kind: 'bridge', name: ' Mid ' });
    expect(song(st).arrangement).toHaveLength(5);
    const sec = Object.values(song(st).sections).find((s) => s.kind === 'bridge')!;
    expect(sec.name).toBe('Mid');
    st = run(st, 'repeatChorus', { songId: 's1' });
    expect(song(st).arrangement.at(-1)!.sectionId).toBe('ch');
    expect(reject(demo(), 'addSection', { songId: 's1', kind: 'solo' })).toMatch(/kind: must be one of/);
  });

  it('moveSection moves one place and rejects at the ends', () => {
    const st = run(demo(), 'moveSection', { songId: 's1', occurrenceId: 'o2', delta: -1 });
    expect(song(st).arrangement.map((o) => o.id)).toEqual(['o2', 'o1', 'o3', 'o4']);
    expect(song(st).updatedAt).toBe(NOW);
    expect(reject(demo(), 'moveSection', { songId: 's1', occurrenceId: 'o1', delta: -1 })).toMatch(/already first/);
    expect(reject(demo(), 'moveSection', { songId: 's1', occurrenceId: 'o4', delta: 1 })).toMatch(/already last/);
  });

  it('removeSection takes one place out of the play order', () => {
    const st = run(demo(), 'removeSection', { songId: 's1', occurrenceId: 'o4' });
    expect(song(st).arrangement.map((o) => o.id)).toEqual(['o1', 'o2', 'o3']);
    expect(reject(demo(), 'removeSection', { songId: 's1', occurrenceId: 'zz' })).toMatch(/No section in the play order/);
  });

  it('unlinkSection gives a repeated section its own copy', () => {
    const st = run(demo(), 'unlinkSection', { songId: 's1', occurrenceId: 'o4' });
    expect(song(st).arrangement[3]!.sectionId).not.toBe('ch');
    expect(reject(demo(), 'unlinkSection', { songId: 's1', occurrenceId: 'o1' })).toMatch(/plays only once/);
  });

  it('renameSection trims and rejects an empty name', () => {
    const st = run(demo(), 'renameSection', { songId: 's1', sectionId: 'v2', name: ' Verse Two ' });
    expect(song(st).sections.v2!.name).toBe('Verse Two');
    expect(reject(demo(), 'renameSection', { songId: 's1', sectionId: 'v2', name: '  ' })).toMatch(/empty/);
    expect(reject(demo(), 'renameSection', { songId: 's1', sectionId: 'constructor', name: 'a' })).toMatch(/No section/);
  });

  it('setLineText keeps chords on their letters and a newline makes more lines', () => {
    const st = run(demo(), 'setLineText', { ...L, text: 'Streetlights hum\nlike a radio song' });
    expect(song(st).sections.v1!.lines.map((l) => l.text)).toEqual(['Streetlights hum', 'like a radio song', "I've been humming it all night long"]);
    expect(reject(demo(), 'setLineText', { ...L, lineId: 'zz', text: 'a' })).toMatch(/No line/);
  });

  it('addLine adds after a line or at the end', () => {
    let st = run(demo(), 'addLine', { songId: 's1', sectionId: 'v1', afterLineId: 'v1a', text: 'mid' });
    expect(song(st).sections.v1!.lines.map((l) => l.text)[1]).toBe('mid');
    st = run(st, 'addLine', { songId: 's1', sectionId: 'v1' });
    expect(song(st).sections.v1!.lines).toHaveLength(4);
    expect(reject(demo(), 'addLine', { songId: 's1', sectionId: 'v1', afterLineId: 'zz' })).toMatch(/No line/);
  });

  it('splitLine and joinLine', () => {
    let st = run(demo(), 'splitLine', { ...L, at: 10 });
    expect(song(st).sections.v1!.lines.map((l) => l.text).slice(0, 2)).toEqual(['Streetligh', 'ts hum like a radio song']);
    st = run(st, 'joinLine', { songId: 's1', sectionId: 'v1', lineId: song(st).sections.v1!.lines[1]!.id });
    expect(song(st).sections.v1!.lines[0]!.text).toBe('Streetlights hum like a radio song');
    expect(reject(demo(), 'splitLine', { ...L, at: 999 })).toMatch(/at: must be the start of a letter/);
    expect(reject(demo(), 'joinLine', L)).toMatch(/first line/);
  });

  it('placeChord, changeChord, nudgeChord and removeChord', () => {
    let st = run(demo(), 'placeChord', { ...L, offset: 3, symbol: ' F#m ' });
    const chords = () => song(st).sections.v1!.lines[0]!.chords;
    expect(chords().find((c) => c.offset === 3)!.symbol).toBe('F#m');
    const id = chords().find((c) => c.offset === 3)!.id;
    st = run(st, 'changeChord', { ...L, chordId: id, symbol: 'A' });
    expect(chords().find((c) => c.id === id)!.symbol).toBe('A');
    st = run(st, 'nudgeChord', { ...L, chordId: id, dir: 1 });
    expect(chords().find((c) => c.id === id)!.offset).toBe(4);
    st = run(st, 'removeChord', { ...L, chordId: id });
    expect(chords().some((c) => c.id === id)).toBe(false);
    expect(song(st).updatedAt).toBe(NOW);
    expect(reject(demo(), 'placeChord', { ...L, offset: 3, symbol: '[]' })).toMatch(/symbol/);
    expect(reject(demo(), 'placeChord', { ...L, offset: 999, symbol: 'G' })).toMatch(/offset/);
    expect(reject(demo(), 'changeChord', { ...L, chordId: 'zz', symbol: 'G' })).toMatch(/No chord/);
  });

  it('nudgeChord says why it cannot move', () => {
    expect(reject(demo(), 'nudgeChord', { ...L, chordId: 'v1ac1', dir: -1 })).toMatch(/end of the line/);
  });
});

describe('no change keeps ===', () => {
  const same = (name: string, raw: unknown, before = demo()) => expect(run(before, name, raw)).toBe(before);

  it('song actions', () => {
    same('renameSong', { songId: 's1', title: 'Paper Planets' });
    same('setKey', { songId: 's1', key: song(demo()).key ?? '' });
    same('setTempo', { songId: 's1', bpm: song(demo()).bpm ?? null });
    same('setSound', { songId: 's1', sound: song(demo()).sound ?? '' });
    same('setInstrumental', { songId: 's1', on: !!song(demo()).instrumental });
    same('setPlayers', { songId: 's1', players: song(demo()).players ?? [] });
    same('setBand', { songId: 's1', bandId: null });
    same('renameSection', { songId: 's1', sectionId: 'v2', name: song(demo()).sections.v2!.name });
    same('setLineText', { ...L, text: song(demo()).sections.v1!.lines[0]!.text });
    const first = song(demo()).sections.v1!.lines[0]!.chords[0]!;
    same('placeChord', { ...L, offset: first.offset, symbol: first.symbol });
    same('changeChord', { ...L, chordId: first.id, symbol: first.symbol });
  });

  it('album actions', () => {
    same('renameAlbum', { albumId: 'a1', name: 'a1' });
    same('setAlbumColor', { albumId: 'a1', color: 'pink' });
    same('addToAlbum', { albumId: 'a1', songIds: ['s1', 's2'] });
    same('moveTrack', { albumId: 'a1', songId: 's1', to: 0 });
  });

  it('actions that always change something never come back as ===', () => {
    const before = demo();
    expect(run(before, 'newSong', {})).not.toBe(before);
    expect(run(before, 'repeatChorus', { songId: 's1' })).not.toBe(before);
    expect(run(before, 'addLine', { songId: 's1', sectionId: 'v1' })).not.toBe(before);
    expect(run(before, 'removeChord', { ...L, chordId: 'v1ac1' })).not.toBe(before);
  });
});

describe('chord and split places', () => {
  const emoji = (): AppState => {
    const st = demo();
    const s = song(st);
    s.sections.v1!.lines[0] = { id: 'v1a', text: 'a❤️e\u0301 👩‍🎤!', chords: [] };
    return st;
  };
  it('refuses a place inside a letter, as a tap cannot reach it', () => {
    for (const offset of [2, 4, 8]) expect(reject(emoji(), 'placeChord', { ...L, offset, symbol: 'G' })).toMatch(/start of a letter/);
    for (const at of [2, 4, 8]) expect(reject(emoji(), 'splitLine', { ...L, at })).toMatch(/start of a letter/);
    expect(song(run(emoji(), 'placeChord', { ...L, offset: 1, symbol: 'G' })).sections.v1!.lines[0]!.chords[0]!.offset).toBe(1);
  });
  it('nudges over the parts of a letter', () => {
    let st = run(emoji(), 'placeChord', { ...L, offset: 1, symbol: 'G' });
    const id = song(st).sections.v1!.lines[0]!.chords[0]!.id;
    st = run(st, 'nudgeChord', { ...L, chordId: id, dir: 1 });
    expect(song(st).sections.v1!.lines[0]!.chords[0]!.offset).toBe(3);
  });
  it('refuses a symbol that cleaning would shorten', () => {
    expect(reject(demo(), 'placeChord', { ...L, offset: 3, symbol: 'G[m]' })).toMatch(/symbol/);
    expect(reject(demo(), 'changeChord', { ...L, chordId: 'v1ac1', symbol: 'G[m]' })).toMatch(/symbol/);
    expect(reject(demo(), 'placeChord', { ...L, offset: 3, symbol: 'Gmaj7add9sus4b5' })).toMatch(/symbol/);
    expect(reject(demo(), 'placeChord', { ...L, offset: 3, symbol: '   ' })).toMatch(/symbol/);
  });
});

describe('album actions', () => {
  it('createAlbum appends an album with the next colour', () => {
    const st = run(demo(), 'createAlbum', { name: '  Road  songs ', songIds: ['s2', 's1'] });
    expect(st.albums[2]).toMatchObject({ id: 'n1', name: 'Road songs', color: 'violet', trackIds: ['s2', 's1'], updatedAt: NOW });
    expect(reject(demo(), 'createAlbum', { name: ' ' })).toMatch(/empty/);
    expect(reject(demo(), 'createAlbum', { name: 'x', songIds: ['zz'] })).toMatch(/No song/);
  });

  it('renameAlbum and setAlbumColor stamp only that album', () => {
    const before = demo();
    let st = run(before, 'renameAlbum', { albumId: 'a1', name: 'Best' });
    st = run(st, 'setAlbumColor', { albumId: 'a1', color: 'gold' });
    expect(st.albums[0]).toMatchObject({ name: 'Best', color: 'gold', updatedAt: NOW });
    expect(st.albums[1]).toBe(before.albums[1]);
    expect(st.songs).toBe(before.songs);
    expect(reject(before, 'renameAlbum', { albumId: 'zz', name: 'a' })).toMatch(/No album/);
    expect(reject(before, 'setAlbumColor', { albumId: 'a1', color: 'red' })).toMatch(/color: must be one of/);
  });

  it('addToAlbum adds at the end or at a position, skipping songs already there', () => {
    const base: AppState = { ...demo(), albums: [album('a1', ['s2'])] };
    expect(run(base, 'addToAlbum', { albumId: 'a1', songIds: ['s1', 's2'] }).albums[0]!.trackIds).toEqual(['s2', 's1']);
    expect(run(base, 'addToAlbum', { albumId: 'a1', songIds: ['s1'], at: 0 }).albums[0]!.trackIds).toEqual(['s1', 's2']);
    const three: AppState = { songs: [...demo().songs, { ...other(), id: 's3' }], albums: [album('a1', ['s2'])] };
    expect(run(three, 'addToAlbum', { albumId: 'a1', songIds: ['s1', 's3'], at: 0 }).albums[0]!.trackIds).toEqual(['s1', 's3', 's2']);
    expect(run(base, 'addToAlbum', { albumId: 'a1', songIds: ['s2'] })).toBe(base);
    expect(reject(base, 'addToAlbum', { albumId: 'a1', songIds: [] })).toMatch(/at least 1/);
    expect(reject(base, 'addToAlbum', { albumId: 'a1', songIds: ['zz'] })).toMatch(/No song/);
  });

  it('removeFromAlbum keeps the song', () => {
    const st = run(demo(), 'removeFromAlbum', { albumId: 'a1', songId: 's1' });
    expect(st.albums[0]).toMatchObject({ trackIds: ['s2'], updatedAt: NOW });
    expect(st.songs).toHaveLength(2);
    expect(reject(demo(), 'removeFromAlbum', { albumId: 'a2', songId: 's1' })).toMatch(/not on that album/);
  });

  it('moveTrack moves a song to a track position', () => {
    const st = run(demo(), 'moveTrack', { albumId: 'a1', songId: 's2', to: 0 });
    expect(st.albums[0]).toMatchObject({ trackIds: ['s2', 's1'], updatedAt: NOW });
    expect(reject(demo(), 'moveTrack', { albumId: 'a1', songId: 's2', to: -1 })).toMatch(/at least 0/);
  });

  it('deleteAlbum removes the album and keeps the songs', () => {
    const before = demo();
    const st = run(before, 'deleteAlbum', { albumId: 'a1' });
    expect(st.albums.map((a) => a.id)).toEqual(['a2']);
    expect(st.songs).toBe(before.songs);
  });
});

describe('band actions (#214)', () => {
  const players = [{ instrument: 'banjo', qualities: 'bright' }];
  const porch = () => run(demo(), 'createBand', { name: '  The   Porch ', players, songId: 's1' });

  it('createBand saves the band, and links the song in the same action', () => {
    const st = porch();
    const band = st.bands![0]!;
    expect(band).toMatchObject({ name: 'The Porch', players });
    expect(song(st).bandId).toBe(band.id);
    const unlinked = run(demo(), 'createBand', { name: 'Attic' });
    expect(unlinked.bands![0]!.players).toEqual([]);
    expect(unlinked.songs.map((s) => s.bandId)).toEqual(demo().songs.map(() => undefined));
    expect(reject(demo(), 'createBand', { name: '  ' })).toMatch(/must not be empty/);
    expect(reject(demo(), 'createBand', { name: 'x', songId: 'nope' })).toMatch(/No song/);
  });

  it('R1: one edit to a band shows in the prompt of both songs that use it', () => {
    let st = porch();
    const bandId = st.bands![0]!.id;
    st = run(st, 'setBand', { songId: 's2', bandId });
    st = run(st, 'setBandPlayers', { bandId, players: [{ instrument: 'banjo', qualities: 'slow and dry' }] });
    for (const id of ['s1', 's2']) {
      const prompt = soundPrompt(songWithBand(st.songs.find((s) => s.id === id)!, st.bands!));
      expect(prompt).toContain('banjo (slow and dry)');
      expect(prompt).not.toContain('bright');
    }
  });

  it('renameBand and setBandPlayers stamp a changed band, and leave an unchanged one', () => {
    const st = porch();
    const bandId = st.bands![0]!.id;
    expect(run(st, 'renameBand', { bandId, name: 'The Porch' })).toBe(st);
    expect(run(st, 'setBandPlayers', { bandId, players })).toBe(st);
    const later = runCatalogAction(st, 'renameBand', { bandId, name: 'Loft' }, { now: 999_999, makeId: () => 'x' });
    expect(later.ok && later.state.bands![0]).toMatchObject({ name: 'Loft', updatedAt: 999_999 });
    expect(reject(st, 'renameBand', { bandId: 'nope', name: 'x' })).toMatch(/no band/);
    expect(reject(st, 'setBandPlayers', { bandId: 'nope', players: [] })).toMatch(/no band/);
  });
});

describe('deleteBand (#215)', () => {
  const players = [{ instrument: 'banjo', qualities: 'bright' }];
  const setup = () => {
    let st = run(demo(), 'createBand', { name: 'The Porch', players, songId: 's1' });
    const bandId = st.bands![0]!.id;
    st = run(st, 'setBand', { songId: 's2', bandId });
    return { st, bandId };
  };
  const prompts = (st: AppState) => st.songs.map((s) => soundPrompt(songWithBand(s, st.bands ?? [])));

  it('R5: both songs that used the band keep the same players and the same prompt', () => {
    const { st, bandId } = setup();
    const before = prompts(st);
    const later = runCatalogAction(st, 'deleteBand', { bandId }, { now: 999_999, makeId: () => 'x' });
    if (!later.ok) throw new Error(later.reason);
    expect(later.state.bands).toEqual([]);
    expect(prompts(later.state)).toEqual(before);
    for (const s of later.state.songs) {
      expect(s.players).toEqual(players);
      expect(s).not.toHaveProperty('bandId');
      expect(s.updatedAt).toBe(999_999);
    }
  });

  it('leaves a song without the band as it was, and rejects an unknown band', () => {
    const { st: linked, bandId } = setup();
    const st = run(linked, 'setBand', { songId: 's2', bandId: null });
    expect(run(st, 'deleteBand', { bandId }).songs[1]).toBe(st.songs[1]);
    expect(reject(st, 'deleteBand', { bandId: 'nope' })).toMatch(/no band/);
  });
});
