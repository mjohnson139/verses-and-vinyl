/**
 * The plain lyrics editor of the Phase 1 library (#12): one wrapping text
 * field per section. The field reports the section's whole text; these
 * functions turn it back into lines and out again. The real line editor
 * (Phase 2) edits lines one at a time with `editLineText`, `splitLineAt` and
 * `joinWithPrevious` instead.
 */
import { setLineText } from './anchors';
import { newId } from './ids';
import { updateLines } from './song';
import type { ID, IdFactory, LyricLine, Section, Song } from './types';

const BREAK = /\r\n|\r|\n/;

/** A section's lines as one text, a line break between lines. */
export function sectionText(section: Section): string {
  return section.lines.map((l) => l.text).join('\n');
}

/**
 * Sets a section's text from a plain text field. Lines that did not change
 * keep their ids and chords (the unchanged lines before and after the edit).
 * The changed lines take the ids and chords of the old changed lines in order,
 * chords re-anchored with `setLineText`; extra new lines get new ids, and old
 * lines with nothing left to pair with are dropped. A section always keeps at
 * least one line. Unknown section ids leave the song as it is.
 */
export function setSectionText(song: Song, sectionId: ID, text: string, makeId: IdFactory = newId): Song {
  return updateLines(song, sectionId, (old) => {
    const next = text.split(BREAK);
    let head = 0;
    while (head < old.length && head < next.length && old[head]!.text === next[head]) head++;
    let tail = 0;
    while (
      tail < old.length - head &&
      tail < next.length - head &&
      old[old.length - 1 - tail]!.text === next[next.length - 1 - tail]
    )
      tail++;
    const oldMid = old.slice(head, old.length - tail);
    const newMid = next.slice(head, next.length - tail);
    const mid: LyricLine[] = newMid.map((t, i) => {
      const was = oldMid[i];
      return was ? setLineText(was, t, makeId)[0]! : { id: makeId(), text: t, chords: [] };
    });
    return [...old.slice(0, head), ...mid, ...old.slice(old.length - tail)];
  });
}
