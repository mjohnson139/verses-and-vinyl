/** Words and rules of the bar map sheet (#264). Pure: no React. */
import { barsToText, beatsPerBar, hasBars, parseBars, parseTime } from '@verses-and-vinyl/domain';
import type { ID, Section, Song } from '@verses-and-vinyl/domain';

export const CHART_COPY = {
  bars: 'Bars',
  barsHint: 'One row on each line. Put beats in brackets. Add x2 to repeat a row.',
  barsPlaceholder: '| G | C(2) D(2) |',
  start: 'Starts at',
  startPlaceholder: '1:03',
  note: 'Playing note',
  notePlaceholder: 'Keep the pulse',
  badTime: 'Write a time like 1:03.',
} as const;

/** The place the sheet is for: one part of the play order, and its section. */
export function chartAt(song: Song, occurrenceId: ID | null): { section: Section; startsAt?: number } | null {
  const occ = song.arrangement.find((o) => o.id === occurrenceId);
  const section = occ && song.sections[occ.sectionId];
  return section ? { section, startsAt: occ.startsAt } : null;
}

/** The line to show when the typed bars are not a bar map yet, or ''. */
export function barsProblem(text: string, meter?: string): string {
  const read = parseBars(text, beatsPerBar(meter));
  return read.ok ? '' : `Not saved yet: “${read.bad}” is not a row of chords.`;
}

/** The typed start time: seconds, null for an empty box, undefined when it is not a time. */
export function startFromText(text: string): number | null | undefined {
  return text.trim() ? (parseTime(text) ?? undefined) : null;
}

/** The chords of the bars show as chord tags only when no line of the part has chords: a part never shows its chords twice. */
export const showsBarChords = (section: Section): boolean => hasBars(section) && section.lines.every((l) => !l.chords.length);

/** The playing note shows in Chords mode, and in both modes over the chords of the bars. */
export const noteToShow = (section: Section, chordsMode: boolean): string => (chordsMode || showsBarChords(section) ? (section.playNote ?? '') : '');

/** A part with bars and no words or chords on lines, such as an instrumental break: the editor draws no empty lines in it. */
export const onlyBars = (section: Section): boolean => hasBars(section) && section.lines.every((l) => !l.text.trim() && !l.chords.length);

export const barsText = (section: Section): string => barsToText(section.bars);
