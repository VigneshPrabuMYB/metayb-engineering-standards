// Tests for the apps/web dependency-cruiser rules, run with the template's installed dependency-cruiser
// and the template copy of the config (apps/web/.dependency-cruiser.cjs), against a small fixture.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const TEMPLATE = join(ROOT, 'templates', 'express-react');
const skip =
  !existsSync(join(TEMPLATE, 'node_modules', 'dependency-cruiser')) && 'run `npm ci` in templates/express-react first';

const FIXTURE = {
  'src/core/index.ts': "export * from './api/api-client';\n",
  'src/core/api/api-client.ts': 'export const api = 1;\n',
  'src/core/auth/leak.tsx': "import { Notes } from '../../features/notes/notes-page';\nexport const l = Notes;\n",
  'src/core/auth/app-leak.ts': "import { App } from '../../app';\nexport const x = App;\n",
  'src/app.tsx':
    "import { api } from './core';\nimport { Notes } from './features/notes/notes-page';\nexport const App = [api, Notes];\n",
  'src/features/notes/notes-page.tsx':
    "import { api } from '../../core';\nimport { api as deep } from '../../core/api/api-client';\nimport { Bill } from '../billing/billing-page';\nexport const Notes = [api, deep, Bill];\n",
  'src/features/notes/a.ts': "import { b } from './b';\nexport const a = () => b;\n",
  'src/features/notes/b.ts': "import { a } from './a';\nexport const b = () => a;\n",
  'src/features/billing/billing-page.tsx': 'export const Bill = 1;\n',
  'src/features/billing/test/billing-page.spec.tsx':
    "import { Bill } from '../billing-page';\nexport const t = Bill;\n",
  'src/features/billing/uses-test.ts': "import { t } from './test/billing-page.spec';\nexport const u = t;\n",
};

let dir;
let violations;

before(async () => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), 'metayb-web-arch-'));
  for (const [file, text] of Object.entries(FIXTURE)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  const req = createRequire(join(TEMPLATE, 'package.json'));
  const pkgDir = join(TEMPLATE, 'node_modules', 'dependency-cruiser');
  const entry = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).exports['.'].import;
  const { cruise } = await import(pathToFileURL(join(pkgDir, entry)).href);
  const config = req(join(TEMPLATE, 'apps', 'web', '.dependency-cruiser.cjs'));
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const result = await cruise(['src'], {
      ...config.options,
      ruleSet: { forbidden: config.forbidden },
      validate: true,
      tsConfig: undefined,
    });
    violations = result.output.summary.violations.map((v) => `${v.rule.name}: ${v.from} -> ${v.to}`);
  } finally {
    process.chdir(cwd);
  }
});

after(() => dir && rmSync(dir, { recursive: true, force: true }));

const has = (rule, from, to) => violations.some((v) => v === `${rule}: ${from} -> ${to}`);

test('web: features import core only through src/core/index.ts', { skip }, () => {
  assert.ok(
    has('core-via-public-entry', 'src/features/notes/notes-page.tsx', 'src/core/api/api-client.ts'),
    violations.join('\n'),
  );
  assert.ok(!violations.some((v) => v.startsWith('core-via-public-entry: src/app.tsx')), violations.join('\n'));
});

test('web: no feature imports another feature; core never imports features or the app', { skip }, () => {
  assert.ok(
    has('no-cross-feature', 'src/features/notes/notes-page.tsx', 'src/features/billing/billing-page.tsx'),
    violations.join('\n'),
  );
  assert.ok(
    has('core-not-to-features', 'src/core/auth/leak.tsx', 'src/features/notes/notes-page.tsx'),
    violations.join('\n'),
  );
  assert.ok(has('core-not-to-features', 'src/core/auth/app-leak.ts', 'src/app.tsx'), violations.join('\n'));
});

test('web: no circular dependencies, no app code importing tests, imports resolve', { skip }, () => {
  assert.ok(
    violations.some((v) => v.startsWith('no-circular: src/features/notes/')),
    violations.join('\n'),
  );
  assert.ok(
    has('not-to-test', 'src/features/billing/uses-test.ts', 'src/features/billing/test/billing-page.spec.tsx'),
    violations.join('\n'),
  );
  assert.ok(!violations.some((v) => v.startsWith('not-to-unresolvable:')), violations.join('\n'));
});
