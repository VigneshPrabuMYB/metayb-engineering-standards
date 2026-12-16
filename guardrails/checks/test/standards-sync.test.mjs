// Tests for standards-sync.mjs: npm run standards:sync -- <version> runs the sync of that release.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncCommand } from '../standards-sync.mjs';

test('runs the sync command of the requested release, from the repository in .metayb.yml', () => {
  const meta = { standards_repo: 'github:example-org/metayb-engineering-standards' };
  assert.deepEqual(syncCommand(meta, ['0.2.0']), [
    'npx',
    '--yes',
    'github:example-org/metayb-engineering-standards#v0.2.0',
    'sync',
  ]);
  assert.deepEqual(syncCommand(meta, ['v0.2.0', '--apply', '--overwrite']).slice(2), [
    'github:example-org/metayb-engineering-standards#v0.2.0',
    'sync',
    '--apply',
    '--overwrite',
  ]);
});

test('refuses a missing or malformed version, a placeholder repository, and unknown options', () => {
  const meta = { standards_repo: 'github:example-org/metayb-engineering-standards' };
  assert.throws(() => syncCommand(meta, []), /Usage/);
  assert.throws(() => syncCommand(meta, ['latest']), /a version like 0.2.0/);
  assert.throws(() => syncCommand(meta, ['0.2.0', '--force']), /unknown option --force/);
  assert.throws(() => syncCommand({ standards_repo: 'github:<org>/metayb-engineering-standards' }, ['0.2.0']), /standards_repo/);
  assert.throws(() => syncCommand({}, ['0.2.0']), /standards_repo/);
});
