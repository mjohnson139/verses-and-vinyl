/** Words and rules of "Add a song from text" (#263). Pure: no React, no file system. */
import { bpmTag, readSongText } from '@verses-and-vinyl/domain';
import type { IdFactory, ReadSong, SongTextInput } from '@verses-and-vinyl/domain';

export const IMPORT_COPY = {
  title: 'Add a song from text',
  hint: 'Paste a song from Suno, a ChordPro chart, or plain lyrics.',
  text: 'Lyrics or chart',
  textPlaceholder: '[Verse 1]\nYour words here…',
  songTitle: 'Title',
  songTitlePlaceholder: 'Optional',
  sound: 'Style or sound prompt',
  soundPlaceholder: 'Optional. Paste Suno’s Styles here.',
  add: 'Add song',
  failed: 'Couldn’t add that song. Try again',
} as const;

const FORMAT: Record<ReadSong['format'], string> = { chordpro: 'ChordPro', tags: 'Lyrics with parts', lyrics: 'Lyrics' };
const SKIPPED: Record<string, string> = { tab: 'guitar tab', abc: 'ABC notation', ly: 'LilyPond notation', svg: 'a picture', textblock: 'a text block', grid: 'a grid the app can’t read', parts: 'parts after the first 100', text: 'text past the limit', notes: 'the end of a long note', credits: 'the end of a long credit', style: 'part of the style text' };
/** 'guitar tab, the end of a long note' */
export const skippedText = (skipped: readonly string[]): string => skipped.map((s) => SKIPPED[s] ?? s).join(', ');

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export interface ImportPreview {
  /** 'ChordPro · 5 parts · 42 chords · G major · 110 bpm · Capo 3' */
  summary: string;
  /** 'Intro → Verse 1 → Chorus' */
  parts: string;
  /** What the reader left out, or ''. */
  skipped: string;
}

/** What the sheet shows before the song is added. null while there is nothing to add. */
export function importPreview(input: SongTextInput, makeId?: IdFactory): ImportPreview | null {
  if (!input.text.trim()) return null;
  const { song, format, skipped } = readSongText(input, 0, makeId);
  const played = song.arrangement.map((o) => song.sections[o.sectionId]!);
  const chords = Object.values(song.sections).reduce((n, s) => n + s.lines.reduce((m, l) => m + l.chords.length, 0), 0);
  const bars = Object.values(song.sections).filter((s) => s.bars?.length).length;
  return {
    summary: [
      FORMAT[format],
      plural(played.length, 'part'),
      chords ? plural(chords, 'chord') : '',
      bars ? plural(bars, 'bar map') : '',
      song.key ?? '',
      bpmTag(song),
      song.capo ? `Capo ${song.capo}` : '',
      song.meter ?? '',
    ].filter(Boolean).join(' · '),
    parts: played.map((s) => s.name).join(' → '),
    skipped: skipped.length ? `Left out: ${skippedText(skipped)}` : '',
  };
}

const CHART_FILE = /\.(cho|crd|chopro|chordpro|chord|pro)$/i;
const TEXT_FILE = /\.txt$/i;

/** A file "Bring songs back in" reads as song text. In a zip only chart files count: a text file there can be a note. */
export function isSongTextFile(name: string, inZip = false): boolean {
  return CHART_FILE.test(name) || (!inZip && TEXT_FILE.test(name));
}

/** The title a file gives a song that has none: its name with no folder and no ending. */
export function titleFromFile(name: string): string {
  return (name.split('/').pop() ?? '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
}
