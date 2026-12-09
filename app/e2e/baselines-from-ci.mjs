#!/usr/bin/env node
// Writes the screenshots from a failed CI e2e job as the new visual baselines.
// Use: node app/e2e/baselines-from-ci.mjs <job-id>   (read app/e2e/README.md first)
// The job id is the number after /job/ in the e2e job's URL. Needs the `gh` CLI.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const job = process.argv[2];
if (!/^\d+$/.test(job ?? '')) {
  console.error('Use: node app/e2e/baselines-from-ci.mjs <job-id>');
  process.exit(1);
}
const repo = process.env.GITHUB_REPOSITORY || 'mjohnson139/verses-and-vinyl';
const log = execFileSync('gh', ['api', `repos/${repo}/actions/jobs/${job}/logs`], {
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024,
});
const dir = join(dirname(fileURLToPath(import.meta.url)), '__screenshots__', 'visual.spec.ts');
let count = 0;
for (const line of log.split('\n')) {
  const m = line.match(/VV-BASELINE (\S+\.png) ([A-Za-z0-9+/=]+)\s*$/);
  if (!m || line.includes('base64 -w0')) continue;
  writeFileSync(join(dir, m[1]), Buffer.from(m[2], 'base64'));
  console.log(`wrote ${m[1]}`);
  count += 1;
}
if (!count) {
  console.error('No screenshots in that job log. Use the id of a failed e2e job.');
  process.exit(1);
}
