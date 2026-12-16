// The template lives inside this repo's Git folder. Lefthook's npm postinstall runs `lefthook install`
// in the folder where `npm install` ran, which installs the TEMPLATE's hooks into THIS repo.
// Install template dependencies with CI=true LEFTHOOK=0 (Lefthook skips only when both are set). This test catches a slip.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HOOKS = join(ROOT, '.git', 'hooks');

test('no Lefthook hooks are installed in the standards repo itself', { skip: !existsSync(HOOKS) && 'not a Git checkout' }, () => {
  const lefthook = readdirSync(HOOKS)
    .filter((f) => !f.endsWith('.sample'))
    .filter((f) => /lefthook/i.test(readFileSync(join(HOOKS, f), 'utf8')));
  assert.deepEqual(lefthook, [], `remove these from .git/hooks: ${lefthook.join(', ')}`);
});
