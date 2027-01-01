import { newestFirst } from './demoStore';
import type { DemoInfo } from './demoStore';

/** One song on the Demos screen (#185): its demos, newest first. */
export interface DemoGroup<E> {
  song: E;
  demos: DemoInfo[];
  /** When its newest demo was made (ms). */
  latest: number;
}

/**
 * Groups every demo by its song, for the Demos screen. Groups come newest demo first. Demos of a song that is not
 * in `entries` (deleted and waiting for the launch prune, so Undo can bring it back) are left out. Pure: no React.
 */
export function groupDemos<E extends { id: string }>(demos: readonly DemoInfo[], entries: readonly E[]): DemoGroup<E>[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const groups = new Map<string, DemoGroup<E>>();
  for (const d of demos) {
    const song = byId.get(d.songId);
    if (!song) continue;
    const g = groups.get(d.songId);
    if (g) {
      g.demos.push(d);
      g.latest = Math.max(g.latest, d.at);
    } else groups.set(d.songId, { song, demos: [d], latest: d.at });
  }
  const out = [...groups.values()];
  for (const g of out) g.demos.sort(newestFirst);
  return out.sort((a, b) => b.latest - a.latest);
}

/** How many demos each song has, for the marks on My Songs. */
export function demoCounts(demos: readonly DemoInfo[]): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const d of demos) out.set(d.songId, (out.get(d.songId) ?? 0) + 1);
  return out;
}

export const demoCountLabel = (n: number): string => (n === 1 ? '1 demo' : `${n} demos`);

/** The demo made before the one at `i`, to mark what changed. The two takes of one Suno request count as one demo. */
export function beforeOf(demos: readonly DemoInfo[], i: number): DemoInfo | undefined {
  const d = demos[i];
  return demos.slice(i + 1).find((x) => !(d?.suno && x.suno && x.at === d.at));
}
