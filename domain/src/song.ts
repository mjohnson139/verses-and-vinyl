/**
 * Songs and sections: making them, adding sections, and applying line edits
 * inside a section. Ported from prototype/index.html: `newSong`, `isBlank`,
 * `addSection`, `repeatChorus`, `withLines`, `withLine`, and the song-level
 * halves of `onText` and `onKey`.
 *
 * Edits return a new song and never stamp `updatedAt`. The caller does that
 * once per committed change, with `touch`.
 */
import { isBlankLine, joinLines, setLineText, splitLine } from './anchors';
import { hasPlayerText } from './bands';
import { newId } from './ids';
import type { ID, IdFactory, LyricLine, Section, SectionKind, Song } from './types';

/** The schema version written into every song. Bump it with a migration. */
export const SCHEMA_VERSION = 1;

/** Shown wherever a song has no title (library, delete toast, ChordPro). */
export const UNTITLED = 'Untitled song';

const KIND_LABEL: Record<SectionKind, string> = {
  verse: 'Verse',
  chorus: 'Chorus',
  bridge: 'Bridge',
  intro: 'Intro',
  outro: 'Outro',
  custom: 'Section',
};

export function emptyLine(makeId: IdFactory = newId): LyricLine {
  return { id: makeId(), text: '', chords: [] };
}

/** A new song: no title, one "Verse 1" with one empty line. */
export function createSong(now: number, makeId: IdFactory = newId): Song {
  const section: Section = { id: makeId(), kind: 'verse', name: 'Verse 1', lines: [emptyLine(makeId)] };
  return {
    id: makeId(),
    title: '',
    sections: { [section.id]: section },
    arrangement: [{ id: makeId(), sectionId: section.id }],
    key: '',
    bpm: null,
    updatedAt: now,
    schemaVersion: SCHEMA_VERSION,
  };
}

/** Stamps a committed change. */
export function touch(song: Song, now: number): Song {
  return { ...song, updatedAt: now };
}

/** The title to show: the trimmed title, or "Untitled song". */
export function displayTitle(song: Pick<Song, 'title'>): string {
  return song.title.trim() || UNTITLED;
}

/**
 * A song nobody has written anything in: no title, no sound text, no band or
 * player, and every line in the arrangement blank, with no bar map. Blank songs left untouched are thrown away
 * when the songwriter leaves them.
 */
export function isBlankSong(song: Song): boolean {
  return (
    !song.title.trim() &&
    !(song.sound ?? '').trim() &&
    !song.bandId &&
    !song.players?.some(hasPlayerText) &&
    song.arrangement.every((o) => {
      const section = song.sections[o.sectionId];
      return !section?.bars?.length && (section?.lines ?? []).every(isBlankLine);
    })
  );
}

/** How many times a section is played: more than one means it is linked. */
export function occurrenceCount(song: Song, sectionId: ID): number {
  return song.arrangement.filter((o) => o.sectionId === sectionId).length;
}

/**
 * The default name for a new section of a kind: verses count up from
 * "Verse 1"; other kinds start bare ("Chorus") and count from 2. Sections no
 * longer in the arrangement still count, so names never repeat after a delete.
 */
export function nextSectionName(song: Song, kind: SectionKind): string {
  const n = Object.values(song.sections).filter((s) => s.kind === kind).length;
  const label = KIND_LABEL[kind];
  if (kind === 'verse') return `${label} ${n + 1}`;
  return n ? `${label} ${n + 1}` : label;
}

/** Adds a new section with one empty line at the end of the song. */
export function addSection(song: Song, kind: SectionKind, makeId: IdFactory = newId, name?: string): { song: Song; occurrenceId: ID; lineId: ID } {
  const line = emptyLine(makeId);
  const section: Section = { id: makeId(), kind, name: name?.trim() || nextSectionName(song, kind), lines: [line] };
  const occurrenceId = makeId();
  return {
    song: {
      ...song,
      sections: { ...song.sections, [section.id]: section },
      arrangement: [...song.arrangement, { id: occurrenceId, sectionId: section.id }],
    },
    occurrenceId,
    lineId: line.id,
  };
}

/**
 * Repeat chorus: plays the first chorus again at the end, linked to it
 * ("Chorus repeated. It stays linked."). With no chorus yet, adds a new one.
 */
export function repeatChorus(song: Song, makeId: IdFactory = newId): { song: Song; occurrenceId: ID; linked: boolean } {
  const first = song.arrangement.find((o) => song.sections[o.sectionId]?.kind === 'chorus');
  if (!first) {
    const added = addSection(song, 'chorus', makeId);
    return { song: added.song, occurrenceId: added.occurrenceId, linked: false };
  }
  const occurrenceId = makeId();
  return { song: { ...song, arrangement: [...song.arrangement, { id: occurrenceId, sectionId: first.sectionId }] }, occurrenceId, linked: true };
}

/** Replaces a section's lines. Unknown section ids leave the song as it is. */
export function updateLines(song: Song, sectionId: ID, fn: (lines: LyricLine[]) => LyricLine[]): Song {
  if (!Object.hasOwn(song.sections, sectionId)) return song;
  const section = song.sections[sectionId]!;
  return { ...song, sections: { ...song.sections, [sectionId]: { ...section, lines: fn(section.lines) } } };
}

/** The longest section name kept, in code points. */
export const SECTION_NAME_MAX = 40;

