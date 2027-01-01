import { applyChanges, buildReview, keptCount, proposalFromSnapshot } from '../review';
import { editLineText } from '../song';
import { sameContent, snapshotOf } from '../versions';
import type { Song } from '../types';
import { counter, line, paperPlanets } from './fixtures';

const all = () => true;
const none = () => false;

describe('buildReview', () => {
  it('finds no changes between a song and its own snapshot', () => {
    const s = paperPlanets();
    expect(buildReview(s, snapshotOf(s)).changes).toEqual([]);
  });

  it('reports title, key and tempo as meta changes', () => {
    const s = paperPlanets();
    const v = snapshotOf(s);
    v.title = 'Moon';
    v.key = 'E minor';
    v.bpm = 100;
    const r = buildReview(s, v);
    expect(r.changes).toEqual([
      { type: 'meta', field: 'title', from: 'Paper Planets', to: 'Moon' },
      { type: 'meta', field: 'key', from: 'G major', to: 'E minor' },
      { type: 'meta', field: 'bpm', from: 92, to: 100 },
    ]);
  });

  it('ignores surrounding spaces in the title and treats tempo 0, null and "" as equal', () => {
    const s = paperPlanets();
    s.bpm = 0;
    const v = snapshotOf(s);
    v.title = '  Paper Planets ';
    v.bpm = null;
    expect(buildReview(s, v).changes).toEqual([]);
  });

  it('finds an edited line, an added line and a deleted line', () => {
    const s = paperPlanets();
    const v = snapshotOf(s);
    const lines = v.sections.v1!.lines;
    lines[0]!.text = 'Streetlights hum';
    lines.splice(1, 1); // delete v1b
    lines.push({ id: 'zz', text: 'New line', chords: [] });
    const r = buildReview(s, v);
    expect(r.changes.map((c) => c.type)).toEqual(['edit', 'del', 'add']);
    // the deleted line sits after its surviving neighbour, before the added one
    expect(r.merged.v1!.map((m) => m.kind)).toEqual(['edit', 'del', 'add']);
    expect(r.merged.v1!.filter((m) => m.kind !== 'same').map((m) => (m as { change: number }).change)).toEqual([0, 1, 2]);
  });

  it('counts a moved chord as an edit', () => {
    const s = paperPlanets();
    const v = snapshotOf(s);
    v.sections.v1!.lines[0]!.chords[1]!.offset += 1;
    const r = buildReview(s, v);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]!.type).toBe('edit');
  });

  it('finds a renamed section', () => {
    const s = paperPlanets();
    const v = snapshotOf(s);
    v.sections.ch!.name = 'Hook';
    expect(buildReview(s, v).changes).toEqual([{ type: 'rename', sectionId: 'ch', from: 'Chorus', to: 'Hook' }]);
  });

  it('finds a changed play order, with section names', () => {
    const s = paperPlanets();
    const v = snapshotOf(s);
    v.arrangement = [v.arrangement[1]!, v.arrangement[0]!];
    const r = buildReview(s, v);
    expect(r.changes).toEqual([
      { type: 'structure', from: ['Verse 1', 'Chorus', 'Verse 2', 'Chorus'], to: ['Chorus', 'Verse 1'] },
    ]);
  });

  it('gives the proposal the current id only for lines that exist in the current song', () => {
    const s = paperPlanets();
    const v = snapshotOf(s);
    v.sections.v1!.lines[0]!.id = 'gone';
    const p = proposalFromSnapshot(s, v);
    expect(p.sections.find((x) => x.id === 'v1')!.lines.map((l) => l.id)).toEqual([null, 'v1b']);
  });
});

