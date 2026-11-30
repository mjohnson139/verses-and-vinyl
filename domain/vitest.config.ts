import { defineConfig } from 'vitest/config';

/*
 * The domain is the part of the app that can be wrong without anyone seeing
 * it: chord offsets, line splits and joins, linked sections, exports. Every
 * rule the prototype settled has a test here. Screens never hold rules.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts'],
    globals: true,
  },
});
