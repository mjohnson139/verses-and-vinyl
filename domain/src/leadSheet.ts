/**
 * What a lead sheet says: the song's key, tempo, meter and capo, its chords with fingerings, and each section in play
 * order with its start time, bar map, play note and lyric lines. `leadSheetHtml.ts` draws it.
 */
import { isBlankLine } from './anchors';
import { beatsPerBar, formatTime, soundingKey } from './chart';
import { chordShape } from './chordShapes';
import type { ChordShape } from './chordShapes';
import { bpmTag, parseKey } from './details';
import { displayTitle } from './song';
import { instrumentsUsed } from './sound';
import { transposeChord } from './transpose';
import type { BarRow, LyricLine, Song } from './types';

export interface LeadSheetChord {
  symbol: string;
  /** The chord that sounds with the capo on; '' without a capo. */
  concert: string;
  shape: ChordShape;
}
export interface LeadSheetSection {
  name: string;
  /** '1:03', or '' when the song has no time for it. */
  time: string;
  bars: BarRow[];
  note: string;
  lines: LyricLine[];
}
export interface LeadSheet {
  title: string;
  writer: string;
  copyright: string;
  /** Key, tempo, meter and capo, only those that the song has. */
  facts: { label: string; value: string }[];
  chords: LeadSheetChord[];
  /** How to read the sheet, for the parts that it has. */
  legend: string;
  note: string;
  sections: LeadSheetSection[];
  /** Instrument prompts of the song's players, then the Sound text. Empty when the song has none. */
  players: string[];
  sound: string;
}

const clean = (text: string | undefined) => (text ?? '').trim();

/** '2027 A. Songwriter' -> '© 2027 A. Songwriter'. A sign or the word that is there already stays. */
const withSign = (text: string) => (!text || /^(©|\(c\)|copyright\b)/i.test(text) ? text : `© ${text}`);

/** For a song with a saved band, pass `songWithBand(song, bands)`, so the sheet names the band's instruments. */
export function leadSheet(song: Song): LeadSheet {
  const capo = song.capo ?? 0;
  const concertKey = soundingKey(song);
  const shapesKey = parseKey(song.key);

  const sections: LeadSheetSection[] = [];
  const symbols = new Set<string>();
  for (const occurrence of song.arrangement) {
    const section = song.sections[occurrence.sectionId];
    if (!section) continue;
    const lines = section.lines.slice();
    while (lines.length && isBlankLine(lines[lines.length - 1]!)) lines.pop();
    const bars = section.bars ?? [];
    // A note or a start time alone is enough, as in `toChordPro`: 'Solo, 8 bars'.
    if (!lines.length && !bars.length && !clean(section.playNote) && occurrence.startsAt === undefined) continue;
    for (const row of bars) for (const bar of row.bars) for (const c of bar) symbols.add(c.symbol);
    for (const l of lines) for (const c of l.chords.slice().sort((a, b) => a.offset - b.offset)) symbols.add(c.symbol);
    sections.push({ name: section.name, time: occurrence.startsAt === undefined ? '' : formatTime(occurrence.startsAt), bars, note: clean(section.playNote), lines });
  }

  const chords = [...symbols].flatMap((symbol) => {
    const own = song.shapes && Object.hasOwn(song.shapes, symbol) ? song.shapes[symbol] : undefined;
    const shape = own ?? chordShape(symbol);
    return shape ? [{ symbol, concert: capo ? transposeChord(symbol, capo, concertKey) : '', shape }] : [];
  });

  const key = capo && shapesKey ? `${concertKey} (play in ${shapesKey.tonic}${shapesKey.mode === 'minor' ? 'm' : ''})` : concertKey;
  const facts = [
    { label: 'Key', value: key },
    { label: 'Tempo', value: bpmTag(song) },
    { label: 'Meter', value: clean(song.meter) },
    { label: 'Capo', value: capo ? String(capo) : '' },
  ].filter((f) => f.value);

  const beats = sections.some((s) => s.bars.some((r) => r.bars.some((b) => b.some((c) => c.beats))));
  const legend = [
    capo ? 'Play the chord shapes with the capo on. The small name is the chord that sounds.' : '',
    sections.some((s) => s.bars.length) ? `One bar is ${beatsPerBar(song.meter)} beats.` : '',
    beats ? 'A number in brackets is the beats for that chord.' : '',
  ].filter(Boolean).join(' ');

  return {
    title: displayTitle(song),
    writer: clean(song.writer),
    copyright: withSign(clean(song.copyright)),
    facts,
    chords,
    legend,
    note: clean(song.playNote),
    sections,
    players: instrumentsUsed(song),
    sound: clean(song.sound),
  };
}
