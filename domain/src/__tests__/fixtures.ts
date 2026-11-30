import type { ChordAnchor, IdFactory, LyricLine, Section, SectionKind, Song } from '../types';

/** Deterministic ids: `${prefix}1`, `${prefix}2`, … */
export function counter(prefix = 'id'): IdFactory {
  let n = 0;
  return () => `${prefix}${++n}`;
}

/** A line with chords placed on words: [symbol, word, extra offset into the word]. */
export function line(id: string, text: string, chords: [string, string?, number?][] = []): LyricLine {
  return {
    id,
    text,
    chords: chords.map(([symbol, word, k], i) => ({ id: `${id}c${i + 1}`, symbol, offset: word ? text.indexOf(word) + (k ?? 0) : 0 })),
  };
}

export function section(id: string, kind: SectionKind, name: string, lines: LyricLine[]): Section {
  return { id, kind, name, lines };
}

/** The chords of a line as `symbol@offset`, in offset order. */
export function at(chords: ChordAnchor[]): string[] {
  return chords
    .slice()
    .sort((a, b) => a.offset - b.offset)
    .map((c) => `${c.symbol}@${c.offset}`);
}

/**
 * The prototype's demo song, "Paper Planets" (prototype/index.html `makeDemo`),
 * with fixed ids: Verse 1, Chorus, Verse 2, Chorus (linked).
 */
export function paperPlanets(): Song {
  const v1 = section('v1', 'verse', 'Verse 1', [
    line('v1a', 'Streetlights hum like a radio song', [['G'], ['Em', 'radio']]),
    line('v1b', "I've been humming it all night long", [['C'], ['Am', 'humming', 3], ['D', 'night']]),
  ]);
  const ch = section('ch', 'chorus', 'Chorus', [
    line('cha', 'Paper planets on my ceiling', [['C'], ['G', 'planets'], ['D', 'ceiling']]),
    line('chb', 'Glow-in-the-dark kind of feeling', [['Em'], ['C', 'kind'], ['D', 'feeling']]),
    line('chc', "I'll keep spinning 'til the morning", [['C'], ['D', 'morning']]),
  ]);
  const v2 = section('v2', 'verse', 'Verse 2', [
    line('v2a', 'Notebook margins full of your name', [['G'], ['Em', 'full']]),
    line('v2b', 'Scribbled it out, still reads the same', [['C'], ['D', 'reads']]),
    line('v2c', ''),
  ]);
  return {
    id: 'demo',
    title: 'Paper Planets',
    sections: { v1, ch, v2 },
    arrangement: [
      { id: 'o1', sectionId: 'v1' },
      { id: 'o2', sectionId: 'ch' },
      { id: 'o3', sectionId: 'v2' },
      { id: 'o4', sectionId: 'ch' },
    ],
    key: 'G major',
    bpm: 92,
    updatedAt: 1,
    schemaVersion: 1,
  };
}
