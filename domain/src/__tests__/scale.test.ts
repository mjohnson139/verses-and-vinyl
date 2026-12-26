import { describe, expect, it } from 'vitest';
import { KEYS } from '../details';
import { keyboardNotes, scaleNotes } from '../scale';

// Written by hand from the standard key signatures, not made by the code under test: names, then the lowest note.
const TABLE: Record<string, [string, number]> = {
  'C major': ['C D E F G A B C', 60],
  'C# major': ['C# D# E# F# G# A# B# C#', 61],
  'D major': ['D E F# G A B C# D', 62],
  'Eb major': ['Eb F G Ab Bb C D Eb', 63],
  'E major': ['E F# G# A B C# D# E', 64],
  'F major': ['F G A Bb C D E F', 65],
  'F# major': ['F# G# A# B C# D# E# F#', 66],
  'G major': ['G A B C D E F# G', 55],
  'Ab major': ['Ab Bb C Db Eb F G Ab', 56],
  'A major': ['A B C# D E F# G# A', 57],
  'Bb major': ['Bb C D Eb F G A Bb', 58],
  'B major': ['B C# D# E F# G# A# B', 59],
  'C minor': ['C D Eb F G Ab Bb C', 60],
  'C# minor': ['C# D# E F# G# A B C#', 61],
  'D minor': ['D E F G A Bb C D', 62],
  'Eb minor': ['Eb F Gb Ab Bb Cb Db Eb', 63],
  'E minor': ['E F# G A B C D E', 64],
  'F minor': ['F G Ab Bb C Db Eb F', 65],
  'F# minor': ['F# G# A B C# D E F#', 66],
  'G minor': ['G A Bb C D Eb F G', 55],
  'Ab minor': ['Ab Bb Cb Db Eb Fb Gb Ab', 56],
  'A minor': ['A B C D E F G A', 57],
  'Bb minor': ['Bb C Db Eb F Gb Ab Bb', 58],
  'B minor': ['B C# D E F# G A B', 59],
};

describe('scaleNotes', () => {
  it('covers every key', () => expect(Object.keys(TABLE).sort()).toEqual([...KEYS].sort()));

  it.each(KEYS)('R1: %s has the right names and pitches', (key) => {
    const notes = scaleNotes(key)!;
    const [names, low] = TABLE[key]!;
    expect(notes.map((n) => n.name).join(' ')).toBe(names);
    const steps = key.endsWith('major') ? [0, 2, 4, 5, 7, 9, 11, 12] : [0, 2, 3, 5, 7, 8, 10, 12];
    expect(notes.map((n) => n.midi)).toEqual(steps.map((s) => low + s));
  });

  it('gives null with no key or an unknown key', () => {
    for (const key of [undefined, '', 'H major', 'C']) expect(scaleNotes(key)).toBeNull();
  });
});

describe('keyboardNotes', () => {
  it.each(KEYS)('R1: %s has every note of the octave once, 8 big and 5 between', (key) => {
    const { scale, between } = keyboardNotes(key)!;
    expect(between).toHaveLength(5);
    const all = [...scale, ...between].map((n) => n.midi).sort((a, b) => a - b);
    expect(all).toEqual(Array.from({ length: 13 }, (_, i) => scale[0]!.midi + i));
    for (const n of between) expect([scale[n.after]!.midi + 1, scale[n.after + 1]!.midi - 1]).toEqual([n.midi, n.midi]);
    // No two keys of one octave show the same name (the last big key is the first one again).
    expect(new Set([...scale.slice(1), ...between].map((n) => n.name)).size).toBe(12);
  });

  it('is a piano in C, and uses flats in a flat key', () => {
    expect(keyboardNotes('C major')!.between.map((n) => [n.name, n.after])).toEqual([['C#', 0], ['D#', 1], ['F#', 3], ['G#', 4], ['A#', 5]]);
    expect(keyboardNotes('F major')!.between.map((n) => n.name)).toEqual(['Gb', 'Ab', 'B', 'Db', 'Eb']);
    expect(keyboardNotes('')).toBeNull();
  });
});
