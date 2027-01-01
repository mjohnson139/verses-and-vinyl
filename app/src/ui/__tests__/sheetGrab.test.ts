import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The owner, 2027-01-01: the Bars sheet had no handle. Each file that draws a sheet must draw a handle too.
describe('sheets', () => {
  it('each have a handle at the top', () => {
    const src = join(__dirname, '../..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.endsWith('ui/Sheet.tsx'));
    const sheets = files.filter((f) => /<Sheet\s/.test(readFileSync(join(src, f), 'utf8')));
    expect(sheets.length).toBeGreaterThan(10);
    expect(sheets.filter((f) => !/<SheetGrab|styles\.grab\b/.test(readFileSync(join(src, f), 'utf8')))).toEqual([]);
  });
});
