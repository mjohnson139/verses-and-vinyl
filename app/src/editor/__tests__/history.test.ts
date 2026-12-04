import { setKey, typeBpm } from '@verses-and-vinyl/domain';
import type { IdFactory, LyricLine, Song } from '@verses-and-vinyl/domain';
import { HISTORY_LIMIT, canRedo, canUndo, record, redo, startHistory, stepKey, undo } from '../history';
import type { History } from '../history';
import { backspace, enter, typeText } from '../lineEdit';
import type { LineEdit } from '../lineEdit';

const run = (h: History<string>, items: [string, string?][]) => items.reduce((acc, [v, k]) => record(acc, v, k), h);

describe('history', () => {
  it('starts with nothing to undo or redo', () => {
    const h = startHistory('a');
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it('keyless records are one step each', () => {
    let h = run(startHistory('0'), [['1'], ['2'], ['3']]);
    h = undo(h);
    expect(h.present).toBe('2');
    h = undo(undo(h));
    expect(h.present).toBe('0');
    h = redo(redo(redo(h)));
    expect(h.present).toBe('3');
    expect(canRedo(h)).toBe(false);
  });

  it('the same key in a row joins into one step', () => {
    let h = run(startHistory('0'), [['1', 'k'], ['2', 'k'], ['3', 'k']]);
    h = undo(h);
    expect(h.present).toBe('0');
    expect(canUndo(h)).toBe(false);
    expect(redo(h).present).toBe('3');
  });

  it('another key, or a keyless change, breaks a run', () => {
    const other = undo(run(startHistory('0'), [['1', 'a'], ['2', 'b']]));
    expect(other.present).toBe('1');
    let h = run(startHistory('0'), [['1', 'a'], ['2'], ['3', 'a']]);
    expect(h.past).toEqual(['0', '1', '2']);
    h = undo(undo(undo(h)));
    expect(h.present).toBe('0');
  });

  it('record clears the future', () => {
    const h = record(undo(run(startHistory('0'), [['1']])), '2');
    expect(canRedo(h)).toBe(false);
  });

  it('undo and redo reset the key, so the next typing is a new step', () => {
    let h = undo(run(startHistory('0'), [['1', 'k'], ['2'], ['3', 'k']]));
    expect(h.lastKey).toBeNull();
    h = record(h, '4', 'k');
    expect(h.past).toEqual(['0', '1', '2']);
    h = record(redo(undo(h)), '5', 'k');
    expect(h.past.at(-1)).toBe('4');
    expect(h.present).toBe('5');
  });

  it('keeps the last 80 steps', () => {
    let h = startHistory(0);
    for (let i = 1; i <= 85; i++) h = record(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    for (let i = 0; i < HISTORY_LIMIT; i++) h = undo(h);
    expect(h.present).toBe(5);
    expect(undo(h)).toBe(h);
    for (let i = 0; i < HISTORY_LIMIT; i++) h = redo(h);
    expect(h.present).toBe(85);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });

  it('restore applies to the new present only, not to the state moved aside', () => {
    const a = { n: 1 }, b = { n: 2 };
    const stamp = (s: { n: number }) => ({ n: s.n + 100 });
    const back = undo(record(startHistory(a), b), stamp);
    expect(back.present).toEqual({ n: 101 });
    expect(back.future[0]).toBe(b);
    const fwd = redo(back, stamp);
    expect(fwd.present).toEqual({ n: 102 });
    expect(fwd.past.at(-1)).toEqual({ n: 101 });
    const direct = redo(undo(record(startHistory(a), b)), stamp);
    expect(direct.past[0]).toBe(a);
  });

  it('does not mutate its input', () => {
    const frozen = (h: History<string>) => Object.freeze({ ...h, past: Object.freeze([...h.past]), future: Object.freeze([...h.future]) });
    const h = frozen(run(startHistory('0'), [['1'], ['2']]));
    expect(() => record(h, '3', 'k')).not.toThrow();
    expect(() => undo(h)).not.toThrow();
    expect(() => redo(frozen(undo(h)))).not.toThrow();
    expect(h.past).toEqual(['0', '1']);
  });
});

const G = { id: 'c1', symbol: 'G', offset: 0 };
const D = { id: 'c2', symbol: 'D', offset: 6 };

function song(): Song {
  const lines: LyricLine[] = [
    { id: 'a', text: 'hello world', chords: [G, D] },
    { id: 'b', text: 'second', chords: [{ id: 'c4', symbol: 'C', offset: 2 }] },
  ];
  return {
    id: 's',
    title: '',
    sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines } },
    arrangement: [{ id: 'o', sectionId: 'v' }],
    updatedAt: 0,
    schemaVersion: 1,
  };
}

const counter = (): IdFactory => {
  let n = 0;
  return () => `n${++n}`;
};
const lines = (s: Song) => s.sections.v!.lines;
const apply = (h: History<Song>, edit: LineEdit | null) => record(h, edit!.song, edit!.key);

describe('history with the line editor', () => {
  it('a run of typing in one line is one step', () => {
    const start = song();
    let h = startHistory(start);
    for (const t of ['hello worldh', 'hello worldhe', 'hello worldhel']) h = apply(h, typeText(h.present, 'v', 'a', t));
    const typed = h.present;
    h = undo(h);
    expect(h.present).toBe(start);
    expect(redo(h).present).toBe(typed);
    expect(lines(typed)[0]!.text).toBe('hello worldhel');
  });

  it('typing in two lines is two steps', () => {
    let h = startHistory(song());
    h = apply(h, typeText(h.present, 'v', 'a', 'hello worldx'));
    h = apply(h, typeText(h.present, 'v', 'b', 'secondy'));
    expect(h.past).toHaveLength(2);
  });

  it('Enter undoes to the same lines, ids and chords, and redo keeps the new id', () => {
    const start = song();
    let h = apply(startHistory(start), enter(start, 'v', 'a', 6, counter()));
    const split = h.present;
    h = undo(h);
    expect(lines(h.present)).toEqual(lines(start));
    expect(lines(redo(h).present)).toEqual(lines(split));
    expect(lines(redo(h).present)[1]!.id).toBe('n1');
  });

  it('a join undoes to both lines with ids and chords', () => {
    const start = song();
    const h = undo(apply(startHistory(start), backspace(start, 'v', 'b', { start: 0, end: 0 })));
    expect(lines(h.present)).toEqual(lines(start));
  });

  it('a paste undoes to the original lines and redo reuses the new ids', () => {
    const start = song();
    let h = apply(startHistory(start), typeText(start, 'v', 'b', 'One\nTwo\nThree', counter()));
    const pasted = lines(h.present).map((l) => l.id);
    expect(pasted).toHaveLength(4);
    h = undo(h);
    expect(lines(h.present)).toEqual(lines(start));
    expect(lines(redo(h).present).map((l) => l.id)).toEqual(pasted);
  });

  it('typing after Enter is a new step', () => {
    const start = song();
    let h = startHistory(start);
    h = apply(h, typeText(h.present, 'v', 'a', 'hello worldx'));
    const e = enter(h.present, 'v', 'a', 12, counter());
    h = apply(h, e);
    h = apply(h, typeText(h.present, 'v', 'n1', 'y'));
    h = undo(undo(undo(h)));
    expect(h.present).toBe(start);
  });
});

describe('history with key and tempo', () => {
  it('undo takes back the tempo first, then the key', () => {
    const base: Song = { ...song(), bpm: 90 };
    let h = startHistory(base);
    const change = (next: Song, key: string) => {
      if (next !== h.present) h = record(h, next, key);
    };
    change(setKey(h.present, 'G major'), stepKey.songKey);
    change(typeBpm(h.present, '9'), stepKey.tempo);
    change(typeBpm(h.present, '96'), stepKey.tempo);
    expect(h.present.bpm).toBe(96);
    h = undo(h);
    expect(h.present.bpm).toBe(90);
    expect(h.present.key).toBe('G major');
    h = undo(h);
    expect(h.present.key ?? '').toBe('');
  });
});
