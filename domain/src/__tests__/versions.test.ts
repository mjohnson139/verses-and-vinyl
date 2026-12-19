import { MAX_VERSIONS, addVersion, checkpoint, contentSignature, makeVersion, sameContent, snapshotOf } from '../versions';
import { editLineText } from '../song';
import type { Version } from '../types';
import { counter, paperPlanets } from './fixtures';

describe('snapshots', () => {
  it('keeps everything but the id and the clock, as a deep copy', () => {
    const s = paperPlanets();
    const snap = snapshotOf(s);
    expect(snap).not.toHaveProperty('id');
    expect(snap).not.toHaveProperty('updatedAt');
    expect(snap.title).toBe('Paper Planets');
    s.sections.v1!.lines[0]!.text = 'changed';
    expect(snap.sections.v1!.lines[0]!.text).toBe('Streetlights hum like a radio song');
  });
});

describe('sameContent', () => {
  it('ignores line and chord ids, updatedAt and the order sections were stored in', () => {
    const a = paperPlanets();
    const b = paperPlanets();
    b.updatedAt = 999;
    b.sections.v1!.lines[0]!.id = 'other';
    b.sections.v1!.lines[0]!.chords[0]!.id = 'other';
    b.sections = { v2: b.sections.v2!, ch: b.sections.ch!, v1: b.sections.v1! };
    expect(sameContent(a, b)).toBe(true);
  });

  it('notices words, chords, names, order, title and key', () => {
    const a = paperPlanets();
    const changes: ((s: ReturnType<typeof paperPlanets>) => void)[] = [
      (s) => (s.title = 'Paper Planet'),
      (s) => (s.key = 'A major'),
      (s) => (s.bpm = 100),
      (s) => (s.sections.v1!.name = 'Verse One'),
      (s) => (s.sections.v1!.lines[0]!.text += '!'),
      (s) => (s.sections.v1!.lines[0]!.chords[0]!.symbol = 'G7'),
      (s) => (s.sections.v1!.lines[0]!.chords[0]!.offset = 1),
      (s) => s.arrangement.reverse(),
    ];
    for (const change of changes) {
      const b = paperPlanets();
      change(b);
      expect(sameContent(a, b)).toBe(false);
    }
  });

  it('treats a tempo of 0 as not set, like null', () => {
    const a = { ...paperPlanets(), bpm: 0 };
    const b = { ...paperPlanets(), bpm: null };
    expect(sameContent(a, b)).toBe(true);
  });

  it('is stable for chords stored out of order', () => {
    const a = paperPlanets();
    const b = paperPlanets();
    b.sections.v1!.lines[0]!.chords.reverse();
    expect(contentSignature(a)).toBe(contentSignature(b));
  });
});

describe('versions', () => {
  const v = (n: number): Version => makeVersion(paperPlanets(), `v${n}`, 'you', n, () => `id${n}`);

  it('makes a version with a cleaned message', () => {
    expect(makeVersion(paperPlanets(), '  ', 'you', 5, () => 'x')).toMatchObject({ id: 'x', at: 5, by: 'you', msg: 'Saved version' });
    expect(makeVersion(paperPlanets(), 'a'.repeat(300), 'device', 5, () => 'x').msg).toHaveLength(200);
  });

  it('keeps the latest 60, newest first, and reports what fell off', () => {
    let list: Version[] = [];
    let dropped: Version[] = [];
    for (let n = 1; n <= MAX_VERSIONS + 2; n++) ({ versions: list, dropped } = addVersion(list, v(n)));
    expect(list).toHaveLength(MAX_VERSIONS);
    expect(list[0]!.at).toBe(MAX_VERSIONS + 2);
    expect(list[list.length - 1]!.at).toBe(3);
    expect(dropped.map((d) => d.at)).toEqual([2]);
  });

  it('always keeps the version just added, even with an older clock', () => {
    let list: Version[] = [];
    for (let n = 100; n < 100 + MAX_VERSIONS; n++) list = addVersion(list, v(n)).versions;
    const fromDevice = makeVersion(paperPlanets(), 'From another device', 'device', 1, () => 'old');
    const r = addVersion(list, fromDevice);
    expect(r.versions[0]!.id).toBe('old');
    expect(r.dropped.map((d) => d.at)).toEqual([100]);
  });

  it('checkpoint keeps "Your edits" only when the song differs from the newest version', () => {
    const s = paperPlanets();
    const ids = counter('v');
    expect(checkpoint([], s, 1, ids)).toMatchObject({ msg: 'Your edits', by: 'you' });
    const top = makeVersion(s, 'Saved', 'you', 1, ids);
    expect(checkpoint([top], s, 2, ids)).toBeNull();
    const edited = editLineText(s, 'v1', 'v1a', 'New words').song;
    expect(checkpoint([top], edited, 2, ids)?.snapshot.sections.v1!.lines[0]!.text).toBe('New words');
  });
});

describe('players and band in the content signature', () => {
  it('counts a players-only edit as a change, and treats no list and an empty list the same', () => {
    const s = paperPlanets();
    expect(sameContent(s, { ...s, players: [] })).toBe(true);
    expect(contentSignature({ ...s, players: [] })).toBe(contentSignature(s));
    expect(sameContent(s, { ...s, players: [{ instrument: 'nylon guitar' }] })).toBe(false);
    expect(sameContent({ ...s, players: [{ instrument: 'bass' }] }, { ...s, players: [{ instrument: 'drums' }] })).toBe(false);
    expect(sameContent({ ...s, players: [{ instrument: 'bass' }] }, { ...s, players: [{ instrument: 'bass', qualities: 'round' }] })).toBe(false);
    expect(sameContent({ ...s, players: [{ instrument: 'bass' }] }, { ...s, players: [{ instrument: 'bass', name: 'Sam' }] })).toBe(false);
    expect(sameContent(s, { ...s, bandId: 'b1' })).toBe(false);
  });

  it('gives a song moved from the old instrument list the signature it had before', () => {
    const s = paperPlanets();
    const sig = contentSignature({ ...s, players: [{ instrument: 'bass' }, { instrument: '' }] });
    expect(sig.endsWith(',["bass",""]]')).toBe(true);
  });
});
