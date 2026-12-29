// Tests for the checks `npm run verify` runs: pinned versions, dependency audit, licences, todo tests,
// and the verify runner itself.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checkPinned } from '../check-pinned.mjs';
import { auditProblems } from '../check-audit.mjs';
import { licenceAllowed, licenceProblems, productionPackages } from '../check-licences.mjs';
import { findTodoTests, isTestFile } from '../check-todo-tests.mjs';
import { runSteps } from '../verify.mjs';

// ---------- pinned versions ----------

test('pinned: exact versions only, and a lockfile is required', () => {
  const pkg = {
    dependencies: { a: '1.2.3', b: '^1.2.3', c: '~1.2.3', d: '*', e: 'latest', f: '1.x', g: '>=1 <2' },
    devDependencies: { h: '2.0.0-rc.1', i: 'npm:other@3.1.0', j: 'github:org/repo', k: 'file:../local', l: 'npm:other@^3' },
  };
  const problems = checkPinned(pkg, ['package-lock.json']);
  assert.deepEqual(
    problems.map((p) => p.split(':')[0]),
    ['dependencies.b', 'dependencies.c', 'dependencies.d', 'dependencies.e', 'dependencies.f', 'dependencies.g', 'devDependencies.j', 'devDependencies.l'],
  );
  assert.match(checkPinned({ dependencies: { a: '1.0.0' } }, []).join(), /lockfile/);
  const overrides = { overrides: { effect: '3.22.6', loose: '^1.0.0', parent: { '.': '2.0.0', child: '~1.0.0' } } };
  assert.deepEqual(
    checkPinned(overrides, ['package-lock.json']).map((p) => p.split(':')[0]),
    ['overrides.loose', 'overrides.parent.child'],
  );
  assert.deepEqual(checkPinned({ dependencies: { a: '1.0.0' } }, ['pnpm-lock.yaml']), []);
});

// ---------- dependency audit ----------

test('audit: high and critical advisories fail; lower ones do not', () => {
  const report = {
    vulnerabilities: {
      lodash: { name: 'lodash', severity: 'critical', via: [{ title: 'Prototype Pollution' }], fixAvailable: true },
      qs: { name: 'qs', severity: 'high', via: ['express'], fixAvailable: false },
      ms: { name: 'ms', severity: 'moderate', via: [{ title: 'ReDoS' }], fixAvailable: true },
    },
    metadata: { vulnerabilities: { critical: 1, high: 1, moderate: 1, low: 0, info: 0, total: 3 } },
  };
  const problems = auditProblems(report);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /lodash \(critical\): Prototype Pollution; fix available/);
  assert.match(problems[1], /qs \(high\): via express; no fix yet/);
  assert.deepEqual(auditProblems({ vulnerabilities: {}, metadata: { vulnerabilities: { total: 0 } } }), []);
});

test('audit: an audit that could not run fails instead of passing', () => {
  assert.match(auditProblems({ error: { code: 'ENOTFOUND', summary: 'request to registry failed' } }).join(), /could not run/);
  assert.match(auditProblems(undefined).join(), /could not run/);
});

// ---------- licences ----------

const ALLOWED = ['MIT', 'ISC', 'Apache-2.0', 'BSD-3-Clause', 'CC0-1.0'];

test('licence expressions: OR needs one allowed licence, AND needs all, WITH uses the base licence', () => {
  assert.ok(licenceAllowed('MIT', ALLOWED));
  assert.ok(licenceAllowed('(MIT OR GPL-3.0)', ALLOWED));
  assert.ok(licenceAllowed('Apache-2.0 AND MIT', ALLOWED));
  assert.ok(licenceAllowed('MIT and ISC', ALLOWED));
  assert.ok(licenceAllowed('Apache-2.0 WITH LLVM-exception', ALLOWED));
  assert.ok(licenceAllowed('(MIT OR CC0-1.0)', ALLOWED));
  assert.ok(!licenceAllowed('MIT AND GPL-3.0', ALLOWED));
  assert.ok(!licenceAllowed('GPL-3.0-or-later', ALLOWED));
  assert.ok(!licenceAllowed('SEE LICENSE IN LICENSE.txt', ALLOWED));
  assert.ok(!licenceAllowed('', ALLOWED));
  assert.ok(!licenceAllowed('(MIT', ALLOWED));
});

