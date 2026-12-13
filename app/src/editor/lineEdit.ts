/**
 * The line editor's keys, as pure functions over the song (prototype:
 * `onText`, `onKey`). Each returns the next song and where the caret goes, so
 * the screen only moves focus. The editing rules themselves are the domain's
 * catalog's (`setLineText`, `splitLine`, `joinLine`), run through `runSongAction`.
 *
 * How the keys arrive differs by platform (see the line field component and
 * docs/solutions/ui-patterns/line-editor-keys-in-react-native.md); these
 * functions don't care which path delivered them.
 */
import { LINE_TEXT_MAX, tapStops } from '@verses-and-vinyl/domain';
import type { ID, IdFactory, Song } from '@verses-and-vinyl/domain';
import { runSongAction, tryRunSongAction } from '../store/actions';
import { stepKey } from './history';

/** The text cut to `limit` characters (code points, as the catalog counts them): a longer paste is shortened, not dropped. */
export function cutToLimit(text: string, limit: number): string {
  const chars = Array.from(text);
  return chars.length <= limit ? text : chars.slice(0, limit).join('');
}

/** Where to put the caret after an edit: a line and an offset in it. */
export interface Caret {
  lineId: ID;
  at: number;
}

export interface LineEdit {
  song: Song;
  /** `null`: leave the caret where the field has it. */
  caret: Caret | null;
  /** The undo step this edit belongs to: plain typing joins the run of typing in its line before it (`stepKey.typing(lineId)`); Enter, a join and a paste are steps of their own (null). */
  key: string | null;
}

export interface Selection {
  start: number;
  end: number;
}

const BREAK = /\r\n|\r|\n/g;

function lineText(song: Song, sectionId: ID, lineId: ID): string | undefined {
  return song.sections[sectionId]?.lines.find((l) => l.id === lineId)?.text;
}

/**
 * If `after` is `before` with exactly one line break inserted and nothing else
 * changed, the offset of that break; otherwise `null`. That is Enter typed
 * into the field on a path that didn't catch the key (a hardware keyboard,
 * Shift+Enter on the web), and it is handled as Enter, not as a paste.
 */
export function typedBreakAt(before: string, after: string): number | null {
  const breaks = [...after.matchAll(BREAK)];
  if (breaks.length !== 1) return null;
  const m = breaks[0]!;
  const at = m.index;
  return after.slice(0, at) + after.slice(at + m[0].length) === before ? at : null;
}

/** The catalog splits only where a tap can land; a caret inside a joined emoji or an accent splits before it. */
const snapToStop = (text: string, at: number): number => tapStops(text).filter((s) => s <= at).pop() ?? 0;

/** Enter at `at` (prototype `onKey`): split the line there; the caret goes to the start of the new line. */
export function enter(song: Song, sectionId: ID, lineId: ID, at: number, makeId?: IdFactory): LineEdit {
  const text = lineText(song, sectionId, lineId);
  if (text === undefined) return { song, caret: null, key: null };
  const next = runSongAction(song, 'splitLine', { sectionId, lineId, at: snapToStop(text, at) }, { makeId });
  const lines = next.sections[sectionId]?.lines ?? [];
  const added = next === song ? undefined : lines[lines.findIndex((l) => l.id === lineId) + 1];
  return { song: next, caret: added ? { lineId: added.id, at: 0 } : null, key: null };
}

/**
 * Backspace (prototype `onKey`): with the caret at the very start of a line
 * and nothing selected, join it onto the line before; the caret goes to the
 * join. `null` means "not ours": let the field delete as usual (and on the
 * first line of a section, nothing happens).
 */
export function backspace(song: Song, sectionId: ID, lineId: ID, selection: Selection): LineEdit | null {
  if (selection.start !== 0 || selection.end !== 0) return null;
  const lines = song.sections[sectionId]?.lines ?? [];
  const i = lines.findIndex((l) => l.id === lineId);
  const previous = lines[i - 1];
  // The first line of a section has nothing to join.
  if (i < 1 || !previous) return null;
  const joined = tryRunSongAction(song, 'joinLine', { sectionId, lineId });
  return joined ? { song: joined, caret: { lineId: previous.id, at: previous.text.length }, key: null } : null;
}

/**
 * The field's new text (prototype `onText`). A single typed line break is
 * Enter. Several lines (a paste) split into lyric lines and the caret goes to
 * the end of the last one. Plain typing keeps the field's own caret.
 */
export function typeText(song: Song, sectionId: ID, lineId: ID, text: string, makeId?: IdFactory): LineEdit {
  const before = lineText(song, sectionId, lineId);
  if (before === undefined) return { song, caret: null, key: null };
  const at = typedBreakAt(before, text);
  if (at !== null) return enter(song, sectionId, lineId, at, makeId);
  const next = runSongAction(song, 'setLineText', { sectionId, lineId, text: cutToLimit(text, LINE_TEXT_MAX) }, { makeId });
  // A paste of several lines makes new lines after this one; the caret goes to the end of the last.
  const lines = next.sections[sectionId]?.lines ?? [];
  const from = lines.findIndex((l) => l.id === lineId);
  const lastLine = lines[from + lines.length - (song.sections[sectionId]?.lines.length ?? 0)];
  if (!lastLine || lastLine.id === lineId) return { song: next, caret: null, key: stepKey.typing(lineId) };
  return { song: next, caret: { lineId: lastLine.id, at: lastLine.text.length }, key: null };
}

/**
 * Every played section gets at least one line to type in. Songs made in the
 * app always have one, but an imported or repaired song can hold a section
 * with no lines, which would show no field at all. Returns the same song when
 * nothing is missing.
 */
export function withEditableLines(song: Song, makeId?: IdFactory): Song {
  let next = song;
  for (const occ of song.arrangement) {
    // The repair keeps the song's own time: opening a song is not an edit.
    if (next.sections[occ.sectionId]?.lines.length === 0) next = runSongAction(next, 'addLine', { sectionId: occ.sectionId }, { makeId, now: song.updatedAt });
  }
  return next;
}
