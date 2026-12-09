import { readFileSync } from 'node:fs';
import { join } from 'node:path';
/**
 * Differential tests (#75, rubric R3 of epic #67): generated inputs go through
 * the prototype's own code (`prototype/index.html`, loaded by
 * `prototype/loadPrototype.ts`) and through the `domain/` ports. The results
 * must match, except for the differences in `prototype/allowedDifferences.ts`.
 */
import { array, assert, constantFrom, nat, property, record } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { charBoundaries } from '../anchors';
import { deleteOccurrence, makeUnique, moveOccurrence } from '../arrange';
import { addSection, editLineText, joinWithPrevious, occurrenceCount, repeatChorus, splitLineAt } from '../song';
import type { Song } from '../types';
import { songArb, lyricText } from './arbitraries';
import { counter } from './fixtures';
import { ALLOWED_DIFFERENCES } from './prototype/allowedDifferences';
import { loadPrototype } from './prototype/loadPrototype';
import { knownIds, shapeOf } from './prototype/normalise';

const proto = loadPrototype();
const RUNS = { numRuns: 1000 };

/** Both sides, reduced to one shape, must be equal. */
function same(input: Song, fromPrototype: Song | null, fromDomain: Song | null) {
  if (fromPrototype === null || fromDomain === null) return expect(fromPrototype === null).toBe(fromDomain === null);
  const known = knownIds(input);
  expect(shapeOf(fromDomain, known, 'domain')).toEqual(shapeOf(fromPrototype, known, 'prototype'));
}

interface Pick {
  song: Song;
  sid: string;
  lid: string;
  index: number;
  occ: string;
}

/** A song and one of its lines, with an occurrence that plays the line's section. */
const pickLine = record({ song: songArb, s: nat(), l: nat() }).map(({ song, s, l }): Pick | null => {
  const sections = Object.values(song.sections).filter((sec) => sec.lines.length && song.arrangement.some((o) => o.sectionId === sec.id));
  const sec = sections[s % Math.max(1, sections.length)];
  const line = sec?.lines[l % Math.max(1, sec.lines.length)];
  if (!sec || !line) return null;
  const occ = song.arrangement.find((o) => o.sectionId === sec.id)?.id as string;
  return { song, sid: sec.id, lid: line.id, index: sec.lines.indexOf(line), occ };
});

const textOf = (p: Pick) => p.song.sections[p.sid]?.lines.find((l) => l.id === p.lid)?.text ?? '';

/** A cursor or selection edge: a code point boundary, as a text field gives. */
const boundary = (text: string, n: number) => charBoundaries(text)[n % charBoundaries(text).length] as number;

/** Text typed or pasted: letters, spaces, accents, emoji (surrogate pairs). */
const typed = lyricText;
const breaks = constantFrom('\n', '\r\n');
const pasted = array(typed, { minLength: 2, maxLength: 4 }).chain((parts) =>
  array(breaks, { minLength: parts.length - 1, maxLength: parts.length - 1 }).map((seps) => parts.reduce((acc, part, i) => acc + (seps[i - 1] ?? '') + part, '')),
);

describe('allowed differences are all recorded with a decision', () => {
  it('each entry links to docs/decisions.md', () => {
    const slug = (h: string) => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
    const decisions = readFileSync(join(__dirname, '../../../docs/decisions.md'), 'utf8');
    const anchors = decisions.split('\n').filter((l) => l.startsWith('### ')).map((l) => slug(l.slice(4)));
    for (const d of ALLOWED_DIFFERENCES) {
      expect(d.decision).toMatch(/^docs\/decisions\.md#/);
      expect(anchors).toContain(d.decision.split('#')[1]);
    }
  });
});

describe('prototype and domain agree', () => {
  it('chord offsets when typing: any substring replaced by any text', () => {
    assert(
      property(pickLine, nat(), nat(), typed, (p, a, b, insert) => {
        if (!p) return;
        const text = textOf(p);
        const [from, to] = [boundary(text, a), boundary(text, b)].sort((x, y) => x - y) as [number, number];
        const value = text.slice(0, from) + insert + text.slice(to);
        if (/[\r\n]/.test(value)) return;
        const viaDomain = editLineText(p.song, p.sid, p.lid, value, counter('d')).song;
        same(p.song, proto.onText(p.song, p.sid, p.lid, value), viaDomain);
      }),
      RUNS,
    );
  });

  it('paste of several lines', () => {
    assert(
      property(pickLine, nat(), nat(), pasted, (p, a, b, insert) => {
        if (!p) return;
        const text = textOf(p);
        const [from, to] = [boundary(text, a), boundary(text, b)].sort((x, y) => x - y) as [number, number];
        const value = text.slice(0, from) + insert + text.slice(to);
        const viaDomain = editLineText(p.song, p.sid, p.lid, value, counter('d')).song;
        same(p.song, proto.onText(p.song, p.sid, p.lid, value), viaDomain);
      }),
      RUNS,
    );
  });

  it('split: Enter at any cursor', () => {
    assert(
      property(pickLine, nat(), (p, c) => {
        if (!p) return;
        const at = boundary(textOf(p), c);
        const viaDomain = splitLineAt(p.song, p.sid, p.lid, at, counter('d')).song;
        same(p.song, proto.onKey(p.song, 'Enter', p.occ, p.sid, p.lid, at), viaDomain);
      }),
      RUNS,
    );
  });

  it('join: Backspace at the start of any line', () => {
    assert(
      property(pickLine, (p) => {
        if (!p) return;
        const viaDomain = joinWithPrevious(p.song, p.sid, p.lid)?.song ?? null;
        same(p.song, proto.onKey(p.song, 'Backspace', p.occ, p.sid, p.lid, 0), viaDomain);
      }),
      RUNS,
    );
  });

  it('Make Unique on any linked occurrence', () => {
    // The prototype offers Make unique only on a linked part (`docHTML`'s "Linked ×n" button).
    assert(
      property(songArb, nat(), (song, n) => {
        const linked = song.arrangement.filter((o) => occurrenceCount(song, o.sectionId) > 1);
        const occ = linked[n % Math.max(1, linked.length)];
        if (!occ) return;
        const viaDomain = makeUnique(song, occ.id, counter('d'))?.song ?? null;
        same(song, proto.makeUnique(song, occ.id), viaDomain);
      }),
      RUNS,
    );
  });

  it('arrange: move any part up or down', () => {
    assert(
      property(songArb, nat(), constantFrom(-1 as const, 1 as const), (song, n, d) => {
        const occ = song.arrangement[n % song.arrangement.length]?.id as string;
        // The prototype commits nothing at either end of the list: the song stays as it is.
        same(song, proto.moveOcc(song, occ, d) ?? song, moveOccurrence(song, occ, d));
      }),
      RUNS,
    );
  });

  it('arrange: delete any part', () => {
    assert(
      property(songArb, nat(), (song, n) => {
        const occ = song.arrangement[n % song.arrangement.length]?.id as string;
        same(song, proto.deleteOcc(song, occ), deleteOccurrence(song, occ)?.song ?? null);
      }),
      RUNS,
    );
  });

  it('add a verse, chorus or bridge; repeat the chorus', () => {
    assert(
      property(songArb, constantFrom('verse' as const, 'chorus' as const, 'bridge' as const), (song, kind) => {
        same(song, proto.addSection(song, kind), addSection(song, kind, counter('d')).song);
        same(song, proto.repeatChorus(song), repeatChorus(song, counter('d')).song);
      }),
      RUNS,
    );
  });
});
