// Pure logic for the preview lock. No network. Fed by preview-lock.mjs.
//
// One PR at a time owns the `preview` channel ("V&V Preview"): the PR with the
// HOLD label. Owner rule (2026-12-05): one thing on the preview channel at a
// time, and never publish over a preview that is under test. So:
// - A push to a PR publishes when no other open PR holds the label, and takes it.
// - A push to a PR while another PR holds it publishes nothing; the PR gets the
//   WAIT label.
// - When the holder is merged or closed, or someone removes its HOLD label (the
//   owner is done testing), the oldest waiting PR takes the label and publishes.

export const HOLD = 'on-preview';
export const WAIT = 'waiting-for-preview';

const has = (pr, label) => (pr.labels ?? []).includes(label);

/**
 * @param {object} input
 * @param {string} input.action  pull_request action: opened, synchronize, reopened, closed, unlabeled, ...
 * @param {{number:number, sha:string, title:string, labels:string[]}} input.pr  the PR of the event
 * @param {string} [input.removedLabel]  for `unlabeled`: the label removed
 * @param {Array<{number:number, sha:string, title:string, labels:string[]}>} input.openPrs
 *   open PRs from this repository (the event's PR may be in it)
 * @returns {{publish: null | {number:number, sha:string, title:string}, add: Array<[number,string]>, remove: Array<[number,string]>, note: string}}
 */
export function decide({ action, pr, removedLabel, openPrs }) {
  const add = [];
  const remove = [];
  const others = openPrs.filter((p) => p.number !== pr.number);

  const handOver = (why) => {
    const holder = others.find((p) => has(p, HOLD));
    if (holder) return { publish: null, add, remove, note: `${why} PR #${holder.number} still holds the preview channel.` };
    const next = others.filter((p) => has(p, WAIT)).sort((a, b) => a.number - b.number)[0];
    if (!next) return { publish: null, add, remove, note: `${why} No PR waits, so the preview channel is free.` };
    add.push([next.number, HOLD]);
    remove.push([next.number, WAIT]);
    return {
      publish: { number: next.number, sha: next.sha, title: next.title },
      add,
      remove,
      note: `${why} PR #${next.number} waited longest, so it gets the preview channel now.`,
    };
  };

  if (action === 'opened' || action === 'synchronize' || action === 'reopened') {
    const holder = others.find((p) => has(p, HOLD));
    if (holder) {
      if (!has(pr, WAIT)) add.push([pr.number, WAIT]);
      if (has(pr, HOLD)) remove.push([pr.number, HOLD]);
      return {
        publish: null,
        add,
        remove,
        note: `PR #${holder.number} holds the preview channel (the owner may be testing it). PR #${pr.number} waits. It publishes when PR #${holder.number} is merged or closed, or when its "${HOLD}" label is removed.`,
      };
    }
    if (!has(pr, HOLD)) add.push([pr.number, HOLD]);
    if (has(pr, WAIT)) remove.push([pr.number, WAIT]);
    return { publish: { number: pr.number, sha: pr.sha, title: pr.title }, add, remove, note: `PR #${pr.number} holds the preview channel.` };
  }

  if (action === 'closed') {
    const held = has(pr, HOLD);
    if (held) remove.push([pr.number, HOLD]);
    if (has(pr, WAIT)) remove.push([pr.number, WAIT]);
    if (!held) return { publish: null, add, remove, note: `PR #${pr.number} closed. It did not hold the preview channel.` };
    return handOver(`PR #${pr.number} closed.`);
  }

  if (action === 'unlabeled' && removedLabel === HOLD) {
    return handOver(`The "${HOLD}" label was removed from PR #${pr.number}.`);
  }

  return { publish: null, add, remove, note: `Nothing to do for "${action}".` };
}
