/** Line comparison shared by versions.ts, review.ts and songHelper.ts (prototype `lineSig` and `mergeRaw`). */
import type { ChordAnchor, ID, LyricLine, Section } from './types';
import type { ProposalLine, ProposalSection } from './review';

export const lineSig = (l: { text: string; chords: ChordAnchor[] }) =>
  `${l.text}§${l.chords
    .slice()
    .sort((a, b) => a.offset - b.offset)
    .map((c) => `${c.offset}:${c.symbol}`)
    .join(',')}`;

export type RawItem = { kind: 'same' | 'edit' | 'add' | 'del'; from?: LyricLine; to?: ProposalLine };

/** Prototype `mergeRaw`: a deleted line goes after its nearest surviving earlier neighbour. */
export function mergeSection(bs: Section, ps: ProposalSection): RawItem[] {
  const byId = new Map(bs.lines.map((l) => [l.id, l]));
  const items: RawItem[] = [];
  const seen = new Set<ID>();
  for (const pl of ps.lines) {
    const bl = pl.id ? byId.get(pl.id) : undefined;
    if (bl && !seen.has(bl.id)) {
      seen.add(bl.id);
      items.push(lineSig(bl) === lineSig(pl) ? { kind: 'same', from: bl } : { kind: 'edit', from: bl, to: pl });
    } else items.push({ kind: 'add', to: pl });
  }
  bs.lines.forEach((bl, j) => {
    if (seen.has(bl.id)) return;
    let at = 0;
    for (let k = j - 1; k >= 0; k--) {
      const prev = (bs.lines[k] as LyricLine).id;
      const idx = items.findIndex((it) => it.from?.id === prev);
      if (idx >= 0) {
        at = idx + 1;
        break;
      }
    }
    items.splice(at, 0, { kind: 'del', from: bl });
  });
  return items;
}
