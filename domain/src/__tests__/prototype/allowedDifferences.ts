/**
 * Differences between the prototype and the domain ports that the owner has
 * decided on. The differential test (`../prototypeDiff.test.ts`) normalises
 * exactly these cases (see `normalise.ts`) and nothing else. Any other
 * difference is a bug in `domain/`.
 */
export interface AllowedDifference {
  id: string;
  description: string;
  /** The `docs/decisions.md` heading that records the decision. */
  decision: string;
}

export const ALLOWED_DIFFERENCES: readonly AllowedDifference[] = [
  {
    id: 'one-chord-per-letter',
    description:
      'The prototype can leave two chords on one letter after a delete or a join. The domain keeps one: the one that moved with a surviving letter, which is the later one in line order.',
    decision: 'docs/decisions.md#2026-11-30-one-chord-per-letter-even-after-a-delete-or-a-join',
  },
];
