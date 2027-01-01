import { placeChord } from '../anchors';
import {
  SCHEMA_VERSION,
  addSection,
  createSong,
  displayTitle,
  editLineText,
  isBlankSong,
  joinWithPrevious,
  nextSectionName,
  occurrenceCount,
  repeatChorus,
  splitLineAt,
  touch,
  updateLine,
  cutText,
  songSummary,
  summaryText,
} from '../song';
import { at, counter, paperPlanets } from './fixtures';

describe('createSong', () => {
  it('starts with no title and one "Verse 1" holding one empty line', () => {
    const s = createSong(1000, counter());
    expect(s.title).toBe('');
    expect(s.updatedAt).toBe(1000);
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(s.arrangement).toHaveLength(1);
    const sec = s.sections[s.arrangement[0]!.sectionId]!;
    expect(sec).toMatchObject({ kind: 'verse', name: 'Verse 1' });
    expect(sec.lines).toEqual([{ id: expect.any(String), text: '', chords: [] }]);
  });

  it('makes distinct ids for song, section, line and occurrence', () => {
    const s = createSong(0, counter());
    const sec = Object.values(s.sections)[0]!;
    const ids = [s.id, sec.id, sec.lines[0]!.id, s.arrangement[0]!.id];
    expect(new Set(ids).size).toBe(4);
  });

  it('uses random ids by default', () => {
    expect(createSong(0).id).not.toBe(createSong(0).id);
  });
});

describe('blank songs', () => {
  it('a new song is blank', () => {
    expect(isBlankSong(createSong(0, counter()))).toBe(true);
  });

  it('a title, a word or a chord makes it not blank', () => {
    const s = createSong(0, counter());
    const sid = s.arrangement[0]!.sectionId;
    const lid = s.sections[sid]!.lines[0]!.id;
    expect(isBlankSong({ ...s, title: 'Hello' })).toBe(false);
    expect(isBlankSong(editLineText(s, sid, lid, 'la').song)).toBe(false);
    expect(isBlankSong(updateLine(s, sid, lid, (l) => placeChord(l, 0, 'G', counter('c')).line))).toBe(false);
  });

  it('a band or a player with words makes it not blank', () => {
    const s = createSong(0, counter());
    expect(isBlankSong({ ...s, bandId: 'b1' })).toBe(false);
    expect(isBlankSong({ ...s, players: [{ instrument: 'banjo' }] })).toBe(false);
    expect(isBlankSong({ ...s, players: [{ instrument: ' ' }] })).toBe(true);
  });

  it('whitespace alone is still blank', () => {
    const s = createSong(0, counter());
    const sid = s.arrangement[0]!.sectionId;
    const lid = s.sections[sid]!.lines[0]!.id;
    expect(isBlankSong({ ...editLineText(s, sid, lid, '   ').song, title: ' ' })).toBe(true);
  });

  it('parked sound text counts, so prototype songs with only a sound are kept', () => {
    expect(isBlankSong({ ...createSong(0, counter()), sound: 'dream pop' })).toBe(false);
  });
});

describe('titles and stamps', () => {
  it('shows "Untitled song" for an empty title', () => {
    expect(displayTitle({ title: '  ' })).toBe('Untitled song');
    expect(displayTitle({ title: ' Paper Planets ' })).toBe('Paper Planets');
  });

  it('touch stamps updatedAt and nothing else', () => {
    const s = paperPlanets();
    expect(touch(s, 99)).toEqual({ ...s, updatedAt: 99 });
  });
});

describe('sections', () => {
  it('names verses Verse 1, 2, 3 and other kinds Chorus, Chorus 2', () => {
    const s = paperPlanets(); // two verses, one chorus
    expect(nextSectionName(s, 'verse')).toBe('Verse 3');
    expect(nextSectionName(s, 'chorus')).toBe('Chorus 2');
    expect(nextSectionName(s, 'bridge')).toBe('Bridge');
    expect(nextSectionName(s, 'intro')).toBe('Intro');
  });

  it('adds a section with one empty line at the end', () => {
    const { song, occurrenceId, lineId } = addSection(paperPlanets(), 'bridge', counter('n'));
    const last = song.arrangement[song.arrangement.length - 1]!;
    expect(last.id).toBe(occurrenceId);
    expect(song.sections[last.sectionId]).toMatchObject({ kind: 'bridge', name: 'Bridge', lines: [{ id: lineId, text: '', chords: [] }] });
  });

  it('takes a custom name when given one', () => {
    const { song } = addSection(paperPlanets(), 'custom', counter('n'), ' Pre-chorus ');
    const last = song.arrangement[song.arrangement.length - 1]!;
    expect(song.sections[last.sectionId]!.name).toBe('Pre-chorus');
  });

  it('counts sections no longer played, so names never repeat', () => {
    const s = paperPlanets();
    const noVerse2 = { ...s, arrangement: s.arrangement.filter((o) => o.sectionId !== 'v2') };
    expect(nextSectionName(noVerse2, 'verse')).toBe('Verse 3');
  });

  it('counts how often a section is played', () => {
    expect(occurrenceCount(paperPlanets(), 'ch')).toBe(2);
    expect(occurrenceCount(paperPlanets(), 'v1')).toBe(1);
  });
});

