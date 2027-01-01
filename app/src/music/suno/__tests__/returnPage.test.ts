import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RETURN_SCHEMES, returnUrl } from '../config';
import type { ReturnApp } from '../config';

const page = (app: ReturnApp) => readFileSync(new URL(`../../../../../docs/site/suno/${app}/index.html`, import.meta.url), 'utf8');

describe('the sign-in return pages (#242)', () => {
  for (const app of Object.keys(RETURN_SCHEMES) as ReturnApp[]) {
    it(`${app}: opens only its own app with the query, takes the code out of the address, and loads nothing`, () => {
      const html = page(app);
      const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
      const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!;
      for (const part of [script, style]) expect(html).toContain(`'sha256-${createHash('sha256').update(part).digest('base64')}'`);
      expect(html).not.toMatch(/https?:\/\//);
      const el = { href: '' };
      const location = { search: '?code=a%26b&state=c', pathname: `/suno/${app}`, href: '' };
      const shown: string[] = [];
      new Function('location', 'document', 'history', script)(location, { getElementById: () => el }, { replaceState: (_: unknown, __: string, p: string) => shown.push(p) });
      expect(location.href).toBe(`${RETURN_SCHEMES[app]}://suno?code=a%26b&state=c`);
      expect(el.href).toBe(location.href);
      expect(shown).toEqual([`/suno/${app}`]);
      expect(returnUrl(app)).toMatch(new RegExp(`^https://[^/]+/suno/${app}$`));
    });
  }
});
