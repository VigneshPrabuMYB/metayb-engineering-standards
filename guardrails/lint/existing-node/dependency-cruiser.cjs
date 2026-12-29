// The standards' architecture rules for an existing project (metayb add, v0.1.2). Assembled from the
// standards; do not edit. Run by `npm run lint:standards` with the tools in .metayb/lint. Only rules
// that hold for any layout: no import cycles, and app code never imports test code. Cycles the
// project had when the rules came in are recorded once in .metayb/arch-known-violations.json.

const { existsSync } = require('node:fs');

const TEST = '(^|/)(test|tests|__tests__|__mocks__|e2e|cypress)/|\\.(spec|test|stories)\\.[cm]?[jt]sx?$';

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'Import cycles: modules that need each other load half-initialised and are hard to test or split.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-test-code-in-app',
      comment: 'App code imports test helpers, fixtures or mocks, which then ship to production.',
      severity: 'error',
      from: { pathNot: TEST },
      to: { path: TEST },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(node_modules|dist|build|out|coverage|generated|__generated__|vendor|public|reports)/|(^|/)\\.[^/]+/' },
    // Type-only imports are left out: they disappear at build time and make harmless cycles.
    tsPreCompilationDeps: false,
    ...(existsSync('tsconfig.json') ? { tsConfig: { fileName: 'tsconfig.json' } } : {}),
  },
};