describe('repeatChorus', () => {
  it('plays the first chorus again at the end, linked', () => {
    const r = repeatChorus(paperPlanets(), counter('n'));
    expect(r.linked).toBe(true);
    expect(r.song.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch', 'v2', 'ch', 'ch']);
    expect(r.song.arrangement[4]!.id).toBe(r.occurrenceId);
    expect(Object.keys(r.song.sections)).toHaveLength(3);
  });

  it('adds a new chorus when there is none', () => {
    const r = repeatChorus(createSong(0, counter()), counter('n'));
    expect(r.linked).toBe(false);
    const last = r.song.arrangement[r.song.arrangement.length - 1]!;
    expect(r.song.sections[last.sectionId]).toMatchObject({ kind: 'chorus', name: 'Chorus' });
  });
});

describe('line edits inside a song', () => {
  it('typing in a linked chorus changes every copy, because they share the section', () => {
    const { song } = editLineText(paperPlanets(), 'ch', 'cha', 'Paper planets on the ceiling', counter('n'));
    const played = song.arrangement.filter((o) => o.sectionId === 'ch').map((o) => song.sections[o.sectionId]!.lines[0]!.text);
    expect(played).toEqual(['Paper planets on the ceiling', 'Paper planets on the ceiling']);
    expect(at(song.sections.ch!.lines[0]!.chords)).toEqual(['C@0', 'G@6', 'D@21']);
  });

  it('pasting several lines splits them and reports the last line', () => {
    const { song, lastLineId } = editLineText(paperPlanets(), 'v2', 'v2c', 'one\ntwo', counter('n'));
    expect(song.sections.v2!.lines.map((l) => l.text)).toEqual([
      'Notebook margins full of your name',
      'Scribbled it out, still reads the same',
      'one',
      'two',
    ]);
    expect(lastLineId).toBe('n1');
  });

  it('Enter splits a line in place', () => {
    const { song, newLineId } = splitLineAt(paperPlanets(), 'v1', 'v1a', 24, counter('n'));
    expect(newLineId).toBe('n1');
    expect(song.sections.v1!.lines.map((l) => l.text)).toEqual([
      'Streetlights hum like a ',
      'radio song',
      "I've been humming it all night long",
    ]);
  });

  it('Backspace at the start joins onto the line before and puts the cursor at the seam', () => {
    const r = joinWithPrevious(paperPlanets(), 'v1', 'v1b')!;
    expect(r.lineId).toBe('v1a');
    expect(r.cursor).toBe('Streetlights hum like a radio song'.length);
    const lines = r.song.sections.v1!.lines;
    expect(lines).toHaveLength(1);
    expect(at(lines[0]!.chords)).toEqual(['G@0', 'Em@24', 'C@34', 'Am@47', 'D@59']);
  });

  it('Backspace at the start of the first line does nothing', () => {
    expect(joinWithPrevious(paperPlanets(), 'v1', 'v1a')).toBeNull();
  });

  it('leaves the song alone for unknown sections or lines', () => {
    const s = paperPlanets();
    expect(editLineText(s, 'nope', 'v1a', 'x').song).toBe(s);
    expect(editLineText(s, 'v1', 'nope', 'x').song.sections.v1).toEqual(s.sections.v1);
  });

  it('never mutates the song it was given', () => {
    const s = paperPlanets();
    const before = JSON.stringify(s);
    editLineText(s, 'ch', 'cha', 'x\ny', counter('n'));
    splitLineAt(s, 'v1', 'v1a', 3, counter('n'));
    joinWithPrevious(s, 'v1', 'v1b');
    addSection(s, 'verse', counter('n'));
    repeatChorus(s, counter('n'));
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('songSummary', () => {
  it('gives the first line with words in play order, the parts and every chord played', () => {
    expect(songSummary(paperPlanets())).toEqual({ firstLine: 'Streetlights hum like a radio song', parts: 4, chords: 25 });
  });

  it('skips empty lines and works for a song with nothing in it', () => {
    const song = paperPlanets();
    song.sections.v1!.lines[0]!.text = '   ';
    expect(songSummary(song).firstLine).toBe("I've been humming it all night long");
    expect(songSummary({ ...song, arrangement: [] })).toEqual({ firstLine: '', parts: 0, chords: 0 });
  });

  it('says one part and one chord without an s', () => {
    expect(summaryText({ parts: 1, chords: 1 })).toBe('1 part · 1 chord');
    expect(summaryText({ parts: 4, chords: 0 })).toBe('4 parts · 0 chords');
  });
});

describe('cutText', () => {
  it('never cuts through an emoji', () => {
    expect(cutText('ab😀', 3)).toBe('ab');
    expect(cutText('ab😀', 4)).toBe('ab😀');
    expect(cutText('abc', 2)).toBe('ab');
  });
});