// A lockfile (v3) where the app depends on `a`; `a` needs `b` (nested copy) and has an optional peer `p`;
// `devtool` is a devDependency that pulls `elk`; `c` is hoisted and shared.
const LOCK = {
  lockfileVersion: 3,
  packages: {
    '': { name: 'app', dependencies: { a: '1.0.0' }, devDependencies: { devtool: '1.0.0' } },
    'node_modules/a': {
      version: '1.0.0',
      license: 'MIT',
      dependencies: { b: '2.0.0', c: '1.0.0' },
      peerDependencies: { p: '1.0.0' },
      peerDependenciesMeta: { p: { optional: true } },
    },
    'node_modules/a/node_modules/b': { version: '2.0.0', licenses: undefined },
    'node_modules/b': { version: '1.0.0', license: 'GPL-3.0', dev: true },
    'node_modules/c': { version: '1.0.0', license: 'EPL-2.0' },
    'node_modules/p': { version: '1.0.0', license: 'AGPL-3.0', devOptional: true },
    'node_modules/devtool': { version: '1.0.0', license: 'MIT', dev: true, dependencies: { elk: '1.0.0' } },
    'node_modules/elk': { version: '1.0.0', license: 'EPL-2.0', dev: true },
  },
};

test('licences: only production packages are checked (decided 2026-12-09), resolved like Node does', () => {
  assert.deepEqual([...productionPackages(LOCK).keys()].sort(), ['node_modules/a', 'node_modules/a/node_modules/b', 'node_modules/c']);
});

test('licences: a disallowed or missing licence fails unless excepted with a reason', () => {
  const readPackageJson = (path) => (path === 'node_modules/a/node_modules/b' ? { licenses: [{ type: 'MIT' }] } : undefined);
  const problems = licenceProblems({ lock: LOCK, allowed: ALLOWED, exceptions: [], readPackageJson });
  assert.deepEqual(problems, ['c@1.0.0: EPL-2.0 is not on the allowed list']);

  const excepted = licenceProblems({
    lock: LOCK,
    allowed: ALLOWED,
    exceptions: [{ package: 'c', licence: 'EPL-2.0', reason: 'reviewed by legal' }],
    readPackageJson,
  });
  assert.deepEqual(excepted, []);

  const missing = licenceProblems({ lock: LOCK, allowed: ALLOWED, exceptions: [], readPackageJson: () => undefined });
  assert.match(missing.join('\n'), /b@2.0.0: no licence declared/);
});

test('licences: per-platform builds of one package are shown as one line; the baseline keeps one per package (v0.1.2)', async () => {
  const { groupLicenceLines } = await import('../check-licences.mjs');
  const lines = [
    'lightningcss@1.30.1: MPL-2.0 is not on the allowed list',
    'lightningcss-darwin-arm64@1.30.1: MPL-2.0 is not on the allowed list',
    'lightningcss-linux-x64-gnu@1.30.1: MPL-2.0 is not on the allowed list',
    'lightningcss-win32-x64-msvc@1.30.1: MPL-2.0 is not on the allowed list',
    '@img/sharp-libvips-linux-x64@1.2.0: LGPL-3.0-or-later is not on the allowed list',
    '@img/sharp-libvips-darwin-arm64@1.2.0: LGPL-3.0-or-later is not on the allowed list',
    'left-pad@1.0.0: no licence declared',
  ];
  assert.deepEqual(groupLicenceLines(lines), [
    'lightningcss@1.30.1 and 3 platform builds (darwin-arm64, linux-x64-gnu, win32-x64-msvc): MPL-2.0 is not on the allowed list',
    '@img/sharp-libvips@1.2.0, 2 platform builds (darwin-arm64, linux-x64): LGPL-3.0-or-later is not on the allowed list',
    'left-pad@1.0.0: no licence declared',
  ]);
});

test('licences: an exception needs a reason and must name the licence actually found', () => {
  const readPackageJson = () => ({ license: 'MIT' });
  const noReason = licenceProblems({ lock: LOCK, allowed: ALLOWED, exceptions: [{ package: 'c', licence: 'EPL-2.0' }], readPackageJson });
  assert.match(noReason.join('\n'), /exception for c has no reason/);
  const stale = licenceProblems({ lock: LOCK, allowed: ALLOWED, exceptions: [{ package: 'c', licence: 'MPL-2.0', reason: 'x' }], readPackageJson });
  assert.match(stale.join('\n'), /c@1.0.0: EPL-2.0 is not on the allowed list/);
});

// ---------- todo tests ----------

test('todo tests: npm run verify fails on any it.todo / test.todo (decided 2026-12-09)', () => {
  const found = findTodoTests([
    { path: 'src/modules/notes/test/notes.get.boundary.spec.ts', text: "it.todo('[notes.get][inputs] rejects a bad id');\nit('ok', () => {});\n  test.todo ('x')" },
    { path: 'src/core/auth/test/policy.spec.ts', text: "it('mentions todo in a name', () => {});" },
  ]);
  assert.deepEqual(found, ['src/modules/notes/test/notes.get.boundary.spec.ts:1', 'src/modules/notes/test/notes.get.boundary.spec.ts:3']);
});

