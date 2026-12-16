// Metayb architecture rules for the express-react API (AGENTS.md rule 3, coding-standards/structure.md).
// Assembled from the standards. Run from the repository root: npm run arch (runs in apps/api).
//
//   - everything outside src/core imports core only through its public entry, src/core/index.ts
//   - a feature never imports another feature; core never imports features
//   - src/shared is pure: no core, no features, no I/O
//   - the generated database client is used only by src/core/db and repositories
//   - no circular dependencies

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'core-via-public-entry',
      severity: 'error',
      comment: 'Import core from src/core/index.ts only, so core can change inside without breaking features.',
      from: { path: '^src/', pathNot: '^src/core/|^src/generated/' },
      to: { path: '^src/core/', pathNot: '^src/core/index\\.ts$' },
    },
    {
      name: 'no-cross-feature',
      severity: 'error',
      comment: 'A feature never imports another feature. Share through src/shared (pure) or an event.',
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/', pathNot: '^src/modules/$1/' },
    },
    {
      name: 'core-not-to-features',
      severity: 'error',
      comment: 'src/core never depends on features or on the app that lists them.',
      from: { path: '^src/core/' },
      to: { path: '^src/(?:modules|health)/|^src/[^/]+\\.ts$' },
    },
    {
      name: 'shared-is-pure',
      severity: 'error',
      comment: 'src/shared holds pure helpers: no core, no features, no I/O.',
      from: { path: '^src/shared/' },
      to: {
        path: '^src/(?:core|modules)/|^(?:node:)?(?:fs|fs/promises|http|https|http2|net|tls|dgram|dns|child_process|cluster|worker_threads|os|process)$',
      },
    },
    {
      name: 'db-client-only-in-repositories',
      severity: 'error',
      comment: 'Only src/core/db and feature repositories use the database client.',
      from: { path: '^src/', pathNot: '^src/core/db/|\\.repository\\.ts$|^src/generated/' },
      to: { path: '^src/generated/prisma/' },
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
      from: { path: '^src/', pathNot: '/test/|\\.spec\\.ts$' },
      to: { path: '/test/|\\.spec\\.ts$|^test/' },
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
    doNotFollow: { path: ['node_modules', '^src/generated/'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'node', 'default', 'types'],
      extensions: ['.ts', '.js', '.cjs', '.mjs', '.d.ts', '.json'],
    },
  },
};
