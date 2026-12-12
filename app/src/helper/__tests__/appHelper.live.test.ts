/**
 * The live check of R6 (epic #137): sends the 12 asks of fixtures/appHelperAsks.ts to the real API and writes what the
 * helper proposed to a JSON report, for a reviewer to grade by eye. It costs real tokens, so it is skipped unless a key is set.
 * It never runs in `npm run verify` or CI (no key there).
 *
 *   cd app && ANTHROPIC_API_KEY=sk-... npx vitest run src/helper/__tests__/appHelper.live.test.ts
 *   Report: app/test-results/app-helper-live.json (or the path in APP_HELPER_REPORT).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { askHelper } from '../appHelper';
import { anthropicProvider } from '../anthropicProvider';
import { createMemoryKeyStore } from '../keyStore';
import { ASKS, fixtureLibrary, NOW } from './fixtures/appHelperAsks';

const key = process.env.ANTHROPIC_API_KEY;

describe.skipIf(!key)('app helper, live (12 asks)', () => {
  it('runs every ask and writes the report', { timeout: 20 * 60_000 }, async () => {
    const keys = createMemoryKeyStore();
    await keys.set('anthropic', key!);
    const provider = anthropicProvider(keys);
    const report: unknown[] = [];
    for (const ask of ASKS) {
      let n = 0;
      const out = await askHelper({ ask: ask.ask, state: fixtureLibrary(), provider, now: NOW, makeId: () => `live${++n}` });
      report.push({
        n: ask.n,
        ask: ask.ask,
        expected: ask.expected,
        needs: ask.needs,
        result: out.ok
          ? { text: out.text, rows: out.rows.map(({ name, input, summary, keep }) => ({ name, input, summary, keep })), dropped: out.dropped }
          : { error: out.code },
      });
    }
    const path = process.env.APP_HELPER_REPORT ?? 'test-results/app-helper-live.json';
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
    expect(report).toHaveLength(12);
  });
});
