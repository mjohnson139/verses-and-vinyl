import type { Album } from '../../albums';
import { counter, paperPlanets } from '../../__tests__/fixtures';
import { CATALOG, applyProposal, describeAction, makeRow, runCatalogAction, stateChanged, type AppState, type ProposalRow } from '..';

const album = (id: string, name: string, trackIds: string[]): Album => ({ id, name, color: 'pink', trackIds, updatedAt: 1, schemaVersion: 1 });
const demo = (): AppState => ({
  songs: [{ ...paperPlanets(), id: 's1', title: 'Blue hours' }, { ...paperPlanets(), id: 's2', title: 'Night drive' }, { ...paperPlanets(), id: 's3', title: 'Old idea' }],
  albums: [album('a1', 'Road songs', ['s1', 's2'])],
});
const ctx = () => ({ now: 9000, makeId: counter('n') });

describe('describeAction', () => {
  it('writes short plain lines', () => {
    const st = demo();
    expect(describeAction('createAlbum', { name: 'Road songs', songIds: ['s1', 's2', 's3'] }, st)).toBe('Make the album "Road songs" with 3 songs');
    expect(describeAction('addToAlbum', { albumId: 'a1', songIds: ['s3'] }, st)).toBe('Put "Old idea" on "Road songs"');
    expect(describeAction('setKey', { songId: 's1', key: 'D major' }, st)).toBe('Set the key of "Blue hours" to D major');
    expect(describeAction('deleteSong', { songId: 's3' }, st)).toBe('Delete the song "Old idea"');
  });

  it.each(CATALOG.map((a) => [a.name, a] as const))('%s: every example has a line, and unknown ids do not throw', (name, a) => {
    const st: AppState = { songs: [{ ...paperPlanets(), id: 's1' }], albums: [album('a1', 'Road songs', ['s1'])] };
    for (const ex of a.examples) {
      expect(describeAction(name, ex, st).length).toBeGreaterThan(0);
      expect(describeAction(name, ex, { songs: [], albums: [] }).length).toBeGreaterThan(0);
    }
    expect(describeAction(name, null, st).length).toBeGreaterThan(0);
  });

  it('falls back for an unknown action', () => {
    expect(describeAction('nope', {}, demo())).toBe('Change: nope');
  });
});

const row = (id: string, name: string, input: unknown, state = demo(), madeIds: string[] = []): ProposalRow => makeRow(id, name, input, state, madeIds);

describe('applyProposal', () => {
  it('a destructive row starts as skip, others as keep', () => {
    expect(row('r1', 'deleteAlbum', { albumId: 'a1' }).keep).toBe(false);
    expect(row('r2', 'deleteSong', { songId: 's1' }).destructive).toBe(true);
    expect(row('r3', 'setTempo', { songId: 's1', bpm: 90 })).toMatchObject({ keep: true, destructive: false });
  });

  it('applies the kept rows in order as one result and skips the rest', () => {
    const st = demo();
    const rows = [row('r1', 'setTempo', { songId: 's1', bpm: 90 }), row('r2', 'renameSong', { songId: 's2', title: 'Dawn' }), row('r3', 'setKey', { songId: 's3', key: 'D major' })];
    rows[1]!.keep = false;
    const out = applyProposal(st, rows, ctx());
    expect(out.applied).toEqual(['r1', 'r3']);
    expect(out.failed).toEqual([]);
    expect(out.state.songs.map((s) => [s.title, s.bpm, s.key])).toEqual([['Blue hours', 90, 'G major'], ['Night drive', 92, 'G major'], ['Old idea', 92, 'D major']]);
    expect(st).toEqual(demo());
  });

  it('Skip all returns the same state', () => {
    const st = demo();
    const before = JSON.stringify(st);
    const rows = [row('r1', 'setTempo', { songId: 's1', bpm: 90 }), row('r2', 'deleteAlbum', { albumId: 'a1' })];
    rows.forEach((r) => (r.keep = false));
    const out = applyProposal(st, rows, ctx());
    expect(out.state).toBe(st);
    expect(JSON.stringify(out.state)).toBe(before);
    expect(out.applied).toEqual([]);
  });

  it('a destructive row left on skip does not run', () => {
    const st = demo();
    const out = applyProposal(st, [row('r1', 'deleteAlbum', { albumId: 'a1' })], ctx());
    expect(out.state).toBe(st);
  });

  it('reports a row that depends on a skipped row, and does not throw', () => {
    const st = demo();
    const make = runCatalogAction(st, 'createAlbum', { name: 'Summer' }, { now: 1, makeId: counter('d') });
    if (!make.ok) throw new Error(make.reason);
    const rows = [row('r1', 'createAlbum', { name: 'Summer' }, st, ['d1']), row('r2', 'addToAlbum', { albumId: 'd1', songIds: ['s1'] }, make.state)];
    rows[0]!.keep = false;
    const out = applyProposal(st, rows, ctx());
    expect(out.applied).toEqual([]);
    expect(out.failed).toEqual([{ id: 'r2', reason: 'No album with id "d1".' }]);
    expect(out.state).toBe(st);
  });

  it('replays the ids the draft made, so a later row that names them works', () => {
    const st = demo();
    const make = runCatalogAction(st, 'createAlbum', { name: 'Summer' }, { now: 1, makeId: counter('d') });
    if (!make.ok) throw new Error(make.reason);
    const rows = [row('r1', 'createAlbum', { name: 'Summer' }, st, ['d1']), row('r2', 'addToAlbum', { albumId: 'd1', songIds: ['s1'] }, make.state)];
    const out = applyProposal(st, rows, ctx());
    expect(out.failed).toEqual([]);
    expect(out.state.albums.find((a) => a.id === 'd1')).toMatchObject({ name: 'Summer', trackIds: ['s1'] });
  });
});

