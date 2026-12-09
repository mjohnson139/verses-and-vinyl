#!/usr/bin/env node
// Usage: node .github/scripts/epic-scorecard.mjs <epic-number> [--json]
// Prints one scorecard line for an epic (rubric row R7 of epic #67). Uses `gh api` (REST) only.
//
// Heuristics (the counting is in scorecard-lib.mjs):
//  - Merged PRs: closed PRs merged to main whose body says Closes/Fixes/Resolves #<sub-issue>.
//  - Escaped bugs: issues labelled `fix` (or titled `fix...`) created after the first such PR
//    merged, that are sub-issues of the epic or mention #<epic> or #<sub-issue> in the body.
//  - Reverts: commits on main whose subject starts `Revert "` and whose message names #<PR>
//    of the epic or #<sub-issue>.
//  - Evidence to decision: days from the last ready_for_review event (else PR created_at) to merge.
import { execFileSync } from 'node:child_process';
import {
  escapedBugs, evidenceDays, formatLine, median, mergedEpicPrs, revertCommits,
} from './scorecard-lib.mjs';

const repo = process.env.GITHUB_REPOSITORY || 'mjohnson139/verses-and-vinyl';

function fail(message) {
  console.error(`epic-scorecard: ${message}`);
  process.exit(1);
}

function gh(path) {
  try {
    return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  } catch (err) {
    return fail(`gh api ${path} failed: ${(err.stderr || err.message).toString().trim()}`);
  }
}

// Page by hand until a short page, at most `maxPages`.
function ghPages(path, maxPages = 20) {
  const sep = path.includes('?') ? '&' : '?';
  const all = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const rows = gh(`${path}${sep}per_page=100&page=${page}`);
    all.push(...rows);
    if (rows.length < 100) return all;
  }
  console.error(`warning: ${path} has more than ${maxPages * 100} rows; the counts may be low`);
  return all;
}

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const epic = Number(args.find((a) => /^\d+$/.test(a)));
if (!epic) fail('usage: epic-scorecard.mjs <epic-number> [--json]');

const subIssues = ghPages(`repos/${repo}/issues/${epic}/sub_issues`);
if (!subIssues.length) fail(`epic #${epic} has no sub-issues`);
const subNumbers = subIssues.map((i) => i.number);

const prs = mergedEpicPrs(ghPages(`repos/${repo}/pulls?state=closed`), subNumbers);
const issues = ghPages(`repos/${repo}/issues?state=all`);
const commits = ghPages(`repos/${repo}/commits?sha=main`);

const days = prs.map((pr) => evidenceDays(pr, ghPages(`repos/${repo}/issues/${pr.number}/timeline`, 5)));
const stats = {
  epic,
  subIssues: subNumbers,
  prs: prs.map((p) => p.number),
  escapedBugs: escapedBugs(issues, epic, subNumbers, prs[0]?.merged_at).map((i) => i.number),
  reverts: revertCommits(commits, prs.map((p) => p.number), subNumbers),
  evidenceDays: days.map((d) => Number(d.toFixed(2))),
  medianDays: median(days),
  maxDays: days.length ? Math.max(...days) : 0,
};

console.log(asJson ? JSON.stringify(stats, null, 2) : formatLine(epic, stats));
