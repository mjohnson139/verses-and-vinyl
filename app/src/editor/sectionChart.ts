/** Words and rules of the bar map sheet (#264). Pure: no React. */
import { barBeats, barsToText, beatsPerBar, formatTime, hasBars, parseBars, parseTime } from '@verses-and-vinyl/domain';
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

/** '1:03 · Keep the pulse', the small line above a section's bar map. */
export function chartLine(section: Section, startsAt: number | undefined): string {
  return [startsAt === undefined ? '' : formatTime(startsAt), section.playNote ?? ''].filter(Boolean).join(' · ');
}

/** The bar map shows in Chords mode, and in both modes for a part with no words, which has nothing else to show. */
export function showsChart(section: Section, startsAt: number | undefined, chordsMode: boolean): boolean {
  const any = hasBars(section) || !!chartLine(section, startsAt);
  return any && (chordsMode || section.lines.every((l) => !l.text.trim()));
}

/** A part with bars and no words or chords on lines, such as an instrumental break: the editor draws no empty lines in it. */
export const onlyBars = (section: Section): boolean => hasBars(section) && section.lines.every((l) => !l.text.trim() && !l.chords.length);

export const barsText = (section: Section): string => barsToText(section.bars);

export interface BarCell {
  symbol: string;
  /** How many beats the chord lasts: its share of the width of the box. */
  beats: number;
}

/** The bar map as boxes: each bar with the beats of its chords. A bar with one chord lasts the full bar. */
export function barBoxes(section: Section, meter?: string): { bars: BarCell[][]; repeat?: number }[] {
  const perBar = beatsPerBar(meter);
  return (section.bars ?? []).map((row) => ({
    bars: row.bars.map((bar) => {
      const beats = barBeats(bar, perBar);
      return bar.map((c, i) => ({ symbol: c.symbol, beats: beats[i]! }));
    }),
    ...(row.repeat ? { repeat: row.repeat } : {}),
  }));
}

/** A box is a quarter of the line on a phone: three chords, or two long names such as Cadd9 and D/F#, need half. */
export const needsWideBox = (bar: BarCell[]): boolean => bar.length > 2 || (bar.length === 2 && bar[0]!.symbol.length + bar[1]!.symbol.length > 8);
