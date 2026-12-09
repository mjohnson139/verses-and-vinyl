// Pure counting logic for the epic scorecard. No network, no gh. Fed by epic-scorecard.mjs.

const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:[\w.-]+\/[\w.-]+)?#(\d+)/gi;

/** Issue numbers that a PR body closes ("Closes #12", "fixes owner/repo#12"). */
export function closedNumbers(body) {
  return [...(body ?? '').matchAll(CLOSES)].map((m) => Number(m[1]));
}

/** Every "#n" mentioned in a text. */
export function mentionedNumbers(text) {
  return [...(text ?? '').matchAll(/#(\d+)\b/g)].map((m) => Number(m[1]));
}

/** PRs merged to main whose body closes a sub-issue of the epic, oldest merge first. */
export function mergedEpicPrs(pulls, subNumbers) {
  const subs = new Set(subNumbers);
  return pulls
    .filter((p) => p.merged_at && (p.base?.ref ?? 'main') === 'main')
    .filter((p) => closedNumbers(p.body).some((n) => subs.has(n)))
    .sort((a, b) => Date.parse(a.merged_at) - Date.parse(b.merged_at));
}

const isFix = (issue) =>
  (issue.labels ?? []).some((l) => (typeof l === 'string' ? l : l.name) === 'fix') ||
  /^fix\b/i.test(issue.title ?? '');

/**
 * Escaped bugs: issues (not PRs) labelled `fix` or titled `fix...`, opened after the
 * first merged sub-issue PR, that are sub-issues of the epic or mention the epic or
 * one of its sub-issues (#n) in the body.
 */
export function escapedBugs(issues, epic, subNumbers, firstMergedAt) {
  if (!firstMergedAt) return [];
  const related = new Set([epic, ...subNumbers]);
  const since = Date.parse(firstMergedAt);
  return issues
    .filter((i) => !i.pull_request && i.number !== epic && isFix(i))
    .filter((i) => Date.parse(i.created_at) > since)
    .filter((i) => related.has(i.number) || mentionedNumbers(i.body).some((n) => related.has(n)))
    .sort((a, b) => a.number - b.number);
}

/**
 * Reverts: commits on main whose subject starts with `Revert "` and whose message
 * (subject or body) names a PR of the epic (#n) or one of its sub-issues. A squash
 * merge subject ends in "(#<pr>)", so the reverted PR number is in the revert subject.
 */
export function revertCommits(commits, prNumbers, subNumbers) {
  const related = new Set([...prNumbers, ...subNumbers]);
  return commits
    .filter((c) => c.commit.message.startsWith('Revert "'))
    .filter((c) => mentionedNumbers(c.commit.message).some((n) => related.has(n)))
    .map((c) => c.sha);
}

/** Days from "ready for review" (last such event before the merge, else created_at) to merge. */
export function evidenceDays(pull, timeline) {
  const merged = Date.parse(pull.merged_at);
  const ready = (timeline ?? [])
    .filter((e) => e.event === 'ready_for_review' && Date.parse(e.created_at) <= merged)
    .map((e) => Date.parse(e.created_at))
    .sort((a, b) => b - a)[0];
  return Math.max(0, (merged - (ready ?? Date.parse(pull.created_at))) / 86400000);
}

export function median(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function formatLine(epic, s) {
  const d = (n) => n.toFixed(1);
  return `Scorecard #${epic}: ${s.prs.length} PRs merged · escaped bugs ${s.escapedBugs.length} · reverts ${s.reverts.length} · evidence→decision median ${d(s.medianDays)} d, max ${d(s.maxDays)} d`;
}
