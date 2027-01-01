import { createSong, soundBrief, soundPrompt } from '@verses-and-vinyl/domain';
import type { IdFactory, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { typeText as typeLine } from '../lineEdit';
import { fromBar } from '../sections';
import { EXPORT_FORMATS, copiedMessage, copyLabel, exportSubtitle, exportText, sunoBoxes, hasWords } from '../exportSheet';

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

describe('exportText with a band (#214)', () => {
  it('puts the band players in the prompt and the brief', () => {
    const band = { id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo', name: 'Sam' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
    const s = { ...song(), bandId: 'b1', players: [{ instrument: 'cello' }] };
    for (const format of ['prompt', 'brief'] as const) {
      expect(exportText(s, format, [band])).toContain('banjo');
      expect(exportText(s, format, [band])).not.toMatch(/cello|Sam/);
      expect(exportText(s, format)).toContain('cello');
    }
  });
});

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
    expect(EXPORT_FORMATS.map((f) => f.label)).toEqual(['Lyrics', 'ChordPro', 'Suno', 'Sound', 'Brief']);
    expect(copyLabel('prompt')).toBe('Copy prompt');
    expect(copiedMessage('prompt')).toBe('Sound prompt copied');
    expect(copiedMessage('brief')).toBe('Sound brief copied');
    expect(exportSubtitle('prompt')).toBe('One line for the Sound box of a music app');
  });
});

describe('the Suno tab (#263)', () => {
  it('has one text for each box in Suno, with no chords and no id of ours', () => {
    const s = { ...song(), sound: 'warm folk, brushed drums' };
    const boxes = Object.fromEntries(sunoBoxes(s).map((b) => [b.box, b.text]));
    expect(boxes.title).toBe(s.title);
    expect(boxes.style).toContain('warm folk, brushed drums');
    expect(boxes.lyrics).toMatch(/^\[Verse 1\]\n/);
    expect(boxes.lyrics).not.toContain('[Am]');
    for (const b of Object.values(boxes)) expect(exportText(s, 'suno')).toContain(b);
  });

  it('is empty until the song has words', () => {
    expect(exportText(createSong(0, counter()), 'suno')).toBe('');
  });
});