/** Renames a section: trimmed, cut to 40 code points. An empty name, an unknown section or no change leaves the song as it is. */
export function renameSection(song: Song, sectionId: ID, name: string): Song {
  const section = Object.hasOwn(song.sections, sectionId) ? song.sections[sectionId] : undefined;
  const clean = Array.from(name.trim()).slice(0, SECTION_NAME_MAX).join('').trim();
  if (!section || !clean || clean === section.name) return song;
  return { ...song, sections: { ...song.sections, [sectionId]: { ...section, name: clean } } };
}

/**
 * Adds a line to a section: after `afterLineId`, or at the end when it is
 * undefined. Text with line breaks makes several lines. Returns the id of the
 * last new line, or null when the section or the line is missing.
 */
export function addLine(song: Song, sectionId: ID, afterLineId: ID | undefined, text = '', makeId: IdFactory = newId): { song: Song; lineId: ID } | null {
  if (!Object.hasOwn(song.sections, sectionId)) return null;
  const lines = song.sections[sectionId]!.lines;
  const i = afterLineId === undefined ? lines.length - 1 : lines.findIndex((l) => l.id === afterLineId);
  if (afterLineId !== undefined && i < 0) return null;
  const line = emptyLine(makeId);
  const inserted = updateLines(song, sectionId, (ls) => [...ls.slice(0, i + 1), line, ...ls.slice(i + 1)]);
  const edited = text ? editLineText(inserted, sectionId, line.id, text, makeId) : { song: inserted, lastLineId: line.id };
  return { song: edited.song, lineId: edited.lastLineId };
}

/** Replaces one line with zero or more lines. */
function replaceLine(song: Song, sectionId: ID, lineId: ID, fn: (line: LyricLine) => LyricLine[]): Song {
  return updateLines(song, sectionId, (lines) => lines.flatMap((l) => (l.id === lineId ? fn(l) : [l])));
}

/** Applies one line-level change (place, nudge, swap, remove a chord). */
export function updateLine(song: Song, sectionId: ID, lineId: ID, fn: (line: LyricLine) => LyricLine): Song {
  return replaceLine(song, sectionId, lineId, (l) => [fn(l)]);
}

/**
 * Typing or pasting into a line. Pasting several lines splits them into
 * separate lyric lines, each keeping its chords (`setLineText`). Returns the
 * id of the last line so the editor can put the cursor there.
 */
export function editLineText(song: Song, sectionId: ID, lineId: ID, text: string, makeId: IdFactory = newId): { song: Song; lastLineId: ID } {
  let lastLineId = lineId;
  const next = replaceLine(song, sectionId, lineId, (l) => {
    const parts = setLineText(l, text, makeId);
    lastLineId = parts[parts.length - 1]?.id ?? lineId;
    return parts;
  });
  return { song: next, lastLineId };
}

/** Enter in a line: splits it at the cursor. Returns the new line's id. */
export function splitLineAt(song: Song, sectionId: ID, lineId: ID, at: number, makeId: IdFactory = newId): { song: Song; newLineId: ID | null } {
  let newLineId: ID | null = null;
  const next = replaceLine(song, sectionId, lineId, (l) => {
    const pair = splitLine(l, at, makeId);
    newLineId = pair[1].id;
    return pair;
  });
  return { song: next, newLineId };
}

/**
 * Backspace at the start of a line: joins it onto the line before. The first
 * line of a section has nothing to join and is left alone. Returns the
 * joined line's id and the cursor position (the first line's old length).
 */
export function joinWithPrevious(song: Song, sectionId: ID, lineId: ID): { song: Song; lineId: ID; cursor: number } | null {
  const lines = song.sections[sectionId]?.lines ?? [];
  const i = lines.findIndex((l) => l.id === lineId);
  const prev = lines[i - 1];
  const cur = lines[i];
  if (i < 1 || !prev || !cur) return null;
  const joined = joinLines(prev, cur);
  return {
    song: updateLines(song, sectionId, (ls) => [...ls.slice(0, i - 1), joined, ...ls.slice(i + 1)]),
    lineId: joined.id,
    cursor: prev.text.length,
  };
}

/** The text cut to `max` UTF-16 units, never through the middle of an emoji (a surrogate pair). */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text;
  const code = text.charCodeAt(max - 1);
  return text.slice(0, code >= 0xd800 && code <= 0xdbff ? max - 1 : max);
}

/**
 * What a row in My Songs says under the title (prototype `libHTML`): the first
 * line with words, in play order, and how many parts and chords the song has.
 */
export interface SongSummary {
  firstLine: string;
  parts: number;
  chords: number;
}
export function songSummary(song: Song): SongSummary {
  let firstLine = '';
  let chords = 0;
  for (const o of song.arrangement) {
    const section = song.sections[o.sectionId];
    if (!section) continue;
    for (const l of section.lines) {
      if (!firstLine && l.text.trim()) firstLine = l.text.trim();
      chords += l.chords.length;
    }
  }
  return { firstLine: cutText(firstLine, 120), parts: song.arrangement.length, chords };
}

/** '3 parts · 5 chords' (prototype `libHTML` meta, without the time). */
export function summaryText(s: Pick<SongSummary, 'parts' | 'chords'>): string {
  return `${s.parts} ${s.parts === 1 ? 'part' : 'parts'} · ${s.chords} ${s.chords === 1 ? 'chord' : 'chords'}`;
}
