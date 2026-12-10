import { createSong, songHelper } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { canUndo, record, startHistory, undo } from '../../editor/history';
import { applyReview, blockChangeIds, keptIds, nextPlay, phaseOf, reviewBlocks, skipAll, startPlay, stepDelay, toggleSkip } from '../reviewPlay';
import { CHANGED_MESSAGE } from '../songChat';

const empty = (): Song => createSong(1000);

function draftReview(base: Song) {
  const parsed = songHelper.parseProposal(
    {
      summary: 'A first draft.',
      song: {
        title: 'Drive Home',
        sections: [
          { id: 's1', kind: 'verse', name: 'Verse 1', lines: ['The [G]road is long', 'The [C]radio is low'] },
          { ref: 'n2', kind: 'chorus', name: 'Chorus', lines: ['Take me [D]home'] },
        ],
        arrangement: ['s1', 'n2'],
      },
    },
    base,
  );
  if (!parsed.ok) throw new Error('parse');
  return songHelper.buildReview(base, parsed.proposal);
}

describe('play timing', () => {
  const edit = (text: string) => ({ id: 'c0', type: 'add', sectionId: 's', to: { id: null, text, chords: [] } }) as songHelper.Change;
  it('is 0.8 s at least, 2.6 s at most, and 30 ms a letter plus 0.5 s between', () => {
    expect(stepDelay(edit('hi'))).toBe(800);
    expect(stepDelay(edit('x'.repeat(40)))).toBe(1700);
    expect(stepDelay(edit('x'.repeat(200)))).toBe(2600);
  });
  it('measures a deleted line as nothing and a structure change by its joined names', () => {
    expect(stepDelay({ id: 'c1', type: 'del', sectionId: 's', from: { id: 'l', text: 'long long long long long long', chords: [] } })).toBe(800);
    expect(stepDelay({ id: 'c2', type: 'structure', from: [], to: ['Verse 1', 'Chorus'] })).toBe(Math.max(800, 'Verse 1 → Chorus'.length * 30 + 500));
  });
});

describe('play order', () => {
  it('shows one change at a time, then stops', () => {
    let p = startPlay(3, false);
    expect([0, 1, 2].map((i) => phaseOf(p, i))).toEqual(['live', 'pending', 'pending']);
    p = nextPlay(p, 3);
    expect([0, 1, 2].map((i) => phaseOf(p, i))).toEqual(['done', 'live', 'pending']);
    p = nextPlay(nextPlay(p, 3), 3);
    expect(p).toEqual({ shown: 3, playing: false });
    expect([0, 1, 2].map((i) => phaseOf(p, i))).toEqual(['done', 'done', 'done']);
  });
  it('shows everything at once with reduced motion', () => {
    const p = startPlay(3, true);
    expect(p.playing).toBe(false);
    expect([0, 1, 2].map((i) => phaseOf(p, i))).toEqual(['done', 'done', 'done']);
  });
});

describe('keep and skip', () => {
  const review = draftReview(empty());
  it('keeps everything at first, toggles one, skips all', () => {
    expect(keptIds(review, new Set())).toEqual(review.changes.map((c) => c.id));
    const off = toggleSkip(new Set(), 'c0');
    expect(keptIds(review, off)).not.toContain('c0');
    expect(keptIds(review, toggleSkip(off, 'c0'))).toContain('c0');
    expect(keptIds(review, skipAll(review))).toEqual([]);
  });
});

describe('the blocks of a review', () => {
  it('puts the details first and shows a new section whole with the structure change', () => {
    const base = empty();
    const review = draftReview(base);
    const blocks = reviewBlocks(base, review);
    expect(blocks.map((b) => b.type)).toEqual(['details', 'section', 'new']);
    const structure = review.changes.find((c) => c.type === 'structure')!;
    expect(blockChangeIds(blocks[2]!)).toEqual([structure.id]);
    expect((blocks[2] as { lines: unknown[] }).lines).toHaveLength(1);
  });
});

describe('apply', () => {
  const base = empty();
  const review = draftReview(base);

  it('adds the sections, lines and chords, and one Undo takes them all back', () => {
    const result = applyReview(base, base, review, keptIds(review, new Set()));
    if (!result.ok) throw new Error(result.message);
    expect(Object.keys(result.song.sections)).toHaveLength(2);
    const first = Object.values(result.song.sections)[0]!;
    expect(first.lines[0]!.chords[0]!.symbol).toBe('G');

    const h = record(startHistory(base), result.song);
    expect(h.past).toHaveLength(1);
    const back = undo(h);
    expect(back.present).toBe(base);
    expect(canUndo(back)).toBe(false);
  });

  it('refuses when the song changed since the review began', () => {
    const changed = { ...base, title: 'Something else' };
    expect(applyReview(base, changed, review, ['c0'])).toEqual({ ok: false, message: CHANGED_MESSAGE });
  });
});

describe('metaText', () => {
  it('words a detail as the prototype does', async () => {
    const { metaText } = await import('../reviewPlay');
    expect(metaText('instrumental', true)).toBe('Yes');
    expect(metaText('bpm', 96)).toBe('96 bpm');
    expect(metaText('bpm', '')).toBe('not set');
    expect(metaText('key', '')).toBe('not set');
  });
});
