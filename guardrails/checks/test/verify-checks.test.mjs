// Tests for the checks `npm run verify` runs: pinned versions, dependency audit, licences, todo tests,
// and the verify runner itself.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checkPinned } from '../check-pinned.mjs';
import { auditProblems } from '../check-audit.mjs';
import { licenceAllowed, licenceProblems, productionPackages } from '../check-licences.mjs';
import { findTodoTests } from '../check-todo-tests.mjs';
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
