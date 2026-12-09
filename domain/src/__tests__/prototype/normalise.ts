/**
 * Puts a song from the prototype or from the domain into one comparable shape.
 * Ids that the input song did not have (new lines, sections and chords) differ
 * by design, so they become `new<n>`; everything else is kept.
 */
import type { Song } from '../../types';

export interface Shape {
  title: string;
  key: string | undefined;
  bpm: number | null | undefined;
  sections: Record<string, { kind: string; name: string; lines: { id: string; text: string; chords: string[] }[] }>;
  arrangement: { occ: string; section: string }[];
}

/** The `one-chord-per-letter` allowed difference: of chords on one letter, the last in line order stays. */
function lastPerLetter<T extends { offset: number }>(chords: T[]): T[] {
  const last = new Map<number, number>();
  chords.forEach((c, i) => last.set(c.offset, i));
  return chords.filter((c, i) => last.get(c.offset) === i);
}

export function shapeOf(song: Song, known: Set<string>, side: 'prototype' | 'domain'): Shape {
  const fresh = new Map<string, string>();
  const name = (id: string) => {
    if (known.has(id)) return id;
    if (!fresh.has(id)) fresh.set(id, `new${fresh.size}`);
    return fresh.get(id) as string;
  };
  const sections: Shape['sections'] = {};
  for (const sec of Object.values(song.sections)) {
    sections[name(sec.id)] = {
      kind: sec.kind,
      name: sec.name,
      lines: sec.lines.map((l) => {
        const chords = l.chords.slice().sort((a, b) => a.offset - b.offset);
        return {
          id: name(l.id),
          text: l.text,
          chords: (side === 'prototype' ? lastPerLetter(chords) : chords).map((c) => `${c.symbol}@${c.offset}`),
        };
      }),
    };
  }
  return {
    title: song.title,
    key: song.key,
    bpm: song.bpm,
    sections,
    arrangement: song.arrangement.map((o) => ({ occ: name(o.id), section: name(o.sectionId) })),
  };
}

/** Every id in a song: lines, sections, occurrences. Chord ids are never compared. */
export function knownIds(song: Song): Set<string> {
  const ids = new Set<string>();
  for (const sec of Object.values(song.sections)) {
    ids.add(sec.id);
    sec.lines.forEach((l) => ids.add(l.id));
  }
  song.arrangement.forEach((o) => ids.add(o.id));
  return ids;
}
