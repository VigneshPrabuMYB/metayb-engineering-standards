// Metayb Jest config for node-nestjs (coding-standards/testing.md).
//   unit: src/**/test/*.spec.ts, in-process, no Docker  -> npm run test:unit (pre-push)
//   app:  test/**/*.spec.ts and *.boundary.spec.ts, the real app over HTTP (+ PostgreSQL for db-schema)
// Coverage >= 80% (lines, branches, functions, statements) for the whole project, checked by npm run verify.
// TypeScript is compiled by SWC with decorator metadata (NestJS dependency injection needs it).

/** @type {[string, Record<string, unknown>]} */
const swc = [
  '@swc/jest',
  {
    jsc: {
      parser: { syntax: 'typescript', decorators: true },
      transform: { legacyDecorator: true, decoratorMetadata: true },
      target: 'es2023',
      keepClassNames: true,
    },
    module: { type: 'commonjs' },
    sourceMaps: 'inline',
  },
];

// NestJS 12 is ESM-only; the app is CommonJS. Jest loads Nest through require(esm), which needs
// Node's --experimental-vm-modules flag: always run Jest through the npm scripts (npm test, ...).
const common = {
  testEnvironment: 'node',
  setupFiles: ['reflect-metadata'],
  moduleFileExtensions: ['ts', 'js', 'cjs', 'json'],
  transform: { '^.+\\.ts$': swc },
};

/** @type {import('jest').Config} */
module.exports = {
  // App tests start the real app and the fake login service; on a busy laptop that can pass Jest's 5 s.
  testTimeout: 30_000,
  projects: [
    {
      ...common,
      displayName: 'unit',
      testMatch: ['<rootDir>/src/**/test/**/*.spec.ts'],
      testPathIgnorePatterns: ['/node_modules/', '\\.boundary\\.spec\\.ts$'],
    },
    {
      ...common,
      displayName: 'app',
      testMatch: ['<rootDir>/test/**/*.spec.ts', '<rootDir>/src/**/*.boundary.spec.ts'],
    },
  ],
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/generated/**', '!src/**/test/**'],
  coverageDirectory: 'reports/coverage',
  coverageReporters: ['text-summary', 'lcov'],
  coverageThreshold: { global: { lines: 80, branches: 80, functions: 80, statements: 80 } },
};
