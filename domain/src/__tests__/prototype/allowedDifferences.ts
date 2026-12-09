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
  {
    id: 'lone-cr-splits',
    description:
      'A paste with a lone \\r splits into lines in the domain; the prototype splits only on \\n. The generated pastes use \\n and \\r\\n only.',
    decision: 'docs/decisions.md#2026-12-09-the-domain-is-stricter-than-the-prototype-on-a-lone-line-break-and-inside-an-emoji',
  },
  {
    id: 'snap-inside-surrogate-pair',
    description:
      'A cursor or selection edge inside a surrogate pair snaps to a whole character in the domain; the prototype does not snap. The same holds when the prototype\'s common prefix or suffix scan of a replaced emoji stops inside the pair ("🎵🎵" replaced by "🎶🎶": the prototype puts a chord inside an emoji). The generated cursors sit on whole characters, and for edits whose scan ends inside a pair (`scanEndsInsidePair`) the comparison moves a prototype chord inside an emoji to the start of that emoji.',
    decision: 'docs/decisions.md#2026-12-09-the-domain-is-stricter-than-the-prototype-on-a-lone-line-break-and-inside-an-emoji',
  },
  {
    id: 'make-unique-unlinked-not-offered',
    description:
      'The prototype never shows Make Unique on a part that is played once, so the generator skips that case. The domain returns the song as it is.',
    decision: 'docs/decisions.md#2026-12-09-the-domain-is-stricter-than-the-prototype-on-a-lone-line-break-and-inside-an-emoji',
  },
];
