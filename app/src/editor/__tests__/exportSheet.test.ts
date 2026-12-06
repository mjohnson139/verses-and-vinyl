import { createSong, soundBrief, soundPrompt } from '@verses-and-vinyl/domain';
import type { IdFactory, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { typeText as typeLine } from '../lineEdit';
import { fromBar } from '../sections';
import { EXPORT_FORMATS, copiedMessage, copyLabel, exportParts, exportSubtitle, exportText, hasWords, partCopied, shareLabel } from '../exportSheet';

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

describe('the Sound prompt and the brief', () => {
  it('come from the domain, once the song has words', () => {
    const s = { ...song(), key: 'D minor', bpm: 120 };
    expect(exportText(s, 'prompt')).toBe(soundPrompt(s));
    expect(exportText(s, 'brief')).toBe(soundBrief(s));
    expect(exportText(createSong(0, counter()), 'prompt')).toBe('');
  });

  it('have their own tabs, labels and messages', () => {
    expect(EXPORT_FORMATS.map((f) => f.label)).toEqual(['Lyrics', 'ChordPro', 'Sound', 'Brief']);
    expect(copyLabel('prompt')).toBe('Copy prompt');
    expect(shareLabel('brief')).toBe('Share brief');
    expect(copiedMessage('prompt')).toBe('Sound prompt copied');
    expect(copiedMessage('brief')).toBe('Sound brief copied');
    expect(exportSubtitle('prompt')).toBe('One line for the Sound box of a music app');
  });
});

describe('exportParts', () => {
  it('splits Lyrics and ChordPro by song section, in play order', () => {
    const s = song();
    expect(exportParts(s, 'lyrics')).toEqual([
      { label: 'Verse 1', text: '[Verse 1]\nFirst line\nSecond line' },
      { label: 'Chorus', text: '[Chorus]\nSing it' },
      { label: 'Chorus', text: '[Chorus]\nSing it' },
    ]);
    expect(exportParts(s, 'chordpro').map((p) => p.label)).toEqual(['Verse 1', 'Chorus', 'Chorus']);
  });

  it('gives the Sound prompt as one part, and each Brief setting as its value', () => {
    const s = { ...song(), key: 'G major', bpm: 96 };
    expect(exportParts(s, 'prompt')).toEqual([{ label: 'Sound prompt', text: soundPrompt(s) }]);
    const brief = exportParts(s, 'brief');
    expect(brief.map((p) => p.label)).toEqual(['Song', 'Vocals', 'Tempo', 'Key', 'Structure', 'Prompt']);
    expect(brief.find((p) => p.label === 'Tempo')!.text).toBe('96 bpm');
    expect(brief.find((p) => p.label === 'Prompt')!.text).toBe(soundPrompt(s));
  });

  it('is empty when the song has no words', () => {
    expect(exportParts(createSong(0, counter()), 'brief')).toEqual([]);
  });

  it('says which part was copied', () => {
    expect(partCopied({ label: 'Chorus', text: 'x' })).toBe('Chorus copied');
  });
});
