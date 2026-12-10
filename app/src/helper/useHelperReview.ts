import { useEffect, useState } from 'react';
import type { songHelper } from '@verses-and-vinyl/domain';
import { keptIds, nextPlay, skipAll, startPlay, stepDelay, toggleSkip } from './reviewPlay';
import type { Play } from './reviewPlay';

const NO_CHANGES: songHelper.Change[] = [];

/**
 * The state of an open review: which changes are skipped, and the play (prototype `startPlay`, `playStep`,
 * `skipPlay`, `toggleChange`, `setAll`). It starts again for each new review. `review` is null when none is open.
 */
export function useHelperReview(review: songHelper.Review | null, reducedMotion: boolean) {
  const changes = review?.changes ?? NO_CHANGES;
  const total = changes.length;
  const [seen, setSeen] = useState(review);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [play, setPlay] = useState<Play>(() => startPlay(total, reducedMotion));
  if (seen !== review) {
    setSeen(review);
    setOff(new Set());
    setPlay(startPlay(total, reducedMotion));
  }

  useEffect(() => {
    if (!play.playing) return;
    const timer = setTimeout(() => setPlay((p) => nextPlay(p, total)), stepDelay(changes[play.shown - 1] as songHelper.Change));
    return () => clearTimeout(timer);
  }, [play, total, changes]);

  return {
    off,
    play,
    kept: review ? keptIds(review, off) : [],
    toggle: (id: string) => setOff((o) => toggleSkip(o, id)),
    keepAll: () => setOff(new Set()),
    skipAll: () => review && setOff(skipAll(review)),
    skipPlay: () => setPlay({ shown: total, playing: false }),
    replay: () => setPlay(startPlay(total, reducedMotion)),
  };
}