test('no pending tests: page boundary tests (.tsx) are searched too', () => {
  assert.ok(isTestFile('apps/web/src/features/notes/test/notes.list-page.boundary.spec.tsx'));
  assert.ok(isTestFile('apps/api/src/modules/notes/test/notes.get.boundary.spec.ts'));
  assert.ok(isTestFile('src/x.test.jsx'));
  assert.equal(isTestFile('apps/web/src/features/notes/notes-page.tsx'), false);
});

// ---------- verify runner ----------

test('verify: runs every step, reports each result and fails if any step failed', () => {
  const ran = [];
  const result = runSteps(
    [
      { name: 'typecheck', script: 'typecheck' },
      { name: 'tests', script: 'test:cov' },
      { name: 'licences', script: 'check:licences' },
    ],
    (script) => (ran.push(script), script === 'test:cov' ? 1 : 0),
  );
  assert.deepEqual(ran, ['typecheck', 'test:cov', 'check:licences'], 'keeps going after a failure');
  assert.equal(result.ok, false);
  assert.deepEqual(
    result.results.map((r) => [r.name, r.ok]),
    [
      ['typecheck', true],
      ['tests', false],
      ['licences', true],
    ],
  );
});

test('verify: a step whose script the project does not define is reported as SKIP, not run (existing projects)', () => {
  const ran = [];
  const result = runSteps(
    [
      { name: 'type check', script: 'typecheck' },
      { name: 'licences', script: 'check:licences' },
    ],
    (script) => (ran.push(script), 0),
    { 'check:licences': 'node .metayb/checks/check-licences.mjs' },
  );
  assert.deepEqual(ran, ['check:licences']);
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.results.map((r) => [r.name, r.ok, r.skipped]),
    [
      ['type check', true, true],
      ['licences', true, false],
    ],
  );
});

test("verify: an existing project's own script stands in for a missing one, and the summary says so", () => {
  const ran = [];
  const result = runSteps(
    [{ name: 'all tests + coverage >= 80%', script: 'test:coverage', or: ['test'], fallbackName: 'all tests (coverage not checked)' }],
    (script) => (ran.push(script), 0),
    { test: 'jest' },
  );
  assert.deepEqual(ran, ['test']);
  assert.deepEqual(
    result.results.map((r) => [r.ok, r.skipped, r.ran]),
    [[true, false, 'test']],
  );
  // The summary must not claim coverage when only the project's tests ran (v0.1.2).
  assert.equal(result.results[0].label, 'all tests (coverage not checked)');
});

test("verify: npm's placeholder test script is SKIP, not a failing test step (v0.1.2)", () => {
  const ran = [];
  const result = runSteps(
    [{ name: 'all tests + coverage >= 80%', script: 'test:coverage', or: ['test'], fallbackName: 'all tests (coverage not checked)' }],
    (script) => (ran.push(script), 1),
    { test: 'echo "Error: no test specified" && exit 1' },
  );
  assert.deepEqual(ran, []);
  assert.equal(result.ok, true);
  assert.equal(result.results[0].skipped, true);
  assert.match(result.results[0].why, /placeholder/);
});

test('verify: a step that already failed when the standards were added is WARN, not FAIL; a new failure fails (v0.1.2)', () => {
  const steps = [
    { name: 'lint', script: 'lint' },
    { name: 'type check', script: 'typecheck' },
    { name: 'licences', script: 'check:licences' },
  ];
  const scripts = { lint: 'eslint .', typecheck: 'tsc', 'check:licences': 'node x' };
  const known = runSteps(steps, (s) => (s === 'lint' ? 1 : 0), scripts, { failingBefore: ['lint'] });
  assert.equal(known.ok, true);
  assert.deepEqual(
    known.results.map((r) => [r.script, r.ok, r.warned ?? false]),
    [
      ['lint', true, true],
      ['typecheck', true, false],
      ['check:licences', true, false],
    ],
  );
  const fresh = runSteps(steps, (s) => (s === 'typecheck' ? 1 : 0), scripts, { failingBefore: ['lint'] });
  assert.equal(fresh.ok, false, 'type check passed when the standards were added');
  // The standards' own checks are never excused this way: they have their own baseline.
  const own = runSteps(steps, (s) => (s === 'check:licences' ? 1 : 0), scripts, { failingBefore: ['check:licences'] });
  assert.equal(own.ok, false);
});