describe('stateChanged and changedSince', () => {
  it('names songs and albums that differ by updatedAt or presence', () => {
    const base = demo();
    const cur: AppState = {
      songs: [{ ...base.songs[0]!, updatedAt: 5 }, base.songs[1]!, { ...base.songs[2]!, id: 's9' }],
      albums: [],
    };
    const out = stateChanged(base, cur);
    expect([...out.songs].sort()).toEqual(['s1', 's3', 's9']);
    expect(out.albums).toEqual(['a1']);
    expect(stateChanged(base, base)).toEqual({ songs: [], albums: [], bands: [] });
  });

  it('applyProposal reports changed items that the kept rows name', () => {
    const base = demo();
    const cur: AppState = { ...base, songs: base.songs.map((s) => (s.id === 's1' || s.id === 's2' ? { ...s, updatedAt: 777 } : s)) };
    const rows = [row('r1', 'setTempo', { songId: 's1', bpm: 90 }, base), row('r2', 'setTempo', { songId: 's3', bpm: 90 }, base)];
    expect(applyProposal(cur, rows, ctx(), base).changedSince).toEqual({ songs: ['s1'], albums: [], bands: [] });
    expect(applyProposal(cur, rows, ctx()).changedSince).toEqual({ songs: [], albums: [], bands: [] });
  });
});

describe('applyProposal summaries', () => {
  it('describes each applied row on the state it met and flags a difference', () => {
    const base = demo();
    const rows = [row('r1', 'renameSong', { songId: 's1', title: 'Dawn' }, base), row('r2', 'setKey', { songId: 's1', key: 'D major' }, base)];
    const out = applyProposal(base, rows, ctx());
    expect(out.appliedRows).toEqual([
      { id: 'r1', summary: 'Rename "Blue hours" to "Dawn"', differs: false },
      { id: 'r2', summary: 'Set the key of "Dawn" to D major', differs: true },
    ]);
  });

  it('skips a replay id that the state already has', () => {
    const st = demo();
    const make = runCatalogAction(st, 'createAlbum', { name: 'Summer' }, { now: 1, makeId: counter('d') });
    if (!make.ok) throw new Error(make.reason);
    const withClash: AppState = { ...st, albums: [...st.albums, album('d1', 'Taken', [])] };
    const out = applyProposal(withClash, [row('r1', 'createAlbum', { name: 'Summer' }, st, ['d1'])], ctx());
    expect(out.failed).toEqual([]);
    expect(out.state.albums.find((a) => a.id === 'd1')?.name).toBe('Taken');
    expect(out.state.albums.find((a) => a.id === 'n1')?.name).toBe('Summer');
  });
});

describe('makeRow starts rows that remove words as Skip', () => {
  it('setLineText on a non-empty line and removeChord start as skip', () => {
    const st = demo();
    const song = st.songs[0]!;
    const [secId, sec] = Object.entries(song.sections)[0]!;
    const line = sec.lines.find((l) => l.text !== '')!;
    const chord = sec.lines.flatMap((l) => l.chords.map((c) => ({ l, c })))[0]!;
    expect(row('r1', 'setLineText', { songId: 's1', sectionId: secId, lineId: line.id, text: 'new' }).keep).toBe(false);
    expect(row('r2', 'removeChord', { songId: 's1', sectionId: secId, lineId: chord.l.id, chordId: chord.c.id }).keep).toBe(false);
    expect(row('r3', 'addLine', { songId: 's1', sectionId: secId, text: 'more' }).keep).toBe(true);
    const blank = { ...st, songs: [{ ...song, sections: { ...song.sections, [secId]: { ...sec, lines: sec.lines.map((l) => ({ ...l, text: '' })) } } }] };
    expect(row('r4', 'setLineText', { songId: 's1', sectionId: secId, lineId: line.id, text: 'new' }, blank).keep).toBe(true);
  });
});
