import { defineConfig } from 'vitest/config';

/*
 * Unit tests run in node and cannot render a component. That is deliberate:
 * rules live in the domain package (../domain) or in pure modules under
 * src/ with no React imports, and are tested here. Screens are checked by a
 * Playwright smoke against the web export once there are screens.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts'],
    globals: true,
    passWithNoTests: true,
  },
});
