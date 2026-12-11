import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, WAIT, decide } from '../preview-lock-lib.mjs';

const pr = (number, labels = []) => ({ number, sha: `sha${number}`, title: `PR ${number}`, labels });

test('a push with no holder publishes and takes the lock', () => {
  const me = pr(5);
  const r = decide({ action: 'synchronize', pr: me, openPrs: [me, pr(6)] });
  assert.deepEqual(r.publish, { number: 5, sha: 'sha5', title: 'PR 5' });
  assert.deepEqual(r.add, [[5, HOLD]]);
});

test('the holder publishes again on its own push, and keeps the lock', () => {
  const me = pr(5, [HOLD]);
  const r = decide({ action: 'synchronize', pr: me, openPrs: [me, pr(6, [WAIT])] });
  assert.equal(r.publish.number, 5);
  assert.deepEqual(r.add, []);
});

test('a push while another PR holds the lock publishes nothing and waits', () => {
  const me = pr(7);
  const r = decide({ action: 'opened', pr: me, openPrs: [pr(5, [HOLD]), me] });
  assert.equal(r.publish, null);
  assert.deepEqual(r.add, [[7, WAIT]]);
  assert.match(r.note, /#5 holds/);
});

test('closing the holder hands the lock to the oldest waiting PR', () => {
  const me = pr(5, [HOLD]);
  const r = decide({ action: 'closed', pr: me, openPrs: [pr(9, [WAIT]), pr(7, [WAIT]), pr(8)] });
  assert.deepEqual(r.publish, { number: 7, sha: 'sha7', title: 'PR 7' });
  assert.deepEqual(r.remove, [[5, HOLD], [7, WAIT]]);
  assert.deepEqual(r.add, [[7, HOLD]]);
});

test('closing the holder with nobody waiting frees the channel', () => {
  const r = decide({ action: 'closed', pr: pr(5, [HOLD]), openPrs: [pr(8)] });
  assert.equal(r.publish, null);
  assert.match(r.note, /free/);
});

test('closing a waiting PR only drops its label', () => {
  const r = decide({ action: 'closed', pr: pr(7, [WAIT]), openPrs: [pr(5, [HOLD]), pr(9, [WAIT])] });
  assert.equal(r.publish, null);
  assert.deepEqual(r.remove, [[7, WAIT]]);
  assert.deepEqual(r.add, []);
});

test('removing the hold label by hand hands over, and the old holder does not take it back', () => {
  const me = pr(5, []);
  const r = decide({ action: 'unlabeled', pr: me, removedLabel: HOLD, openPrs: [me, pr(7, [WAIT])] });
  assert.equal(r.publish.number, 7);
});

test('removing another label does nothing', () => {
  const r = decide({ action: 'unlabeled', pr: pr(5, [HOLD]), removedLabel: 'bug', openPrs: [pr(7, [WAIT])] });
  assert.equal(r.publish, null);
  assert.deepEqual([r.add, r.remove], [[], []]);
});

test('a hand-over never skips a PR that still holds the lock', () => {
  const r = decide({ action: 'closed', pr: pr(5, [HOLD]), openPrs: [pr(6, [HOLD]), pr(7, [WAIT])] });
  assert.equal(r.publish, null);
  assert.match(r.note, /#6 still holds/);
});
