import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// An escaped bug becomes a check (dev-process, "Verification and success rubrics"): on iPhone an underline under a
// changed setting broke around descenders and touched the letters (2026-12-24). The demo row must not use one.
describe('demo row marks (#207, R8)', () => {
  it('marks a changed setting without an underline', () => {
    const src = readFileSync(join(__dirname, '..', 'DemoRow.tsx'), 'utf8');
    expect(src).not.toMatch(/textDecorationLine:\s*'underline'/);
  });
});
