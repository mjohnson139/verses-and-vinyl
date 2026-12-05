import { createSong } from '@verses-and-vinyl/domain';
import type { IdFactory, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { typeText } from '../lineEdit';
import { REPEATED, UNIQUE, chorusButtonLabel, fromBar, linkedInfo, linkedLabel, noSectionsHint, playCounts, uniqueAt } from '../sections';

function counter(): IdFactory {
  let n = 0;
  return () => `n${++n}`;
}

function start() {
  const ids = counter();
  return { ids, song: createSong(0, ids) };
}

const names = (s: Song) => s.arrangement.map((o) => s.sections[o.sectionId]?.name);

/** A song with Verse 1, Chorus, and the chorus repeated twice. */
function withChorusThrice() {
  const { ids, song } = start();
  let s = fromBar(song, 'chorus', ids).song;
  s = fromBar(s, 'chorus', ids).song;
  s = fromBar(s, 'chorus', ids).song;
  return { ids, song: s };
}

describe('fromBar', () => {
  it('Verse adds the next verse and focuses its only line', () => {
    const { ids, song } = start();
    const r = fromBar(song, 'verse', ids);
    expect(names(r.song)).toEqual(['Verse 1', 'Verse 2']);
    const last = r.song.arrangement[1]!;
    expect(r.focus).toEqual({ occurrenceId: last.id, lineId: r.song.sections[last.sectionId]!.lines[0]!.id });
    expect(r.message).toBeNull();
  });

  it('Bridge adds "Bridge" then "Bridge 2"', () => {
    const { ids, song } = start();
    const once = fromBar(song, 'bridge', ids).song;
    expect(names(fromBar(once, 'bridge', ids).song)).toEqual(['Verse 1', 'Bridge', 'Bridge 2']);
  });

  it('Chorus with no chorus adds one and focuses its line', () => {
    const { ids, song } = start();
    const r = fromBar(song, 'chorus', ids);
    expect(names(r.song)).toEqual(['Verse 1', 'Chorus']);
    expect(r.focus).not.toBeNull();
    expect(r.message).toBeNull();
  });

  it('Chorus repeats the first chorus when there are several', () => {
    const { ids, song } = start();
    let s = fromBar(song, 'chorus', ids).song;
    s = fromBar(s, 'chorus', ids).song;
    s = uniqueAt(s, s.arrangement[2]!.id, ids)!.song;
    const r = fromBar(s, 'chorus', ids);
    expect(names(r.song)).toEqual(['Verse 1', 'Chorus', 'Last Chorus', 'Chorus']);
    expect(r.song.arrangement[3]!.sectionId).toBe(s.arrangement[1]!.sectionId);
  });

  it('Chorus after the only chorus stopped playing adds "Chorus 2" (unplayed sections still count)', () => {
    const { ids, song } = start();
    const withChorus = fromBar(song, 'chorus', ids).song;
    const unplayed = { ...withChorus, arrangement: withChorus.arrangement.slice(0, 1) };
    const r = fromBar(unplayed, 'chorus', ids);
    expect(names(r.song)).toEqual(['Verse 1', 'Chorus 2']);
    expect(r.message).toBeNull();
  });

  it('Chorus again plays the same section, linked, with no focus change', () => {
    const { ids, song } = start();
    const first = fromBar(song, 'chorus', ids).song;
    const r = fromBar(first, 'chorus', ids);
    const [, a, b] = r.song.arrangement;
    expect(b!.sectionId).toBe(a!.sectionId);
    expect(b!.id).not.toBe(a!.id);
    expect(r.focus).toBeNull();
    expect(r.message).toBe(REPEATED);
  });

  it('does not mutate its input', () => {
    const { ids, song } = start();
    const copy = structuredClone(song);
    fromBar(song, 'verse', ids);
    fromBar(song, 'chorus', ids);
    expect(song).toEqual(copy);
  });
});

describe('linked copies', () => {
  it('counts the plays and words the banner', () => {
    const { song } = withChorusThrice();
    const chorus = song.arrangement[1]!.sectionId;
    expect(playCounts(song)[chorus]).toBe(3);
    expect(linkedLabel(3)).toBe('Linked ×3');
    expect(linkedInfo('chorus', 3)).toBe('Edits here change all 3 copies of this chorus.');
  });

  it('typing in a linked copy shows in all copies', () => {
    const { song } = withChorusThrice();
    const sec = song.sections[song.arrangement[1]!.sectionId]!;
    const typed = typeText(song, sec.id, sec.lines[0]!.id, 'la la').song;
    for (const o of typed.arrangement.slice(1)) expect(typed.sections[o.sectionId]!.lines[0]!.text).toBe('la la');
  });
});

describe('uniqueAt', () => {
  it('names a middle copy "Chorus (variation)" and keeps the occurrence id', () => {
    const { ids, song } = withChorusThrice();
    const middle = song.arrangement[2]!;
    const r = uniqueAt(song, middle.id, ids)!;
    expect(r.message).toBe(UNIQUE);
    const now = r.song.arrangement[2]!;
    expect(now.id).toBe(middle.id);
    expect(r.song.sections[now.sectionId]!.name).toBe('Chorus (variation)');
  });

  it('names the first of two copies "Chorus (variation)" and leaves the other on the original', () => {
    const { ids, song } = start();
    let s = fromBar(song, 'chorus', ids).song;
    s = fromBar(s, 'chorus', ids).song;
    const first = s.arrangement[1]!;
    const r = uniqueAt(s, first.id, ids)!;
    expect(names(r.song)).toEqual(['Verse 1', 'Chorus (variation)', 'Chorus']);
    expect(r.song.arrangement[2]!.sectionId).toBe(s.arrangement[2]!.sectionId);
    expect(playCounts(r.song)[s.arrangement[2]!.sectionId]).toBe(1);
  });

  it('names the last copy "Last Chorus"', () => {
    const { ids, song } = withChorusThrice();
    const last = song.arrangement[3]!;
    const r = uniqueAt(song, last.id, ids)!;
    expect(r.song.sections[r.song.arrangement[3]!.sectionId]!.name).toBe('Last Chorus');
  });

  it('copies lines and chords with new ids', () => {
    const { ids, song } = withChorusThrice();
    const sec = song.sections[song.arrangement[1]!.sectionId]!;
    const chord = { id: 'chord-x', symbol: 'G', offset: 0 };
    const withChord: Song = { ...song, sections: { ...song.sections, [sec.id]: { ...sec, lines: [{ ...sec.lines[0]!, text: 'hey', chords: [chord] }] } } };
    const r = uniqueAt(withChord, withChord.arrangement[3]!.id, ids)!;
    const copy = r.song.sections[r.song.arrangement[3]!.sectionId]!;
    expect(copy.lines[0]!.text).toBe('hey');
    expect(copy.lines[0]!.id).not.toBe(sec.lines[0]!.id);
    expect(copy.lines[0]!.chords[0]).toMatchObject({ symbol: 'G', offset: 0 });
    expect(copy.lines[0]!.chords[0]!.id).not.toBe(chord.id);
  });

  it('typing in the unique copy leaves the other copies alone', () => {
    const { ids, song } = withChorusThrice();
    const r = uniqueAt(song, song.arrangement[3]!.id, ids)!;
    const copy = r.song.sections[r.song.arrangement[3]!.sectionId]!;
    const typed = typeText(r.song, copy.id, copy.lines[0]!.id, 'only here').song;
    expect(typed.sections[typed.arrangement[3]!.sectionId]!.lines[0]!.text).toBe('only here');
    expect(typed.sections[typed.arrangement[1]!.sectionId]!.lines[0]!.text).toBe('');
    expect(typed.sections[typed.arrangement[2]!.sectionId]!.lines[0]!.text).toBe('');
  });

  it('is null for a section played once or an unknown occurrence', () => {
    const { song } = start();
    expect(uniqueAt(song, song.arrangement[0]!.id)).toBeNull();
    expect(uniqueAt(song, 'nope')).toBeNull();
  });

  it('does not mutate its input', () => {
    const { ids, song } = withChorusThrice();
    const copy = structuredClone(song);
    uniqueAt(song, song.arrangement[2]!.id, ids);
    expect(song).toEqual(copy);
  });
});

describe('labels and hints', () => {
  it('labels the chorus button by whether a chorus plays', () => {
    const { ids, song } = start();
    expect(chorusButtonLabel(song)).toBe('Add chorus');
    expect(chorusButtonLabel(fromBar(song, 'chorus', ids).song)).toBe('Repeat chorus');
  });

  it('hints per mode', () => {
    expect(noSectionsHint('lyrics')).toBe('Add a verse, chorus or bridge with the buttons below.');
    expect(noSectionsHint('chords')).toBe('Switch to Lyrics to add a section.');
  });
});
