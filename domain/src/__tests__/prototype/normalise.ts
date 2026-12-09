/**
 * Puts a song from the prototype or from the domain into one comparable shape.
 * Ids that the input song did not have (new lines, sections and chords) differ
 * by design, so they become `new<n>`; everything else is kept.
 */
import type { Song } from '../../types';

type ShapeSection = { kind: string; name: string; lines: { id: string; text: string; chords: string[] }[] };

/** Every song field except `updatedAt` (stamped by the caller), with ids renamed. */
export type Shape = Omit<Song, 'updatedAt' | 'sections' | 'arrangement'> & {
  sections: Record<string, ShapeSection>;
  arrangement: { occ: string; section: string }[];
};

/**
 * The `one-chord-per-letter` allowed difference: of chords on one letter, the
 * last in line order stays. Expects chords sorted by offset, as the caller sorts them.
 */
function lastPerLetter<T extends { offset: number }>(chords: T[]): T[] {
  const last = new Map<number, number>();
  chords.forEach((c, i) => last.set(c.offset, i));
  return chords.filter((c, i) => last.get(c.offset) === i);
}

/** Functions the `one-chord-per-letter` decision covers: typing, paste and join. */
export type EditKind = 'typing' | 'paste' | 'join' | 'split' | 'makeUnique' | 'arrange';
const ONE_PER_LETTER_DECIDED: readonly EditKind[] = ['typing', 'paste', 'join'];

function snapToCharacter(text: string, offset: number): number {
  const inside = offset > 0 && offset < text.length && /[\udc00-\udfff]/.test(text[offset] as string) && /[\ud800-\udbff]/.test(text[offset - 1] as string);
  return inside ? offset - 1 : offset;
}

export function shapeOf(song: Song, known: Set<string>, side: 'prototype' | 'domain', kind: EditKind, snapInsidePairs = false): Shape {
  const fresh = new Map<string, string>();
  const name = (id: string) => {
    if (known.has(id)) return id;
    if (!fresh.has(id)) fresh.set(id, `new${fresh.size}`);
    return fresh.get(id) as string;
  };
  const dedupe = side === 'prototype' && ONE_PER_LETTER_DECIDED.includes(kind);
  const sections: Shape['sections'] = {};
  for (const [key, sec] of Object.entries(song.sections)) {
    if (key !== sec.id) throw new Error(`sections key ${key} is not its section id ${sec.id}`);
    sections[name(sec.id)] = {
      kind: sec.kind,
      name: sec.name,
      lines: sec.lines.map((l) => {
        // The `snap-inside-surrogate-pair` difference, only when asked: a prototype chord inside an emoji
        // moves to the start of that emoji, where the domain keeps it. Nothing else is touched.
        const placed = snapInsidePairs && side === 'prototype' ? l.chords.map((c) => ({ ...c, offset: snapToCharacter(l.text, c.offset) })) : l.chords;
        const chords = placed.slice().sort((a, b) => a.offset - b.offset);
        // Outside the decided cases, no two chords may share a letter.
        if (!dedupe && new Set(chords.map((c) => c.offset)).size !== chords.length) {
          throw new Error(`two chords on one letter after ${kind} (${side})`);
        }
        return {
          id: name(l.id),
          text: l.text,
          chords: (dedupe ? lastPerLetter(chords) : chords).map((c) => `${c.symbol}@${c.offset}`),
        };
      }),
    };
  }
  const rest: Partial<Song> = { ...song };
  delete rest.updatedAt;
  return {
    ...(rest as Omit<Song, 'updatedAt' | 'sections' | 'arrangement'>),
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
