import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  closedNumbers, escapedBugs, evidenceDays, formatLine, median, mergedEpicPrs, revertCommits,
} from '../scorecard-lib.mjs';

test('closedNumbers matches Closes/Fixes/Resolves in any case, with or without repo', () => {
  assert.deepEqual(closedNumbers('Closes #5\nfixes owner/repo#6, RESOLVED #7'), [5, 6, 7]);
  assert.deepEqual(closedNumbers('See #8 and refs #9'), []);
  assert.deepEqual(closedNumbers(null), []);
});

test('mergedEpicPrs keeps merged-to-main PRs that close a sub-issue, oldest first', () => {
  const pulls = [
    { number: 2, body: 'Closes #11', merged_at: '2026-01-03T00:00:00Z', base: { ref: 'main' } },
    { number: 1, body: 'Closes #10', merged_at: '2026-01-02T00:00:00Z', base: { ref: 'main' } },
    { number: 3, body: 'Closes #10', merged_at: null, base: { ref: 'main' } },
    { number: 4, body: 'Closes #99', merged_at: '2026-01-02T00:00:00Z', base: { ref: 'main' } },
    { number: 5, body: 'Closes #10', merged_at: '2026-01-02T00:00:00Z', base: { ref: 'dev' } },
  ];
  assert.deepEqual(mergedEpicPrs(pulls, [10, 11]).map((p) => p.number), [1, 2]);
});

test('escapedBugs needs a fix issue opened after the first merge and tied to the epic', () => {
  const fix = (number, created_at, extra = {}) => ({
    number, created_at, title: 'x', body: '', labels: [{ name: 'fix' }], ...extra,
  });
  const issues = [
    fix(20, '2026-01-05T00:00:00Z', { body: 'Found after #10' }),
    fix(21, '2026-01-01T00:00:00Z', { body: 'Found after #10' }),
    fix(22, '2026-01-05T00:00:00Z', { body: 'unrelated' }),
    fix(10, '2026-01-05T00:00:00Z'),
    fix(23, '2026-01-05T00:00:00Z', { labels: [], title: 'fix: crash', body: 'epic #5' }),
    fix(24, '2026-01-05T00:00:00Z', { pull_request: {}, body: '#5' }),
    fix(25, '2026-01-05T00:00:00Z', { labels: [{ name: 'feat' }], title: 'feat', body: '#5' }),
  ];
  assert.deepEqual(escapedBugs(issues, 5, [10], '2026-01-02T00:00:00Z').map((i) => i.number), [10, 20, 23]);
  assert.deepEqual(escapedBugs(issues, 5, [10], undefined), []);
});

test('revertCommits finds Revert subjects that name an epic PR or sub-issue', () => {
  const c = (sha, message) => ({ sha, commit: { message } });
  const commits = [
    c('a', 'Revert "feat: chords (#12)"'),
    c('b', 'Revert "feat: other (#99)"'),
    c('c', 'feat: chords (#12)'),
    c('d', 'Revert "chore: x"\n\nThis reverts the work for #10.'),
  ];
  assert.deepEqual(revertCommits(commits, [12], [10]), ['a', 'd']);
});

test('evidenceDays uses the last ready_for_review before merge, else created_at', () => {
  const pull = { created_at: '2026-01-01T00:00:00Z', merged_at: '2026-01-03T00:00:00Z' };
  assert.equal(evidenceDays(pull, []), 2);
  const timeline = [
    { event: 'labeled', created_at: '2026-01-02T00:00:00Z' },
    { event: 'ready_for_review', created_at: '2026-01-02T12:00:00Z' },
  ];
  assert.equal(evidenceDays(pull, timeline), 0.5);
});

test('median handles empty, odd and even lists', () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test('formatLine prints one scorecard line', () => {
  const line = formatLine(38, { prs: [1, 2], escapedBugs: [3], reverts: [], medianDays: 0.44, maxDays: 1.23 });
  assert.equal(line, 'Scorecard #38: 2 PRs merged · escaped bugs 1 · reverts 0 · evidence→decision median 0.4 d, max 1.2 d');
});
