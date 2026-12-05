import { toChordPro, toLyrics } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';

/** Ported from prototype `exportHTML` and `exportText`: only the Lyrics and ChordPro formats. */
export type ExportFormat = 'lyrics' | 'chordpro';

export const EXPORT_FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'lyrics', label: 'Lyrics' },
  { format: 'chordpro', label: 'ChordPro' },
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

/** The text to share or copy; '' when there is nothing to export, so the placeholder shows. */
export function exportText(song: Song, format: ExportFormat): string {
  if (!hasWords(song)) return '';
  return format === 'chordpro' ? toChordPro(song) : toLyrics(song);
}

export function exportSubtitle(format: ExportFormat): string {
  return format === 'chordpro' ? 'Chords inline in [brackets], for chord apps' : 'Lyrics with [section] tags, ready to paste';
}

export function copyLabel(format: ExportFormat): string {
  return format === 'chordpro' ? 'Copy ChordPro' : 'Copy lyrics';
}

export function copiedMessage(format: ExportFormat): string {
  return format === 'chordpro' ? 'ChordPro copied' : 'Copied. Paste it into Compose';
}
