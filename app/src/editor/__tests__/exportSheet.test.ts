import { createSong } from '@verses-and-vinyl/domain';
import type { IdFactory, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { typeText as typeLine } from '../lineEdit';
import { fromBar } from '../sections';
import { copiedMessage, copyLabel, exportSubtitle, exportText, hasWords } from '../exportSheet';

function counter(): IdFactory {
  let n = 0;
  return () => `n${++n}`;
}

/** Verse 1 with two lines, then the chorus played twice. */
function song(): Song {
  const ids = counter();
  let s = createSong(0, ids);
  const first = s.sections[s.arrangement[0]!.sectionId]!;
  s = typeLine(s, first.id, first.lines[0]!.id, 'First line\nSecond line').song;
  s = fromBar(s, 'chorus', ids).song;
  const chorus = Object.values(s.sections).find((sec) => sec.kind === 'chorus')!;
  s = typeLine(s, chorus.id, chorus.lines[0]!.id, 'Sing it').song;
  s = fromBar(s, 'chorus', ids).song;
  return { ...s, title: 'Morning Light' };
}

describe('exportText', () => {
  it('writes the repeated chorus out each time in Lyrics', () => {
    expect(exportText(song(), 'lyrics')).toBe('[Verse 1]\nFirst line\nSecond line\n\n[Chorus]\nSing it\n\n[Chorus]\nSing it');
  });

  it('writes ChordPro with the title, blocks and chords inline', () => {
    const s = song();
    const first = s.sections[s.arrangement[0]!.sectionId]!;
    const withChord: Song = {
      ...s,
      sections: { ...s.sections, [first.id]: { ...first, lines: first.lines.map((l, i) => (i === 0 ? { ...l, chords: [{ id: 'c1', symbol: 'G', offset: 6 }] } : l)) } },
    };
    const text = exportText(withChord, 'chordpro');
    expect(text.startsWith('{title: Morning Light}\n\n{start_of_verse: Verse 1}\nFirst [G]line\nSecond line\n{end_of_verse}')).toBe(true);
    expect(text.match(/\{start_of_chorus: Chorus\}/g)).toHaveLength(2);
  });

  it('is empty for both formats when the song has no words', () => {
    const empty = createSong(0, counter());
    expect(exportText(empty, 'lyrics')).toBe('');
    expect(exportText(empty, 'chordpro')).toBe('');
    expect(hasWords(empty)).toBe(false);
  });

  it('counts a song with only a title as empty', () => {
    const titled = { ...createSong(0, counter()), title: 'Just a name' };
    expect(hasWords(titled)).toBe(false);
    expect(exportText(titled, 'chordpro')).toBe('');
  });

  it('has words once a line is written', () => {
    expect(hasWords(song())).toBe(true);
  });
});

describe('labels and messages', () => {
  it('differ per format', () => {
    expect(exportSubtitle('lyrics')).toBe('Lyrics with [section] tags, ready to paste');
    expect(exportSubtitle('chordpro')).toBe('Chords inline in [brackets], for chord apps');
    expect(copyLabel('lyrics')).toBe('Copy lyrics');
    expect(copyLabel('chordpro')).toBe('Copy ChordPro');
    expect(copiedMessage('lyrics')).toBe('Copied. Paste it into Compose');
    expect(copiedMessage('chordpro')).toBe('ChordPro copied');
  });
});
