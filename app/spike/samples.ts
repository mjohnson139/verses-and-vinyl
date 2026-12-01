/**
 * Throwaway (#33 spike, removed by #34): the lines the comparison screen draws.
 * Chord offsets are UTF-16 offsets on a letter's first unit, found by text
 * search so they stay right if a line is edited here.
 */
import type { LyricLine } from '@verses-and-vinyl/domain';

function line(id: string, text: string, at: [string, string, number?][]): LyricLine {
  const chords = at.map(([symbol, find, extra = 0], i) => {
    const offset = find === '$' ? text.length : text.indexOf(find) + extra;
    if (offset < 0) throw new Error(`sample ${id}: "${find}" not found`);
    return { id: `${id}-${i}`, symbol, offset };
  });
  return { id, text, chords };
}

export const SAMPLES: { label: string; line: LyricLine }[] = [
  { label: 'Short', line: line('short', 'Hold me close', [['G', 'Hold'], ['D', 'close']]) },
  {
    label: 'Long, wraps three times or more on a phone',
    line: line('long', 'And I walked the whole night long through the quiet empty streets of a town that never knew my name', [
      ['C', 'And'],
      ['Am', 'whole'],
      ['F', 'through'],
      ['G', 'empty'],
      ['Em', 'never'],
      ['C', '$'],
    ]),
  },
  {
    label: 'Accents',
    line: line('accent', 'Café crème, señorita, über naïve déjà vu', [['A', 'é'], ['E', 'ñ'], ['F#m', 'ü'], ['D', 'ï']]),
  },
  {
    label: 'Emoji',
    line: line('emoji', 'I ❤️ you 🎸 under the 🌙 tonight', [['G', '❤️'], ['D', 'you', 2], ['Em', '🎸'], ['C', '🌙']]),
  },
  {
    label: 'One very long word',
    line: line('word', 'Supercalifragilisticexpialidocious-and-even-longer-wordsthatneverend', [['C', 'S'], ['G', 'Supercalifragilistic', 20], ['Am', 'Supercalifragilisticexpialidocious-and-ev', 41]]),
  },
  { label: 'Empty', line: line('empty', '', []) },
];

/** A 60-line song for timing: the samples over and over, with fresh ids. */
export function longSong(): LyricLine[] {
  const out: LyricLine[] = [];
  const pool = SAMPLES.filter((s) => s.line.text);
  for (let i = 0; i < 60; i++) {
    const src = pool[i % pool.length]!.line;
    out.push({ id: `l${i}`, text: src.text, chords: src.chords.map((c) => ({ ...c, id: `l${i}-${c.id}` })) });
  }
  return out;
}
