// Runs in the `decide` job of .github/workflows/eas-update.yml on pull_request
// events. Reads the event, asks GitHub for the open PRs, applies the preview
// lock (preview-lock-lib.mjs), sets the labels, and writes the job outputs:
// publish=true|false, sha, message. Needs GITHUB_TOKEN with pull-requests and
// issues write.
import fs from 'node:fs';
import { HOLD, WAIT, decide } from './preview-lock-lib.mjs';

const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;
const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));

async function gh(method, path, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && !(method === 'POST' && path.endsWith('/labels') && res.status === 422)) {
    throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

const shape = (p) => ({ number: p.number, sha: p.head.sha, title: p.title, labels: p.labels.map((l) => l.name) });
// Only PRs from this repository, not from forks or Dependabot: they get no EXPO_TOKEN.
const ours = (p) => p.head.repo?.full_name === repo && p.user?.login !== 'dependabot[bot]';

const openPrs = [];
for (let page = 1; ; page++) {
  const batch = await gh('GET', `/repos/${repo}/pulls?state=open&per_page=100&page=${page}`);
  openPrs.push(...batch.filter(ours).map(shape));
  if (batch.length < 100) break;
}

const result = decide({
  action: event.action,
  pr: shape(event.pull_request),
  removedLabel: event.label?.name,
  openPrs,
});

// The labels exist once; 422 means they already do.
await gh('POST', `/repos/${repo}/labels`, { name: HOLD, color: 'f97316', description: 'This PR is on the preview channel (V&V Preview). Remove to hand the channel on.' });
await gh('POST', `/repos/${repo}/labels`, { name: WAIT, color: 'fed7aa', description: 'This PR publishes to preview when the PR on it is merged or closed.' });
for (const [n, label] of result.remove) {
  await gh('DELETE', `/repos/${repo}/issues/${n}/labels/${encodeURIComponent(label)}`).catch((e) => console.log(`(label already gone) ${e.message}`));
}
for (const [n, label] of result.add) await gh('POST', `/repos/${repo}/issues/${n}/labels`, { labels: [label] });

console.log(result.note);
const out = [];
if (result.publish) {
  const { number, sha, title } = result.publish;
  // One line: titles are untrusted text and must not add output lines.
  const message = `PR #${number}: ${title.replace(/[\r\n]+/g, ' ')} (${sha.slice(0, 7)})`;
  out.push('publish=true', `sha=${sha}`, `message=${message}`);
} else {
  out.push('publish=false');
}
fs.appendFileSync(process.env.GITHUB_OUTPUT, `${out.join('\n')}\n`);
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Preview channel\n${result.note}\n`);
