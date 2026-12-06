import { soundBrief, soundPrompt, toChordPro, toLyrics } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';

/** Ported from prototype `exportHTML` and `exportText`: Lyrics, ChordPro, the Sound prompt and the Sound brief. */
export type ExportFormat = 'lyrics' | 'chordpro' | 'prompt' | 'brief';

export const EXPORT_FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'lyrics', label: 'Lyrics' },
  { format: 'chordpro', label: 'ChordPro' },
  { format: 'prompt', label: 'Sound' },
  { format: 'brief', label: 'Brief' },
];

export const EMPTY_EXPORT = 'Nothing to export yet. Write a line first.';
export const NOTHING_TO_COPY = 'Nothing to copy yet';
export const COPY_FAILED = "Couldn't copy here. Use Share instead";
export const SHARE_FAILED = "Couldn't share here. Use Copy instead";

/** ChordPro always has a title line, so a song is empty when it has no lyric text. */
export function hasWords(song: Song): boolean {
  return toLyrics(song) !== '';
}

/** The text to share or copy; '' when there is nothing to export, so the placeholder shows. */
export function exportText(song: Song, format: ExportFormat): string {
  if (!hasWords(song)) return '';
  if (format === 'prompt') return soundPrompt(song);
  if (format === 'brief') return soundBrief(song);
  return format === 'chordpro' ? toChordPro(song) : toLyrics(song);
}

const SUBTITLE: Record<ExportFormat, string> = {
  lyrics: 'Lyrics with [section] tags, ready to paste',
  chordpro: 'Chords inline in [brackets], for chord apps',
  prompt: 'One line for the Sound box of a music app',
  brief: 'Every sound setting spelled out, for agents and other tools',
};

export function exportSubtitle(format: ExportFormat): string {
  return SUBTITLE[format];
}

const NAME: Record<ExportFormat, string> = { lyrics: 'lyrics', chordpro: 'ChordPro', prompt: 'prompt', brief: 'brief' };

export function copyLabel(format: ExportFormat): string {
  return `Copy ${NAME[format]}`;
}

/** On a phone or tablet the share sheet does the copying: it has Copy, and every app to paste into. */
export function shareLabel(format: ExportFormat): string {
  return `Share ${NAME[format]}`;
}

const COPIED: Record<ExportFormat, string> = {
  lyrics: 'Copied. Paste it into Compose',
  chordpro: 'ChordPro copied',
  prompt: 'Sound prompt copied',
  brief: 'Sound brief copied',
};

export function copiedMessage(format: ExportFormat): string {
  return COPIED[format];
}