test("verify: which project steps fail today is what add records (the project's own scripts only)", async () => {
  const { failingProjectSteps } = await import('../verify.mjs');
  const results = [
    { script: 'lint', ran: 'lint', ok: false, skipped: false },
    { script: 'test:coverage', ran: 'test', ok: false, skipped: false },
    { script: 'typecheck', ok: true, skipped: true },
    { script: 'check:audit', ran: 'check:audit', ok: false, skipped: false },
  ];
  assert.deepEqual(failingProjectSteps(results), ['lint', 'test:coverage']);
});

// ---------- TLS settings outside the code (from the MYB SD toolkit's tls-config guard) ----------

import { tlsProblems } from '../check-tls.mjs';

test('tls: TLS checking switched off in scripts, env examples, Docker, YAML or .npmrc fails', () => {
  const off = ['NODE', 'TLS', 'REJECT', 'UNAUTHORIZED'].join('_'); // built at runtime, like test secrets
  const files = [
    { path: 'package.json', text: `{\n  "scripts": { "start": "${off}=0 node dist/main.js" }\n}` },
    { path: 'apps/api/package.json', text: `{ "scripts": { "dev": "node x.js" } }` },
    { path: '.npmrc', text: 'save-exact=true\nstrict-ssl=false\n' },
    { path: 'apps/api/env.example', text: `PORT=3000\n${off}=0\n` },
    { path: 'docker-compose.yml', text: `services:\n  api:\n    environment:\n      ${off}: "0"\n` },
    { path: 'Dockerfile', text: `ENV ${off}=1\n` },
    { path: 'src/client.ts', text: `process.env.${off} = '0';` }, // code: the lint rule's job
    { path: 'node_modules/x/package.json', text: `"${off}=0"` },
  ];
  assert.deepEqual(
    tlsProblems(files).map((p) => p.split('  ')[0]),
    ['package.json:2', '.npmrc:2', 'apps/api/env.example:2', 'docker-compose.yml:4'],
  );
});

test('tls: an app setting that turns off certificate checks in an env example or YAML fails too (v0.1.2)', () => {
  const files = [
    { path: '.env.example', text: 'DB_SSL=true\nDB_SSL_REJECT_UNAUTHORIZED=false\nREDIS_REJECT_UNAUTHORIZED=0\n' },
    { path: 'env.example', text: 'DATABASE_URL=postgresql://u:p@db:5432/app?sslmode=no-verify\nPGSSLMODE=no-verify\n' },
    { path: 'config/db.yml', text: 'ssl:\n  rejectUnauthorized: false\n' },
    { path: '.env.sample', text: 'DB_SSL_REJECT_UNAUTHORIZED=true\nSSL_MODE=verify-full\n' },
    { path: 'src/db.js', text: 'ssl: { rejectUnauthorized: false }' }, // code: the standards lint's job
  ];
  assert.deepEqual(
    tlsProblems(files).map((p) => p.split('  ')[0]),
    ['.env.example:2', '.env.example:3', 'env.example:1', 'env.example:2', 'config/db.yml:2'],
  );
});

// ---------- dependency policy: banned packages, floors, shadowed built-ins ----------

import { dependencyPolicyProblems } from '../check-dependency-policy.mjs';

const POLICY = {
  vetted_on: '2026-12-07',
  banned: { xlsx: 'SheetJS: frozen on npm with known vulnerabilities' },
  floors: { multer: '2.5.0', axios: '1.21.0' },
  shadows_builtin: ['crypto', 'fs'],
};

// Workspaces: the root and apps/api declare dependencies; everything installed is under node_modules/.
const POLICY_LOCK = {
  lockfileVersion: 3,
  packages: {
    '': { name: 'app', workspaces: ['apps/*'], devDependencies: { prettier: '3.0.0' } },
    'apps/api': { name: 'api', dependencies: { multer: '2.4.0', crypto: '1.0.1', reporter: '1.0.0' } },
    'node_modules/api': { resolved: 'apps/api', link: true },
    'node_modules/multer': { version: '2.4.0' },
    'node_modules/crypto': { version: '1.0.1' },
    'node_modules/reporter': { version: '1.0.0', dependencies: { xlsx: '0.18.5', axios: '1.22.0' } },
    'node_modules/reporter/node_modules/xlsx': { version: '0.18.5' },
    'node_modules/axios': { version: '1.22.0' },
    'node_modules/other/node_modules/axios': { version: '1.20.0' },
    'node_modules/prettier': { version: '3.0.0', dev: true },
  },
};

