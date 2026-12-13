/**
 * Chords mode, as pure rules over the song: what a tap on a letter does, what
 * the picker and the edit sheet do to a line, and what they say about it.
 * Ported from prototype/index.html (`tapChar`, `place`, `findSel`, `nudge`,
 * `removeChord`, `swapChord`, `wordAt`, the picker's "In this song" list).
 * The chord rules themselves are the domain's; this module only picks the
 * line and says what the screen should do next. Every edit returns a new
 * song, or the same object when nothing changed.
 */
import { charBoundaries, cleanSymbol, nudgeTarget } from '@verses-and-vinyl/domain';
import type { ChordAnchor, ID, IdFactory, LyricLine, Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';

export interface LineRef {
  sectionId: ID;
  lineId: ID;
}

/** The picker is open for a letter; `replace` is the chord's id when swapping. */
export interface PickerState extends LineRef {
  offset: number;
  replace?: ID;
}

export interface SelectedChord extends LineRef {
  chordId: ID;
}

export interface RemovedChord extends LineRef {
  chord: ChordAnchor;
}

export type ChordFocus = { picker: PickerState } | { selected: SelectedChord };

/** The picker's "Build your own" (prototype `ROOTS`). */
export const ROOTS: readonly string[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Chord endings as [suffix, label] (prototype `QUALS`). */
export const QUALITIES: readonly [string, string][] = [
  ['', 'major'],
  ['m', 'm'],
  ['7', '7'],
  ['m7', 'm7'],
  ['maj7', 'maj7'],
  ['sus2', 'sus2'],
  ['sus4', 'sus4'],
  ['add9', 'add9'],
];

export const NUDGE_BLOCKED = 'Another chord is already there';

const findLine = (song: Song, ref: LineRef): LyricLine | undefined => song.sections[ref.sectionId]?.lines.find((l) => l.id === ref.lineId);

/** A tap on a letter (prototype `tapChar`): a chord there is selected, an empty letter opens the picker. */
export function tapLetter(song: Song, ref: LineRef, offset: number): ChordFocus {
  const chord = findLine(song, ref)?.chords.find((c) => c.offset === offset);
  return chord ? { selected: { ...ref, chordId: chord.id } } : { picker: { ...ref, offset } };
}

/**
 * Place the picked symbol (prototype `place`): the catalog's `placeChord`, or `changeChord` when swapping.
 * Swapping keeps the chord's id and place; otherwise a new chord goes on the letter, replacing one already
 * there. `null` for an empty symbol or a line that is gone.
 */
export function placeFromPicker(song: Song, picker: PickerState, symbol: string, makeId?: IdFactory): { song: Song; chordId: ID } | null {
  const line = findLine(song, picker);
  const clean = cleanSymbol(symbol);
  if (!line || !clean) return null;
  const { replace } = picker;
  const ref = { sectionId: picker.sectionId, lineId: picker.lineId };
  if (replace !== undefined) {
    if (!line.chords.some((c) => c.id === replace)) return null;
    return { song: runSongAction(song, 'changeChord', { ...ref, chordId: replace, symbol: clean }), chordId: replace };
  }
  const next = runSongAction(song, 'placeChord', { ...ref, offset: picker.offset, symbol: clean }, { makeId });
  const chordId = findLine(next, picker)?.chords.find((c) => c.offset === picker.offset)?.id;
  return chordId === undefined ? null : { song: next, chordId };
}

/** The selected chord and its line (prototype `findSel`), or `null` if either is gone. */
export function findSelected(song: Song, sel: SelectedChord): { line: LyricLine; chord: ChordAnchor } | null {
  const line = findLine(song, sel);
  const chord = line?.chords.find((c) => c.id === sel.chordId);
  return line && chord ? { line, chord } : null;
}

/** Which way the chord can still move: false at the ends of the line. */
export function canNudge(line: LyricLine, chord: ChordAnchor): { left: boolean; right: boolean } {
  return { left: nudgeTarget(line.text, chord.offset, -1) !== undefined, right: nudgeTarget(line.text, chord.offset, 1) !== undefined };
}

/** Slide the selected chord one letter (prototype `nudge`). A taken letter gives a message; an edge or a missing chord gives `null`. */
export function nudgeSelected(song: Song, sel: SelectedChord, dir: -1 | 1): { song: Song } | { message: string } | null {
  const found = findSelected(song, sel);
  if (!found) return null;
  const to = nudgeTarget(found.line.text, found.chord.offset, dir);
  if (to === undefined) return null;
  if (found.line.chords.some((c) => c.id !== sel.chordId && c.offset === to)) return { message: NUDGE_BLOCKED };
  return { song: runSongAction(song, 'nudgeChord', { sectionId: sel.sectionId, lineId: sel.lineId, chordId: sel.chordId, dir }) };
}

/** Delete the selected chord (prototype `removeChord`), keeping what Undo needs. */
export function removeSelected(song: Song, sel: SelectedChord): { song: Song; removed: RemovedChord } | null {
  const found = findSelected(song, sel);
  if (!found) return null;
  return {
    song: runSongAction(song, 'removeChord', { sectionId: sel.sectionId, lineId: sel.lineId, chordId: sel.chordId }),
    removed: { sectionId: sel.sectionId, lineId: sel.lineId, chord: found.chord },
  };
}

/**
 * Undo of a delete: the chord goes back on its letter, if its line is there and the letter is free. It is a
 * new change like any other, so it goes through the catalog's `placeChord` and gets a new id. Otherwise the song, untouched.
 */
export function restoreChord(song: Song, removed: RemovedChord, makeId?: IdFactory): Song {
  const line = findLine(song, removed);
  const { chord } = removed;
  if (!line || chord.offset > line.text.length || !charBoundaries(line.text).includes(chord.offset)) return song;
  if (line.chords.some((c) => c.offset === chord.offset || c.id === chord.id)) return song;
  // A chord from an older file may be too long or hold brackets: it comes back cleaned, not lost.
  const symbol = cleanSymbol(chord.symbol);
  if (!symbol) return song;
  return runSongAction(song, 'placeChord', { sectionId: removed.sectionId, lineId: removed.lineId, offset: chord.offset, symbol }, { makeId });
}

/**
 * The toast's Undo: the chord back, or why not. Another chord placed on its
 * letter since gives the nudge message; a line that is gone gives `null`.
 */
export function undoRemoval(song: Song, removed: RemovedChord): { song: Song } | { message: string } | null {
  const next = restoreChord(song, removed);
  if (next !== song) return { song: next };
  return findLine(song, removed)?.chords.some((c) => c.offset === removed.chord.offset) ? { message: NUDGE_BLOCKED } : null;
}

/** Space left above a tapped letter when the song scrolls it up, clear of the sheet (prototype `tapChar`: 30 px over the letter's box, which includes its chord row). */
export const TAP_SCROLL_MARGIN = 60;

/** Where the song scrolls after a tap in Chords mode, so the letter sits near the top, above the picker or the edit sheet. A worklet: the screen runs it on the UI thread. */
export function scrollForTap(scrollY: number, tapPageY: number, docTopPageY: number): number {
  'worklet';
  return Math.max(0, Math.round(scrollY + tapPageY - docTopPageY - TAP_SCROLL_MARGIN));
}

/** The picker's "In this song": every symbol once, in play order, each line left to right. */
export function usedChords(song: Song): string[] {
  const used: string[] = [];
  for (const occ of song.arrangement) {
    for (const line of song.sections[occ.sectionId]?.lines ?? []) {
      for (const c of line.chords.slice().sort((a, b) => a.offset - b.offset)) if (!used.includes(c.symbol)) used.push(c.symbol);
    }
  }
  return used;
}

/** The word around a letter, for "on <b>he<mark>l</mark>lo</b>" (prototype `wordAt`). A space shows as '␣'. */
export function letterContext(text: string, offset: number): { isEnd: true } | { isEnd: false; before: string; ch: string; after: string } {
  if (offset >= text.length) return { isEnd: true };
  const isSpace = (s: string | undefined) => s !== undefined && /\s/.test(s);
  let a = offset;
  let b = offset;
  while (a > 0 && !isSpace(text[a - 1])) a--;
  while (b < text.length && !isSpace(text[b])) b++;
  const ch = Array.from(text.slice(offset))[0]!;
  const end = offset + ch.length;
  return { isEnd: false, before: text.slice(a, offset), ch: /\s/.test(ch) ? '␣' : ch, after: text.slice(end, Math.max(b, end)) };
}

/** The picker's key row heading. */
export function pickerChordsLabel(key: string | undefined): string {
  return key ? `Key of ${key}` : 'Common chords';
}
