import { buildReview, makeVersion, createSong, snapshotOf } from '@verses-and-vinyl/domain';
import type { IdFactory, Song, Version } from '@verses-and-vinyl/domain';
import { LABELS, compareSummary, savedCount, fieldText, labelColor, restorePlan, shouldCheckpoint, versionRow } from '../historySheet';

const counter = (): IdFactory => {
  let n = 0;
  return () => `id${++n}`;
};
const NOW = 1_000_000_000_000;

function songWith(text: string, title = 'Morning Light'): Song {
  const base = createSong(NOW, counter());
  const sectionId = base.arrangement[0]!.sectionId;
  const section = base.sections[sectionId]!;
  return { ...base, title, sections: { ...base.sections, [sectionId]: { ...section, lines: [{ ...section.lines[0]!, text }] } } };
}

describe('versionRow', () => {
  const song = songWith('First line');
  it('says who and when', () => {
    const v = makeVersion(song, 'First draft', 'you', NOW - 5 * 60_000, counter());
    expect(versionRow(v, song, NOW)).toMatchObject({ title: 'First draft', meta: 'You · 5 min ago', matchesNow: true });
    expect(versionRow({ ...v, by: 'device' }, song, NOW).meta).toBe('Another device · 5 min ago');
  });
  it('matchesNow is false once the song differs', () => {
    const v = makeVersion(song, 'x', 'you', NOW, counter());
    expect(versionRow(v, songWith('Other'), NOW).matchesNow).toBe(false);
  });
});

it('compareSummary names the version and its age', () => {
  const v = makeVersion(songWith('a'), 'First draft', 'you', NOW - 2 * 3_600_000, counter());
  expect(compareSummary(v, NOW)).toBe('This is what restoring “First draft” from 2 h ago would change. Keep the parts you want back.');
});

describe('shouldCheckpoint', () => {
  it('is false for a blank song', () => expect(shouldCheckpoint(songWith('', ''))).toBe(false));
  it('is true with a title or words', () => {
    expect(shouldCheckpoint(songWith('', 'T'))).toBe(true);
    expect(shouldCheckpoint(songWith('words', ''))).toBe(true);
  });
});

describe('restorePlan', () => {
  const old = songWith('First line');
  const now = songWith('Changed line');
  const version: Version = makeVersion(old, 'First draft', 'you', NOW - 60_000, counter());
  const review = buildReview(now, version.snapshot);

  it('says nothing changed when nothing is kept', () => {
    expect(restorePlan([], now, review, () => false, version, NOW)).toEqual({ message: 'Nothing kept, so nothing changed' });
  });
  it('makes "Your edits" before and a restore note after', () => {
    const plan = restorePlan([version], now, review, () => true, version, NOW, counter());
    if (!('song' in plan)) throw new Error('expected a plan');
    expect(plan.message).toBe('Version restored');
    expect(plan.before?.msg).toBe('Your edits');
    expect(plan.before?.snapshot).toEqual(snapshotOf(now));
    expect(Object.values(plan.song.sections)[0]!.lines[0]!.text).toBe('First line');
    expect(plan.after.msg).toBe('Restored from “First draft”');
    expect(plan.after.snapshot).toEqual(snapshotOf(plan.song));
    // The restore note is newer than "Your edits", so it always lists above it, whatever the random ids.
    expect(plan.after.at).toBeGreaterThan(plan.before!.at);
  });
  it('has no before when the newest version already matches the song', () => {
    const top = makeVersion(now, 'Latest', 'you', NOW, counter());
    const plan = restorePlan([top, version], now, review, () => true, version, NOW);
    expect('before' in plan && plan.before).toBeNull();
  });
});

describe('fieldText', () => {
  const meta = (field: 'title' | 'key' | 'bpm', from: string | number | null, to: string | number | null) => ({ type: 'meta' as const, field, from, to });
  it('writes tempo and empty values', () => {
    expect(fieldText(meta('bpm', '', 96), 'to')).toBe('96 bpm');
    expect(fieldText(meta('bpm', '', 96), 'from')).toBe('not set');
    expect(fieldText(meta('key', '', 'G major'), 'from')).toBe('not set');
    expect(fieldText(meta('title', 'A', 'B'), 'to')).toBe('B');
  });
});

describe('the saved versions list', () => {
  it('counts saved versions', () => {
    expect(savedCount(1)).toBe('Saved versions · 1');
    expect(savedCount(0)).toBe('Saved versions · 0');
    expect(savedCount(3)).toBe('Saved versions · 3');
  });

  it('gives a version the same label colour each time, from the palette', () => {
    expect(labelColor('v_abc')).toBe(labelColor('v_abc'));
    expect(LABELS).toContain(labelColor('v_abc'));
    const many = new Set(Array.from({ length: 40 }, (_, i) => labelColor(`v_${i}`)));
    expect(many.size).toBeGreaterThan(3);
  });
});
