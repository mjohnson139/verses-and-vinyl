import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as domain from '../../index';

// scripts/domain-functions.json is read by scripts/check-action-path.mjs: it fails the build when app code calls an edit function.
const lists = JSON.parse(readFileSync(join(__dirname, '../../../../scripts/domain-functions.json'), 'utf8')) as { edit: string[]; readOnly: string[] };
const exported = Object.entries(domain)
  .filter(([, v]) => typeof v === 'function')
  .map(([k]) => k);

describe('scripts/domain-functions.json', () => {
  it('puts every function the domain exports in exactly one list (a new export must be classified)', () => {
    const listed = [...lists.edit, ...lists.readOnly];
    expect(exported.filter((n) => !listed.includes(n))).toEqual([]);
    expect(listed.filter((n) => lists.edit.includes(n) && lists.readOnly.includes(n))).toEqual([]);
  });

  it('names no function the domain no longer exports', () => {
    expect([...lists.edit, ...lists.readOnly].filter((n) => !exported.includes(n))).toEqual([]);
  });
});
