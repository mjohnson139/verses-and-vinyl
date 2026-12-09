import { expect, test as base } from '@playwright/test';
import { isAllowedUrl } from './allowedHosts';

// Every test records each request of its context (popups and workers too)
// and fails if one went to a host outside the allowed list.
export const test = base.extend<{ hostGuard: void }>({
  hostGuard: [
    async ({ context }, use) => {
      const urls: string[] = [];
      context.on('request', (request) => urls.push(request.url()));
      await use();
      const bad = urls.filter((url) => !isAllowedUrl(url));
      expect(bad, `Requests to hosts outside the allowed list:\n${bad.join('\n')}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
