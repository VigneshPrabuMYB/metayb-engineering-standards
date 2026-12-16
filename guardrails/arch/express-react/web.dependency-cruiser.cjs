// Metayb architecture rules for the express-react web app (coding-standards/structure.md).
// Assembled from the standards. Run from the repository root: npm run arch (runs in apps/web).
//
//   - everything outside src/core imports core only through its public entry, src/core/index.ts
//   - a feature never imports another feature; core never imports features or the app
//   - application code never imports tests; no circular dependencies

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'core-via-public-entry',
      severity: 'error',
      comment: 'Import core from src/core/index.ts only, so core can change inside without breaking features.',
      from: { path: '^src/', pathNot: '^src/core/' },
      to: { path: '^src/core/', pathNot: '^src/core/index\\.ts$' },
    },
    {
      name: 'no-cross-feature',
      severity: 'error',
      comment: 'A feature never imports another feature. Share through src/core or a pure helper.',
      from: { path: '^src/features/([^/]+)/' },
      to: { path: '^src/features/', pathNot: '^src/features/$1/' },
    },
    {
      name: 'core-not-to-features',
      severity: 'error',
      comment: 'src/core never depends on features or on the app that lists them.',
      from: { path: '^src/core/' },
      to: { path: '^src/features/|^src/[^/]+\\.tsx?$' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular imports make start-up order fragile. Extract the shared part.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-test',
      severity: 'error',
      comment: 'Application code never imports test code.',
      from: { path: '^src/', pathNot: '/test/|\\.spec\\.tsx?$' },
      to: { path: '/test/|\\.spec\\.tsx?$' },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment: 'An import that cannot be resolved is a typo or a missing dependency.',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'browser', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.d.ts', '.json'],
    },
  },
};
