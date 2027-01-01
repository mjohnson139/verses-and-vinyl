import type { BarRow, ChordAnchor, IdFactory, LyricLine, Section, SectionKind, Song } from '../types';
import { parseBarRow } from '../chart';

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

function barRow(text: string, repeat?: number): BarRow {
  return parseBarRow(`| ${text} |${repeat ? ` x${repeat}` : ''}`)!;
}
/** '[G]words' as a lyric line. */
function chorded(id: string, text: string): LyricLine {
  const chords: ChordAnchor[] = [];
  let plain = '';
  for (const part of text.split(/(\[[^\]]+\])/)) {
    if (part.startsWith('[')) chords.push({ id: `${id}c${chords.length}`, symbol: part.slice(1, -1), offset: plain.length });
    else plain += part;
  }
  return { id, text: plain, chords };
}

/**
 * A full song with every chart field, the size and shape of the owner's example lead sheet (2027-01-01): nine
 * sections, bar maps with split beats, a capo, section times, play notes, and two sections with bars and no words. The words are invented, because the repo is public.
 */
export function harbourLights(): Song {
  const verse1 = ['[Cadd9]Salt on the window and rope in my hand', '[Em7]Counting the boats as they land', '[Cadd9]Somebody whistles a tune from the pier', '[Em7]Nobody knows that I am [D/F#]here'];
  const sections: [string, SectionKind, string, number, BarRow[], string, string[]][] = [
    ['open', 'intro', 'Guitar opening', 0.7, [barRow('Cadd9 | Cadd9 | Em7(2) D(2)'), barRow('Cadd9 | Cadd9')], 'First lyric at 0:12.1.', []],
    ['in', 'intro', 'Intro', 12.1, [barRow('Cadd9(2) D(2) | Em7 | D | Cadd9'), barRow('Cadd9')], '', ['[Cadd9]Morning is [D]late on the bay', '[Em7]Gulls have got [D]nothing to say', '[Cadd9]Tide takes the evening away']],
    ['v1', 'verse', 'Verse 1', 23.4, [barRow('Em7 | Em7(2) D/F#(2)'), barRow('Cadd9 | Cadd9(2) D(2)', 2), barRow('Em7 | Em7(2) D/F#(2)')], 'Play the full four-bar pattern two times. The first two bars have no voice; the voice enters at 0:28.', verse1],
    ['v2', 'verse', 'Verse 2', 45.5, [barRow('Cadd9 | Cadd9(3) D(1)'), barRow('Em7 | Em7(2) D/F#(2)'), barRow('Cadd9 | Cadd9(2) D(2) | Em7 | Em7')], 'The first D is one beat, then back to Em7.', ['[Cadd9]I never asked where you go', '[Cadd9]I [D]do [Em7]know the lamp in the window below', '[D/F#]It burns [Cadd9]low, it burns slow', '[Cadd9]Leaves [D]you a light in [Em7]the harbour']],
    ['ch', 'chorus', 'Chorus', 63, [barRow('Em7 | Em7(2) D/F#(2) | Cadd9 | Cadd9'), barRow('G | G | D/F# | D/F#')], '', ['[Em7]Follow the [D/F#]harbour lights [Cadd9]home to me', '[G]Slowly', '[D/F#]Every dark water leads back to [Em7]shore']],
    ['br', 'custom', 'Instrumental break', 80.4, [barRow('Em7 | Em7 | Cadd9 | Cadd9'), barRow('Em7 | Em7(2) D/F#(2) | Cadd9 | Cadd9'), barRow('Em7 | Em7 | Cadd9 | Cadd9'), barRow('G | D/F# | Cadd9 | Cadd9')], 'Keep the pulse when the rhythm gets thin.', []],
    ['bd', 'bridge', 'Bridge', 115, [barRow('Em7 | Em7(2) D/F#(2) | Cadd9 | Cadd9'), barRow('Em7 | D/F# | Cadd9 | Cadd9'), barRow('Em7 | D/F# | G | G')], '', ['[Cadd9]What if the [Em7]wind turned?', '[Em7]What if the [D/F#]rope [Cadd9]held?', '[Cadd9]What if I [Em7]stood there until it [D/F#]was [Cadd9]morning?', '[Cadd9]What if [Em7]I [D/F#]waited for [G]you']],
    ['fc', 'chorus', 'Final chorus', 140.5, [barRow('Em7 | Em7(2) D/F#(2) | Cadd9 | Cadd9'), barRow('G | G | D/F# | D/F#')], '', ['[G]I [Em7]follow the [D/F#]harbour lights [Cadd9]home to you', '[G]Slowly', '[D/F#]Every dark water leads back to shore']],
    ['out', 'outro', 'Outro', 157.5, [barRow('Em7 | Em7 | Cadd9 | Cadd9'), barRow('G | G | Cadd9 | Cadd9')], 'Final G at 2:55.2, let it ring to 2:57.', []],
  ];
  return {
    id: 'harbour', title: 'Harbour Lights', writer: 'A. Songwriter', key: 'G major', bpm: 110, meter: '4/4', capo: 3,
    playNote: 'Verse turnaround: Em7 6 beats, D/F# 2, Cadd9 6, D 2. Start at half speed (55 bpm).',
    copyright: '© 2027 A. Songwriter. All rights reserved.',
    sections: Object.fromEntries(sections.map(([id, kind, name, , bars, playNote, lines]) => [id, { id, kind, name, bars, playNote, lines: lines.map((t, i) => chorded(`${id}${i}`, t)) }])),
    arrangement: sections.map(([id, , , startsAt]) => ({ id: `o-${id}`, sectionId: id, startsAt })),
    updatedAt: 1, schemaVersion: 1,
  };
}
