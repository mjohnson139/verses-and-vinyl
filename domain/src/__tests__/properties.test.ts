import { assert, nat, pre, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeUnique } from '../arrange';
import { toChordPro } from '../export';
import { buildReview, applyChanges } from '../review';
import { joinWithPrevious, editLineText, splitLineAt } from '../song';
import { parseStoredSong } from '../stored';
import { snapshotOf } from '../versions';
import type { Song } from '../types';
import { songArb } from './arbitraries';
import { counter } from './fixtures';

/** Epic #67 rubric R3: an edit never loses a songwriter's words. */
const numRuns = 1000;

/** Songs with at least two lines in some section, to split and join. */
const lineRefs = (song: Song) =>
  Object.values(song.sections).flatMap((s) => s.lines.map((l, i) => ({ sectionId: s.id, line: l, index: i })));

describe('properties: no edit loses words', () => {
  it('store round trip: stringify then parse gives the same song', () => {
    assert(
      property(songArb, (song) => {
        const parsed = parseStoredSong(JSON.stringify(song), song.id);
        expect(parsed).toEqual({ ok: true, value: song, repaired: false });
      }),
      { numRuns },
    );
  });

  it('ChordPro keeps every lyric line, in order, and every chord', () => {
    assert(
      property(songArb, (song) => {
        const body = toChordPro(song)
          .split('\n')
          .filter((l) => !l.startsWith('{'));
        const marks = /\[([^\]]*)\]/g;
        const lyrics = body.map((l) => l.replace(marks, '').trimEnd()).filter((l) => l.trim());
        const symbols = body.flatMap((l) => [...l.matchAll(marks)].map((m) => m[1]));
        const played = song.arrangement.map((o) => song.sections[o.sectionId]!.lines);
        const expectedLyrics = played.flatMap((ls) => ls.filter((l) => l.text.trim()).map((l) => l.text.trimEnd()));
        const expectedSymbols = played.flatMap((ls) => ls.flatMap((l) => l.chords.map((c) => c.symbol)));
        expect(lyrics).toEqual(expectedLyrics);
        expect(symbols.slice().sort()).toEqual(expectedSymbols.slice().sort());
      }),
      { numRuns },
    );
  });

  it('Make Unique twice is the same as once', () => {
    assert(
      property(songArb, nat(), (song, pick) => {
        const occ = song.arrangement[pick % song.arrangement.length]!;
        const once = makeUnique(song, occ.id, counter('u'))!;
        const twice = makeUnique(once.song, occ.id, counter('v'))!;
        expect(twice.song).toEqual(once.song);
        // and it kept every word: the occurrence plays a copy with the same lines
        const before = song.sections[occ.sectionId]!.lines.map((l) => [l.text, l.chords.map((c) => [c.symbol, c.offset])]);
        const after = once.song.sections[once.song.arrangement.find((o) => o.id === occ.id)!.sectionId]!.lines.map((l) => [l.text, l.chords.map((c) => [c.symbol, c.offset])]);
        expect(after).toEqual(before);
      }),
      { numRuns },
    );
  });

  it('review merge: applying all changes twice is the same as once', () => {
    assert(
      property(songArb, songArb, (base, other, ) => {
        const snap = snapshotOf({ ...other, sections: other.sections });
        const once = applyChanges(base, buildReview(base, snap), () => true, counter('a'));
        const twice = applyChanges(once, buildReview(once, snap), () => true, counter('b'));
        expect(strip(twice)).toEqual(strip(once));
      }),
      { numRuns },
    );
  });

  it('split then join at the same point restores text and chords', () => {
    assert(
      property(songArb, nat(), nat(), (song, pick, at) => {
        const refs = lineRefs(song);
        pre(refs.length > 0);
        const { sectionId, line } = refs[pick % refs.length]!;
        const split = splitLineAt(song, sectionId, line.id, at % (line.text.length + 1), counter('n'));
        const joined = joinWithPrevious(split.song, sectionId, split.newLineId!)!;
        expect(joined.song).toEqual(song);
      }),
      { numRuns },
    );
  });

  it('editing a line to the same text changes nothing', () => {
    assert(
      property(songArb, nat(), (song, pick) => {
        const refs = lineRefs(song);
        pre(refs.length > 0);
        const { sectionId, line } = refs[pick % refs.length]!;
        expect(editLineText(song, sectionId, line.id, line.text, counter('n')).song).toEqual(song);
      }),
      { numRuns },
    );
  });
});

/** Ids are new on every merge; compare the words and chords, section by section in play order. */
function strip(song: Song) {
  return {
    title: song.title,
    play: song.arrangement.map((o) => {
      const s = song.sections[o.sectionId]!;
      return { kind: s.kind, name: s.name, lines: s.lines.map((l) => ({ text: l.text, chords: l.chords.map((c) => [c.symbol, c.offset]) })) };
    }),
  };
}
