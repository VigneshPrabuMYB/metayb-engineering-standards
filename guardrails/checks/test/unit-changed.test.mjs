// Tests for check-unit-changed.mjs: pre-push runs only the unit tests affected since the base branch
// (decided 2026-12-15); npm run verify still runs every test before a PR.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBase, unitTestArgs, workspacesToTest } from '../check-unit-changed.mjs';

/** A fake git: `refs` exist, merge-base gives `<ref>-base`. */
const fakeGit = (refs) => (args) => {
  if (args[0] === 'rev-parse')
    return refs.includes(args.at(-1)) ? { status: 0, stdout: 'sha\n' } : { status: 1, stdout: '' };
  if (args[0] === 'merge-base') return { status: 0, stdout: `${args.at(-1)}-base\n` };
  throw new Error(`unexpected git ${args.join(' ')}`);
};
const WORKSPACES = ['apps/api', 'apps/web'];

test('the base is where the branch left develop, else main; the remote copy first', () => {
  assert.equal(findBase(fakeGit(['origin/develop', 'origin/main', 'main'])), 'origin/develop-base');
  assert.equal(findBase(fakeGit(['origin/main', 'main'])), 'origin/main-base');
  assert.equal(findBase(fakeGit(['main'])), 'main-base');
  assert.equal(findBase(fakeGit([])), undefined);
});

test('only the workspaces the branch touched; root dependency files touch them all; docs touch none', () => {
  assert.deepEqual(workspacesToTest(['apps/api/src/core/validation/validation.ts'], WORKSPACES), ['apps/api']);
  assert.deepEqual(workspacesToTest(['apps/web/src/app.tsx', 'apps/api/src/app.ts'], WORKSPACES), WORKSPACES);
  for (const root of ['package.json', 'package-lock.json', '.npmrc']) {
    assert.deepEqual(workspacesToTest([root], WORKSPACES), WORKSPACES, root);
  }
  assert.deepEqual(workspacesToTest(['README.md', 'APPLICATION.md', '.metayb/checks/verify.mjs'], WORKSPACES), []);
  assert.deepEqual(workspacesToTest([], WORKSPACES), []);
});

test('the npm command: every workspace without a base; only the changed tests of the chosen ones with one', () => {
  assert.deepEqual(unitTestArgs(undefined, WORKSPACES), [
    'run',
    '--silent',
    'test:unit',
    '--workspaces',
    '--if-present',
  ]);
  assert.deepEqual(unitTestArgs('abc123', ['apps/api']), [
    'run',
    '--silent',
    'test:unit',
    '-w',
    'apps/api',
    '--if-present',
    '--',
    '--changed=abc123',
    '--passWithNoTests',
  ]);
});
