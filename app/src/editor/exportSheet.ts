import { SUNO_LYRICS_MAX, leadSheet, songWithBand, soundBrief, soundPrompt, sunoShareText, sunoText, toChordPro, toLyrics } from '@verses-and-vinyl/domain';
import type { Band, Song } from '@verses-and-vinyl/domain';

/** Ported from prototype `exportHTML` and `exportText`: Lyrics, ChordPro, the Sound prompt and the Sound brief. */
export type ExportFormat = 'lyrics' | 'chordpro' | 'suno' | 'prompt' | 'brief';

export const EXPORT_FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'lyrics', label: 'Lyrics' },
  { format: 'chordpro', label: 'ChordPro' },
  { format: 'suno', label: 'Suno' },
  { format: 'prompt', label: 'Sound' },
  { format: 'brief', label: 'Brief' },
];

export const EMPTY_EXPORT = 'Nothing to export yet. Write a line first.';
export const NOTHING_TO_COPY = 'Nothing to copy yet';
export const COPY_FAILED = "Couldn't copy here. Use Share instead";
export const PRINT_FAILED = "Couldn't print here. Use Share instead";
export const SHARE_FAILED = "Couldn't share here. Use Copy instead";

/** ChordPro always has a title line, so a song is empty when it has no lyric text. */
export function hasWords(song: Song): boolean {
  return toLyrics(song) !== '';
}

/** A lead sheet can hold bar maps with no words, such as an instrumental. */
export function hasLeadSheet(song: Song): boolean {
  return leadSheet(song).sections.length > 0;
}

/** The text to share or copy; '' when there is nothing to export, so the placeholder shows. */
export function exportText(song: Song, format: ExportFormat, bands: readonly Band[] = []): string {
  if (!hasWords(song)) return '';
  if (format === 'prompt') return soundPrompt(songWithBand(song, bands));
  if (format === 'brief') return soundBrief(songWithBand(song, bands));
  if (format === 'suno') return sunoShareText(songWithBand(song, bands));
  return format === 'chordpro' ? toChordPro(songWithBand(song, bands)) : toLyrics(song);
}

/** Shown when the lyrics are longer than Suno's box, or ''. */
export const sunoTooLong = (lyrics: string): string =>
  lyrics.length > SUNO_LYRICS_MAX ? `Suno takes ${SUNO_LYRICS_MAX} characters. These lyrics have ${lyrics.length}.` : '';

/** One text for each box of Suno's custom mode, in the order Suno shows them. */
export function sunoBoxes(song: Song, bands: readonly Band[] = []): { box: 'lyrics' | 'style' | 'title'; label: string; text: string }[] {
  const t = sunoText(songWithBand(song, bands));
  return [
    { box: 'lyrics', label: 'Lyrics', text: t.lyrics },
    { box: 'style', label: 'Styles', text: t.style },
    { box: 'title', label: 'Title', text: t.title },
  ];
}

const SUBTITLE: Record<ExportFormat, string> = {
  lyrics: 'Lyrics with [section] tags, ready to paste',
  chordpro: 'Chords inline in [brackets], for chord apps',
  suno: 'One text for each box in Suno. Chords stay here',
  prompt: 'One line for the Sound box of a music app',
  brief: 'Every sound setting spelled out, for agents and other tools',
};

export function exportSubtitle(format: ExportFormat): string {
  return SUBTITLE[format];
}

const NAME: Record<ExportFormat, string> = { lyrics: 'lyrics', chordpro: 'ChordPro', suno: 'for Suno', prompt: 'prompt', brief: 'brief' };

export function copyLabel(format: ExportFormat): string {
  return `Copy ${NAME[format]}`;
}

const COPIED: Record<ExportFormat, string> = {
  lyrics: 'Copied. Paste it into Compose',
  chordpro: 'ChordPro copied',
  suno: 'Copied. Paste it into Suno',
  prompt: 'Sound prompt copied',
  brief: 'Sound brief copied',
};

export function copiedMessage(format: ExportFormat): string {
  return COPIED[format];
}
