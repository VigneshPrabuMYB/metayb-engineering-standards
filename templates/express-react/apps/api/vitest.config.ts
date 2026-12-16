// Metayb Vitest config for apps/api (coding-standards/testing.md). Assembled from the standards.
//   unit: src/**/test/*.spec.ts, in-process, no Docker  -> npm run test:unit (pre-push)
//   app:  test/**/*.spec.ts and *.boundary.spec.ts, the real app over HTTP (+ PostgreSQL for db-schema)
// Coverage >= 80% (lines, branches, functions, statements), checked by npm run verify.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // App tests start the real app and the fake login service; on a busy laptop that can take a while.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/test/**/*.spec.ts'],
          exclude: ['**/*.boundary.spec.ts', '**/node_modules/**'],
        },
      },
      {
        extends: true,
        test: { name: 'app', include: ['test/**/*.spec.ts', 'src/**/*.boundary.spec.ts'] },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // main.ts and openapi.ts only start the app or write a file; their parts are tested.
      exclude: ['src/main.ts', 'src/openapi.ts', 'src/generated/**', 'src/**/test/**'],
      reportsDirectory: '../../reports/coverage/api',
      reporter: ['text-summary', 'lcov'],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
