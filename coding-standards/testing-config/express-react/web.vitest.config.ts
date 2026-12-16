// Vitest for apps/web (coding-standards/testing.md). Assembled from the standards; do not edit here.
// Component and unit tests in jsdom; the API is mocked at the fetch boundary. Coverage >= 80%.

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/test/**/*.spec.{ts,tsx}', 'src/test/**/*.spec.{ts,tsx}'],
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/**/test/**', 'src/vite-env.d.ts'],
      reportsDirectory: '../../reports/coverage/web',
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
