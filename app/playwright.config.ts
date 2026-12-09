import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 4173);

// Serves the already-exported app/dist (npm run export:web); builds nothing.
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  reporter: [['list'], ['html', { open: 'never' }]],
  // No platform suffix: CI and the sandbox both run Linux Chromium (e2e/README.md).
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  expect: {
    // Anti-aliasing noise passes. A 4 px layout shift fails.
    toHaveScreenshot: { maxDiffPixels: 600, threshold: 0.2 },
  },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'on-first-retry',
    // The browser sees only e2e/fonts, with fixed rendering, so screenshots match on every machine.
    launchOptions: { env: { ...process.env, FONTCONFIG_FILE: join(__dirname, 'e2e', 'fonts', 'fonts.conf') } },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: 'node e2e/serve-dist.mjs',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    env: { E2E_PORT: String(port) },
  },
});
