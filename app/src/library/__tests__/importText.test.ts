import { describe, expect, it } from 'vitest';
import { importPreview, isSongTextFile, titleFromFile } from '../importText';

describe('importPreview', () => {
  it('shows nothing for a blank box', () => {
    expect(importPreview({ text: ' \n ' })).toBeNull();
  });

  it('says what a Suno song holds', () => {
    const p = importPreview({ text: '[Intro]\n\n[Verse 1]\none\ntwo\n\n[Chorus]\nthree', sound: 'folk, 104 BPM' })!;
    expect(p.summary).toContain('Lyrics with parts · 3 parts');
    expect(p.summary).toContain('104 bpm');
    expect(p.parts).toBe('Intro → Verse 1 → Chorus');
    expect(p.skipped).toBe('');
  });

  it('says what a chart holds and what it left out', () => {
    const p = importPreview({ text: '{key: G}\n{capo: 3}\n{time: 6/8}\n[G]one [C]two\n{start_of_tab}\ne|--0--|\n{end_of_tab}' })!;
    expect(p.summary).toBe('ChordPro · 1 part · 2 chords · G major · Capo 3 · 6/8');
    expect(p.skipped).toBe('Left out: guitar tab');
  });
});

describe('song text files', () => {
  it('knows chart files, and text files only outside a zip', () => {
    for (const n of ['a.cho', 'b.CRD', 'c.chopro', 'd.chordpro', 'e.pro']) expect([isSongTextFile(n), isSongTextFile(n, true)]).toEqual([true, true]);
    expect([isSongTextFile('a.txt'), isSongTextFile('a.txt', true)]).toEqual([true, false]);
    expect(isSongTextFile('a.json')).toBe(false);
  });

  it('makes a title from a file name', () => {
    expect(titleFromFile('sets/My_Song.v2.cho')).toBe('My Song.v2');
  });
});
