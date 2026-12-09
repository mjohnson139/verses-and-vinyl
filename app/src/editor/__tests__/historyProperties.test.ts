import type { Song } from '@verses-and-vinyl/domain';
import { array, assert, property } from 'fast-check';
import { applyEditOp, editOpArb, songArb } from '../../../../domain/src/__tests__/arbitraries';
import { canRedo, canUndo, record, redo, startHistory, undo } from '../history';
import type { History } from '../history';

/** Epic #67 rubric R3: undo and redo never lose a songwriter's words. Real domain edits, up to 30 steps (under the 80 limit). */
const numRuns = 1000;
const edits = array(editOpArb, { maxLength: 30 });

function run(song: Song, ops: Parameters<typeof applyEditOp>[1][]): History<Song> {
  let n = 0;
  const makeId = () => `n${++n}`;
  return ops.reduce((h, op) => record(h, applyEditOp(h.present, op, makeId)), startHistory(song));
}

describe('properties: undo and redo', () => {
  it('undo all gives the original song', () => {
    assert(
      property(songArb, edits, (song, ops) => {
        let h = run(song, ops);
        const earlier = h.past.slice();
        while (canUndo(h)) {
          h = undo(h);
          expect(h.present).toEqual(earlier.pop());
        }
        expect(h.present).toEqual(song);
      }),
      { numRuns },
    );
  });

  it('undo then redo gives the same song, one step or all the way', () => {
    assert(
      property(songArb, edits, (song, ops) => {
        const done = run(song, ops);
        expect(redo(undo(done)).present).toEqual(done.present);
        let h = done;
        while (canUndo(h)) h = undo(h);
        const steps: Song[] = [];
        while (canRedo(h)) {
          h = redo(h);
          steps.push(h.present);
        }
        expect(steps.at(-1) ?? h.present).toEqual(done.present);
        expect(steps).toEqual(done.past.concat(done.present).slice(1));
      }),
      { numRuns },
    );
  });
});