describe('applyChanges', () => {
  /** A version that differs from the paper planets song in every kind of way. */
  function mixed(): { base: Song; version: Song } {
    const base = paperPlanets();
    let version = editLineText(base, 'v1', 'v1a', 'Streetlights hum low').song;
    version = { ...version, title: 'Moon', key: 'A minor', bpm: 80 };
    version.sections = {
      ...version.sections,
      v1: { ...version.sections.v1!, name: 'Opening', lines: [...version.sections.v1!.lines, line('v1x', 'A new line', [['F']])] },
      ch: { ...version.sections.ch!, lines: version.sections.ch!.lines.slice(0, 2) },
    };
    version.arrangement = [version.arrangement[0]!, version.arrangement[1]!, version.arrangement[3]!];
    return { base, version };
  }

  it('with all changes kept gives the version', () => {
    const { base, version } = mixed();
    const r = buildReview(base, snapshotOf(version));
    const out = applyChanges(base, r, all, counter('n'));
    expect(out.id).toBe(base.id);
    // v2 stays in the sections but not the order, so compare the parts the version has
    expect(out.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch', 'ch']);
    expect(out.sections.v1!.lines.map((l) => l.text)).toEqual(version.sections.v1!.lines.map((l) => l.text));
    const trimmed = { ...out, sections: { v1: out.sections.v1!, ch: out.sections.ch! } };
    expect(sameContent(snapshotOf(trimmed), { ...snapshotOf(version), sections: { v1: version.sections.v1!, ch: version.sections.ch! } })).toBe(true);
    expect(out.title).toBe('Moon');
    expect(out.bpm).toBe(80);
  });

  it('with all kept equals the version when both have the same sections', () => {
    const base = paperPlanets();
    let version = editLineText(base, 'v1', 'v1a', 'Different words').song;
    version = { ...version, key: 'D major' };
    const out = applyChanges(base, buildReview(base, snapshotOf(version)), all, counter('n'));
    expect(sameContent(snapshotOf(out), snapshotOf(version))).toBe(true);
  });

  it('with all skipped keeps the current content', () => {
    const { base, version } = mixed();
    const out = applyChanges(base, buildReview(base, snapshotOf(version)), none, counter('n'));
    expect(sameContent(snapshotOf(out), snapshotOf(base))).toBe(true);
  });

  it('skipping one edit keeps that line old text and id', () => {
    const { base, version } = mixed();
    const r = buildReview(base, snapshotOf(version));
    const editIndex = r.changes.findIndex((c) => c.type === 'edit');
    const out = applyChanges(base, r, (i) => i !== editIndex, counter('n'));
    expect(out.sections.v1!.lines[0]).toEqual(base.sections.v1!.lines[0]);
    expect(out.title).toBe('Moon');
  });

  it('keeps the line id and gives new chords fresh ids for a kept edit', () => {
    const base = paperPlanets();
    const version = editLineText(base, 'v1', 'v1a', 'Streetlights hum').song;
    const out = applyChanges(base, buildReview(base, snapshotOf(version)), all, counter('n'));
    const l = out.sections.v1!.lines[0]!;
    expect(l.id).toBe('v1a');
    expect(l.chords.every((c) => c.id.startsWith('n'))).toBe(true);
  });

  it('puts one empty line in a section that ends up with no lines', () => {
    const base = paperPlanets();
    const v = snapshotOf(base);
    v.sections.v2!.lines = [];
    const out = applyChanges(base, buildReview(base, v), all, counter('n'));
    expect(out.sections.v2!.lines).toEqual([{ id: 'n1', text: '', chords: [] }]);
  });

  it('recreates a section only the version has, with fresh line and chord ids', () => {
    const base = paperPlanets();
    const v = snapshotOf(base);
    v.sections.br = { id: 'br', kind: 'bridge', name: 'Bridge', lines: [line('bra', 'Hold on', [['Am']])] };
    v.arrangement.push({ id: 'o9', sectionId: 'br' });
    const r = buildReview(base, v);
    expect(r.changes.map((c) => c.type)).toEqual(['structure']);
    const out = applyChanges(base, r, all, counter('n'));
    const br = out.sections.br!;
    expect(br.name).toBe('Bridge');
    expect(br.lines[0]!.id).not.toBe('bra');
    expect(br.lines[0]!.chords[0]!.id).not.toBe('brac1');
    expect(br.lines[0]!.text).toBe('Hold on');
    expect(out.arrangement.at(-1)!.sectionId).toBe('br');
  });

  it('drops a section only the current song has from the arrangement when structure is kept', () => {
    const base = paperPlanets();
    const v = snapshotOf(base);
    v.arrangement = v.arrangement.filter((o) => o.sectionId !== 'v2');
    delete v.sections.v2;
    const out = applyChanges(base, buildReview(base, v), all, counter('n'));
    expect(out.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch', 'ch']);
  });

  it('reuses the current occurrence ids where the section matches', () => {
    const base = paperPlanets();
    const v = snapshotOf(base);
    v.arrangement = [v.arrangement[3]!, v.arrangement[0]!, v.arrangement[1]!];
    const out = applyChanges(base, buildReview(base, v), all, counter('n'));
    expect(out.arrangement).toEqual([
      { id: 'o2', sectionId: 'ch' },
      { id: 'o1', sectionId: 'v1' },
      { id: 'o4', sectionId: 'ch' },
    ]);
  });

  it('does not change its inputs', () => {
    const { base, version } = mixed();
    const snap = snapshotOf(version);
    const r = buildReview(base, snap);
    const before = JSON.stringify([base, snap, r]);
    applyChanges(base, r, all, counter('n'));
    applyChanges(base, r, none, counter('n'));
    expect(JSON.stringify([base, snap, r])).toBe(before);
  });
});

describe('keptCount', () => {
  it('counts the changes that are kept', () => {
    const base = paperPlanets();
    const v = snapshotOf(base);
    v.title = 'X';
    v.key = 'C major';
    v.sections.ch!.name = 'Hook';
    const r = buildReview(base, v);
    expect(keptCount(r, all)).toBe(3);
    expect(keptCount(r, none)).toBe(0);
    expect(keptCount(r, (i) => i === 1)).toBe(1);
  });
});

describe('start times and chord shapes (#261)', () => {
  const old = (): Song => ({ ...paperPlanets(), shapes: { G: [3, 2, 0, 0, 3, 3] }, arrangement: paperPlanets().arrangement.map((o, i) => ({ ...o, startsAt: i * 10 })) });
  it('are shown and restored, each on its own', () => {
    const now = paperPlanets();
    const r = buildReview(now, snapshotOf(old()));
    expect(r.changes.map((c) => c.type === 'meta' && c.field)).toEqual(['shapes', 'startTimes']);
    const all = applyChanges(now, r);
    expect([all.shapes, all.arrangement.map((o) => o.startsAt)]).toEqual([old().shapes, old().arrangement.map((o) => o.startsAt)]);
    expect(applyChanges(now, r, (i) => i === 0).arrangement).toEqual(now.arrangement);
    expect(applyChanges(old(), buildReview(old(), snapshotOf(now))).shapes).toBeUndefined();
  });
  it('a part that comes back brings its time', () => {
    const now = { ...old(), arrangement: old().arrangement.slice(0, 1) };
    expect(applyChanges(now, buildReview(now, snapshotOf(old()))).arrangement.map((o) => o.startsAt)).toEqual(old().arrangement.map((o) => o.startsAt));
  });
});
