import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/fixtures/**/*.test.ts'],
    exclude: ['node_modules', 'tests/e2e/**'],
    testTimeout: 10_000,
  },
});