test('dependency policy: banned and below-floor packages fail anywhere in the tree; shadowing only for direct ones', () => {
  const { problems } = dependencyPolicyProblems({ lock: POLICY_LOCK, policy: POLICY, exceptions: [], today: new Date('2026-12-14') });
  assert.deepEqual(problems.sort(), [
    "axios@1.20.0 (node_modules/other/node_modules/axios) is below the floor 1.21.0",
    "crypto is a direct dependency that shadows a Node built-in module: use node:crypto",
    "multer@2.4.0 (node_modules/multer) is below the floor 2.5.0",
    "xlsx@0.18.5 (node_modules/reporter/node_modules/xlsx) is not allowed: SheetJS: frozen on npm with known vulnerabilities",
  ]);
});

test('dependency policy: an exception needs a reason; old floors give a warning, not a failure', () => {
  const exceptions = [{ package: 'xlsx', reason: 'read-only import of trusted files, reviewed' }, { package: 'crypto' }];
  const { problems, warnings } = dependencyPolicyProblems({ lock: POLICY_LOCK, policy: POLICY, exceptions, today: new Date('2027-04-01') });
  assert.ok(!problems.some((p) => p.startsWith('xlsx@')), 'excepted with a reason');
  assert.ok(problems.includes('exception for crypto has no reason'));
  assert.ok(problems.some((p) => p.startsWith('crypto is a direct dependency')), 'an exception without a reason does not apply');
  assert.match(warnings.join(), /vetted on 2026-12-07, 115 days ago/);
});

test('dependency policy: the standards data file parses and lists what the check expects', async () => {
  const { readYamlFile } = (await import('node:module')).createRequire(import.meta.url)('../lib/project.cjs');
  const policy = readYamlFile(new URL('../../dependencies/policy.yml', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  assert.match(policy.vetted_on, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Object.keys(policy.banned).includes('xlsx'));
  assert.equal(policy.floors.multer, '2.5.0');
  assert.ok(policy.shadows_builtin.includes('crypto'));
});

// ---------- npm workspaces (R17: apps/api and apps/web in one template) ----------

import { pinnedProblemsAcross, workspaceDirs } from '../check-pinned.mjs';

const WORKSPACE_LOCK = {
  lockfileVersion: 3,
  packages: {
    '': { name: 'app', workspaces: ['apps/*'], devDependencies: { eslint: '10.0.0' } },
    'apps/api': { name: 'api', dependencies: { express: '5.0.0' }, devDependencies: { vitest: '5.0.0' } },
    'apps/web': { name: 'web', dependencies: { react: '19.0.0' } },
    'node_modules/api': { resolved: 'apps/api', link: true },
    'node_modules/web': { resolved: 'apps/web', link: true },
    'node_modules/express': { version: '5.0.0', dependencies: { qs: '6.0.0' } },
    'node_modules/qs': { version: '6.0.0' },
    'apps/web/node_modules/react': { version: '19.0.0' },
    'node_modules/vitest': { version: '5.0.0', dev: true },
    'node_modules/eslint': { version: '10.0.0', dev: true },
  },
};

test('licences: with workspaces, every workspace production dependency is checked; dev tools are not', () => {
  assert.deepEqual([...productionPackages(WORKSPACE_LOCK).keys()].sort(), [
    'apps/web/node_modules/react',
    'node_modules/express',
    'node_modules/qs',
  ]);
});

test('pinned: every workspace package.json is checked, and problems name the file', () => {
  const files = [
    { file: 'package.json', pkg: { devDependencies: { eslint: '10.0.0' }, workspaces: ['apps/*'] } },
    { file: 'apps/api/package.json', pkg: { dependencies: { express: '^5.0.0' } } },
    { file: 'apps/web/package.json', pkg: { dependencies: { react: '19.0.0' } } },
  ];
  assert.deepEqual(pinnedProblemsAcross(files, ['package-lock.json']), [
    'apps/api/package.json: dependencies.express: "^5.0.0" is not an exact version (use npm install --save-exact)',
  ]);
  assert.deepEqual(pinnedProblemsAcross(files.slice(0, 1), []), ['package.json: no lockfile: run npm install and commit package-lock.json']);
});

test('pinned: workspace globs expand to the folders that have a package.json', () => {
  const exists = (p) => ['apps/api/package.json', 'apps/web/package.json', 'tools/x/package.json'].includes(p);
  const list = (dir) => (dir === 'apps' ? ['api', 'web', 'notes.md'] : []);
  assert.deepEqual(workspaceDirs({ workspaces: ['apps/*', 'tools/x'] }, { exists, list }), ['apps/api', 'apps/web', 'tools/x']);
  assert.deepEqual(workspaceDirs({}, { exists, list }), []);
});
