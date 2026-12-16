// Tests for the express-react (apps/api) dependency-cruiser rules, run with the template's installed
// dependency-cruiser and the template copy of the config, against a small fixture project.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const TEMPLATE = join(ROOT, 'templates', 'express-react');
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'dependency-cruiser')) && 'run `npm ci` in templates/express-react first';

const FIXTURE = {
  'src/core/index.ts': "export * from './db/db.js';\n",
  'src/core/db/db.ts': 'export const db = 1;\n',
  'src/core/db/leak.ts': "import { notes } from '../../modules/notes/notes.service.js';\nexport const l = notes;\n",
  'src/core/routing/app-leak.ts': "import { app } from '../../app.js';\nexport const x = app;\n",
  'src/app.ts': "import { db } from './core/index.js';\nexport const app = db;\n",
  'src/health/health.feature.ts': "import { db } from '../core/db/db.js';\nexport const h = db;\n",
  'src/modules/notes/notes.service.ts':
    "import { db } from '../../core/index.js';\nimport { db as deep } from '../../core/db/db.js';\nimport { bill } from '../billing/billing.service.js';\nimport { G } from '../../generated/prisma/client.js';\nexport const notes = [db, deep, bill, G];\n",
  'src/modules/notes/notes.repository.ts': "import { G } from '../../generated/prisma/client.js';\nexport const repo = G;\n",
  'src/modules/notes/a.ts': "import { b } from './b.js';\nexport const a = () => b;\n",
  'src/modules/notes/b.ts': "import { a } from './a.js';\nexport const b = () => a;\n",
  'src/modules/billing/billing.service.ts': 'export const bill = 1;\n',
  'src/shared/text.ts': "import { readFileSync } from 'node:fs';\nimport { db } from '../core/index.js';\nexport const t = [readFileSync, db];\n",
  'src/generated/prisma/client.ts': 'export const G = 1;\n',
};

let dir;
let violations;

before(async () => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), 'metayb-arch-'));
  for (const [file, text] of Object.entries(FIXTURE)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  const req = createRequire(join(TEMPLATE, 'package.json'));
  // dependency-cruiser is ESM-only and exports neither require() nor package.json: find its entry by path.
  const pkgDir = join(TEMPLATE, 'node_modules', 'dependency-cruiser');
  const entry = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).exports['.'].import;
  const { cruise } = await import(pathToFileURL(join(pkgDir, entry)).href);
  const config = req(join(TEMPLATE, 'apps', 'api', '.dependency-cruiser.cjs'));
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const result = await cruise(['src'], { ...config.options, ruleSet: { forbidden: config.forbidden }, validate: true, tsConfig: undefined });
    violations = result.output.summary.violations.map((v) => `${v.rule.name}: ${v.from} -> ${v.to}`);
  } finally {
    process.chdir(cwd);
  }
});

after(() => dir && rmSync(dir, { recursive: true, force: true }));

const has = (rule, from, to) => violations.some((v) => v === `${rule}: ${from} -> ${to}`);

test('features import core only through src/core/index.ts', { skip }, () => {
  assert.ok(has('core-via-public-entry', 'src/modules/notes/notes.service.ts', 'src/core/db/db.ts'), violations.join('\n'));
  assert.ok(!violations.some((v) => v.startsWith('core-via-public-entry:') && v.endsWith('-> src/core/index.ts')), 'the public entry itself is allowed');
});

test('no feature imports another feature', { skip }, () => {
  assert.ok(has('no-cross-feature', 'src/modules/notes/notes.service.ts', 'src/modules/billing/billing.service.ts'), violations.join('\n'));
});

test('core never imports features', { skip }, () => {
  assert.ok(has('core-not-to-features', 'src/core/db/leak.ts', 'src/modules/notes/notes.service.ts'), violations.join('\n'));
  assert.ok(has('core-not-to-features', 'src/core/routing/app-leak.ts', 'src/app.ts'), violations.join('\n'));
});

test('the app and the health route also use the public entry only', { skip }, () => {
  assert.ok(has('core-via-public-entry', 'src/health/health.feature.ts', 'src/core/db/db.ts'), violations.join('\n'));
  assert.ok(!violations.some((v) => v.startsWith('core-via-public-entry: src/app.ts')), violations.join('\n'));
});

test('ESM imports with .js extensions resolve to the .ts sources', { skip }, () => {
  assert.ok(!violations.some((v) => v.startsWith('not-to-unresolvable:')), violations.join('\n'));
});

test('shared stays pure: no core, no features, no I/O', { skip }, () => {
  assert.ok(has('shared-is-pure', 'src/shared/text.ts', 'src/core/index.ts'), violations.join('\n'));
  assert.ok(violations.some((v) => v.startsWith('shared-is-pure: src/shared/text.ts -> ') && /fs$/.test(v)), violations.join('\n'));
});

test('the generated database client is used only by src/core/db and repositories', { skip }, () => {
  assert.ok(has('db-client-only-in-repositories', 'src/modules/notes/notes.service.ts', 'src/generated/prisma/client.ts'), violations.join('\n'));
  assert.ok(!violations.some((v) => v.startsWith('db-client-only-in-repositories: src/modules/notes/notes.repository.ts')));
});

test('no circular dependencies', { skip }, () => {
  assert.ok(violations.some((v) => v.startsWith('no-circular: src/modules/notes/a.ts') || v.startsWith('no-circular: src/modules/notes/b.ts')), violations.join('\n'));
});
