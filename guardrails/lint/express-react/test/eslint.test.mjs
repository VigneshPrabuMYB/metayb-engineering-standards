// Tests for the express-react ESLint config, run with the template's installed ESLint against the
// template copy (templates/express-react/eslint.config.mjs, built by `npm run build`).
// Needs `npm ci` in templates/express-react, run with CI=true LEFTHOOK=0 so no hooks land in the standards repo.
// The config sits at the repository root; the API's files are under apps/api/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const TEMPLATE = join(ROOT, 'templates', 'express-react');
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'eslint')) && 'run `npm ci` in templates/express-react first';

let eslint;
async function lint(file, code, app = 'api') {
  if (!eslint) {
    const { ESLint } = createRequire(join(TEMPLATE, 'package.json'))('eslint');
    eslint = new ESLint({ cwd: TEMPLATE });
  }
  const [result] = await eslint.lintText(code, { filePath: join(TEMPLATE, 'apps', app, file) });
  return result.messages.map((m) => ({ rule: m.ruleId, text: m.message, severity: m.severity }));
}
const rules = (messages) => [...new Set(messages.filter((m) => m.severity === 2).map((m) => m.rule))].sort();

const FEATURE = 'src/modules/notes/notes.service.ts';

test('banned imports by concern: each concern only in its owning src/core folder (R14 list)', { skip }, async () => {
  const cases = [
    ['jsonwebtoken', 'src/core/auth'],
    ['bcrypt', 'src/core/auth'],
    ['helmet', 'src/core/security'],
    ['cookie-parser', 'src/core/security'],
    ['dotenv', 'src/core/config'],
    ['winston', 'src/core/logging'],
    ['pino', 'src/core/logging'],
    ['pino-http', 'src/core/logging'],
    ['express-session', 'src/core/security'],
    ['@prisma/adapter-pg', 'src/core/db'],
    ['pg', 'src/core/db'],
    ['typeorm', 'src/core/db'],
    ['mongoose', 'src/core/db'],
    ['axios', 'src/core/http'],
    ['node:https', 'src/core/http'],
  ];
  for (const [pkg, owner] of cases) {
    const messages = await lint(FEATURE, `import x from '${pkg}';\nexport const y = x;\n`);
    const hit = messages.find((m) => m.rule === 'no-restricted-imports');
    assert.ok(hit, `${pkg} should be banned in a feature`);
    assert.match(hit.text, new RegExp(owner.replace('/', '\\/')), `${pkg}: message names ${owner}`);
  }
});

test("the owning core folder may use its own libraries, but not another concern's", { skip }, async () => {
  assert.deepEqual(
    rules(await lint('src/core/http/client.ts', "import axios from 'axios';\nexport const a = axios;\n")),
    [],
  );
  assert.deepEqual(
    rules(await lint('src/core/auth/verify.ts', "import * as jose from 'jose';\nexport const j = jose;\n")),
    [],
  );
  assert.deepEqual(
    rules(await lint('src/core/db/client.ts', "import { Pool } from 'pg';\nexport const p = Pool;\n")),
    [],
  );
  assert.deepEqual(
    rules(await lint('src/core/http/client.ts', "import { Pool } from 'pg';\nexport const p = Pool;\n")),
    ['no-restricted-imports'],
  );
});

test('a feature repository may use the database client; a service may not', { skip }, async () => {
  const code = "import { PrismaClient } from '@prisma/client';\nexport type C = PrismaClient;\n";
  assert.deepEqual(rules(await lint('src/modules/notes/notes.repository.ts', code)), []);
  assert.deepEqual(rules(await lint(FEATURE, code)), ['no-restricted-imports']);
});

test('process.env only in src/core/config (and test setup)', { skip }, async () => {
  const code = 'export const port = process.env.PORT;\n';
  assert.deepEqual(rules(await lint(FEATURE, code)), ['no-restricted-properties']);
  assert.deepEqual(rules(await lint('src/core/config/config.ts', code)), []);
  assert.deepEqual(rules(await lint('test/setup/test-app.ts', code)), []);
});

test('no console, no global fetch outside its owner, no raw request or response in features', { skip }, async () => {
  assert.deepEqual(rules(await lint(FEATURE, "console.log('x');\n")), ['no-console']);
  assert.deepEqual(rules(await lint(FEATURE, "export const r = fetch('https://x.example');\n")), [
    'no-restricted-globals',
  ]);
  assert.deepEqual(rules(await lint('src/core/http/client.ts', "export const r = fetch('https://x.example');\n")), []);
  assert.deepEqual(
    rules(await lint('src/core/auth/discovery.ts', "export const r = fetch('https://x.example');\n")),
    [],
  );
  // Features declare routes with route() and never see req or res (route table, PLAN R17).
  assert.deepEqual(
    rules(
      await lint(
        'src/modules/notes/notes.routes.ts',
        "import type { Request } from 'express';\nexport type R = Request;\n",
      ),
    ),
    ['no-restricted-imports'],
  );
  assert.deepEqual(
    rules(
      await lint(
        'src/modules/notes/notes.routes.ts',
        "import express from 'express';\nexport const r = express.Router();\n",
      ),
    ),
    ['no-restricted-imports'],
  );
  assert.deepEqual(
    rules(
      await lint('src/modules/notes/notes.routes.ts', "import { json } from 'body-parser';\nexport const j = json;\n"),
    ),
    ['no-restricted-imports'],
  );
  assert.deepEqual(
    rules(
      await lint(
        'src/core/routing/http-app.ts',
        "import express from 'express';\nexport const r = express.Router();\n",
      ),
    ),
    [],
    'core uses express',
  );
  assert.deepEqual(
    rules(
      await lint(
        'src/modules/notes/notes.schemas.ts',
        "import { z } from 'zod';\nexport const Id = z.strictObject({ id: z.uuid() });\n",
      ),
    ),
    [],
    'features use zod for schemas',
  );
});

test('dangerous code is banned everywhere, core included', { skip }, async () => {
  for (const file of [FEATURE, 'src/core/db/raw.ts']) {
    assert.deepEqual(
      rules(
        await lint(
          file,
          'export const q = (db: { $queryRawUnsafe(s: string): unknown }, s: string) => db.$queryRawUnsafe(s);\n',
        ),
      ),
      ['no-restricted-syntax'],
      file,
    );
    assert.deepEqual(
      rules(
        await lint(
          file,
          'export const q = (db: { $executeRawUnsafe(s: string): unknown }, s: string) => db.$executeRawUnsafe(s);\n',
        ),
      ),
      ['no-restricted-syntax'],
      file,
    );
  }
  assert.deepEqual(rules(await lint(FEATURE, "export const v = eval('1');\n")), ['no-eval']);
  assert.deepEqual(rules(await lint(FEATURE, "export const f = new Function('return 1');\n")), ['no-new-func']);
  assert.deepEqual(
    rules(await lint('src/core/http/x.ts', "import { exec } from 'node:child_process';\nexport const e = exec;\n")),
    ['no-restricted-imports'],
  );
});

test('no lint-disable for security, architecture and size rules; no ts-ignore', { skip }, async () => {
  const disabled = await lint(
    FEATURE,
    "// eslint-disable-next-line no-restricted-imports\nimport axios from 'axios';\nexport const a = axios;\n",
  );
  assert.ok(rules(disabled).includes('metayb/locked-disable'));
  const blanket = await lint(FEATURE, "/* eslint-disable */\nimport axios from 'axios';\nexport const a = axios;\n");
  assert.ok(rules(blanket).includes('@eslint-community/eslint-comments/no-unlimited-disable'));
  for (const rule of [
    'max-lines-per-function',
    'complexity',
    'no-console',
    '@typescript-eslint/ban-ts-comment',
    'vitest/no-focused-tests',
  ]) {
    const m = await lint(FEATURE, `/* eslint-disable ${rule} */\nexport const a = 1;\n`);
    assert.ok(rules(m).includes('metayb/locked-disable'), rule);
  }
  const tsIgnore = await lint(FEATURE, '// @ts-ignore\nexport const a: number = 1;\n');
  assert.deepEqual(rules(tsIgnore), ['@typescript-eslint/ban-ts-comment']);
});

test(
  'a locked rule may be disabled only on a line citing a live exception for that rule and file',
  { skip },
  async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const register = join(mkdtempSync(join(tmpdir(), 'metayb-ex-')), 'exceptions.yml');
    const entry = (id, rule, file, approved, expires) =>
      `  - id: ${id}\n    rule: eslint:${rule}\n    files:\n      - apps/api/${file}\n    reason: r\n    fix_plan: f\n    approved_by:\n      - a\n      - b\n    approved_on: ${approved}\n    expires: ${expires}\n`;
    writeFileSync(
      register,
      'exceptions:\n' +
        entry('EX-001', 'no-console', FEATURE, day(-1), day(30)) +
        entry('EX-002', 'no-console', FEATURE, day(-60), day(-1)) +
        entry('EX-003', 'no-console', 'src/app.ts', day(-1), day(30)),
    );
    const { ESLint } = createRequire(join(TEMPLATE, 'package.json'))('eslint');
    const withRegister = new ESLint({
      cwd: TEMPLATE,
      overrideConfig: { rules: { 'metayb/locked-disable': ['error', { registerFile: register }] } },
    });
    const check = async (comment) => {
      const [result] = await withRegister.lintText(`// ${comment}\nconsole.log('x');\n`, {
        filePath: join(TEMPLATE, 'apps', 'api', FEATURE),
      });
      return result.messages.filter((m) => m.severity === 2).map((m) => `${m.ruleId}: ${m.message}`);
    };
    assert.deepEqual(await check('eslint-disable-next-line no-console -- EX-001 logs a startup banner'), []);
    const [unknown] = await check('eslint-disable-next-line no-console -- EX-009');
    assert.match(unknown, /locked-disable.*EX-009 is not in .metayb\/exceptions.yml/);
    assert.match((await check('eslint-disable-next-line no-console -- EX-002'))[0], /expired on/);
    assert.match(
      (await check('eslint-disable-next-line no-console -- EX-003'))[0],
      /does not list apps\/api\/src\/modules\/notes/,
    );
    assert.match((await check('eslint-disable-next-line no-console'))[0], /cite a live exception/);
    const selfOff = await check('eslint-disable-next-line metayb/locked-disable, no-console -- EX-001');
    assert.match(selfOff.join(), /metayb\/locked-disable is locked/);
  },
);

// A function of exactly `lines` lines: header, (lines - 3) statements, return, closing brace.
const fn = (lines) =>
  `export function f(): number {\n${Array.from({ length: lines - 3 }, (_, i) => `  const a${i} = ${i};\n`).join('')}  return a0;\n}\n`;

test('size and complexity limits: function 60 lines, file 300 lines, complexity 10', { skip }, async () => {
  assert.ok(!rules(await lint(FEATURE, fn(60))).includes('max-lines-per-function'), '60 lines is allowed');
  assert.ok(rules(await lint(FEATURE, fn(61))).includes('max-lines-per-function'), '61 lines is not');
  const branches = Array.from({ length: 11 }, (_, i) => `  if (x === ${i}) return ${i};`).join('\n');
  assert.ok(
    rules(await lint(FEATURE, `export function g(x: number): number {\n${branches}\n  return -1;\n}\n`)).includes(
      'complexity',
    ),
  );
  const long = Array.from({ length: 301 }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
  assert.ok(rules(await lint(FEATURE, long)).includes('max-lines'));
  assert.ok(
    !rules(await lint('src/modules/notes/test/notes.spec.ts', long)).includes('max-lines'),
    'test files are exempt from file length only',
  );
});

test('tests: no skipped or focused tests; todo is allowed while working (verify catches it)', { skip }, async () => {
  const spec = 'src/modules/notes/test/notes.spec.ts';
  const body = '() => { expect(1).toBe(1); }';
  const vitest = "import { describe, expect, it } from 'vitest';\n";
  assert.deepEqual(rules(await lint(spec, `import { expect, it } from 'vitest';\nit.skip('x', ${body});\n`)), [
    'vitest/no-disabled-tests',
  ]);
  assert.deepEqual(rules(await lint(spec, `${vitest}describe.only('x', () => { it('y', ${body}); });\n`)), [
    'vitest/no-focused-tests',
  ]);
  assert.deepEqual(
    rules(await lint(spec, "import { it } from 'vitest';\nit.todo('[notes.get][inputs] rejects a bad id');\n")),
    [],
  );
});

test('security patterns from the MYB SD toolkit are errors in app code, core included (R17)', { skip }, async () => {
  const cases = [
    [
      'src/core/security/security.ts',
      "declare const app: any;\napp.set('trust proxy', true);",
      'no-restricted-syntax',
      'trust proxy true (decided 2026-12-14: hop count only)',
    ],
    [
      'src/core/security/headers.ts',
      'export const h = { contentSecurityPolicy: false };',
      'no-restricted-syntax',
      'CSP off',
    ],
    [
      'src/core/security/security.ts',
      "declare const express: any;\nexport const b = express.json({ limit: '5mb' });",
      'no-restricted-syntax',
      'body limit >= 1 MB',
    ],
    [
      'src/core/security/security.ts',
      "declare const app: any;\napp.set('trust proxy', true);",
      'no-restricted-syntax',
      'trust proxy true',
    ],
    [
      'src/core/auth/hash.ts',
      "import { createHash } from 'node:crypto';\nexport const h = createHash('md5');",
      'no-restricted-syntax',
      'md5',
    ],
    [
      'src/core/auth/hash.ts',
      "import crypto from 'node:crypto';\nexport const h = crypto.createHmac('sha1', 'k');",
      'no-restricted-syntax',
      'sha1',
    ],
    [FEATURE, 'export const id = Math.random();', 'no-restricted-properties', 'Math.random in a feature'],
    [
      'src/core/config/config.ts',
      'export const id = Math.random();',
      'no-restricted-properties',
      'Math.random in config',
    ],
    [
      'src/core/http/client.ts',
      'export const agent = { rejectUnauthorized: false };',
      'no-restricted-syntax',
      'TLS off in code',
    ],
    [
      'src/core/config/config.ts',
      "process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';",
      'no-restricted-syntax',
      'TLS off for the process',
    ],
    [FEATURE, 'const { env } = process;\nexport const e = env;', 'no-restricted-syntax', 'process.env destructured'],
    [
      'src/modules/notes/notes.repository.ts',
      'declare const db: any; declare const id: string;\nexport const r = db.query(`select * from notes where id = ${id}`);',
      'no-restricted-syntax',
      'string-built query',
    ],
    [
      'src/core/http/upload.ts',
      "declare const multer: any;\nexport const m = multer({ dest: 'tmp' });",
      'no-restricted-syntax',
      'multer without limits',
    ],
    [
      'src/core/db/lock.ts',
      "export const sql = 'select pg_advisory_lock(1)';",
      'no-restricted-syntax',
      'session advisory lock',
    ],
    [
      'src/core/http/links.ts',
      'declare const req: any;\nexport const url = `https://${req.headers.host}/reset`;',
      'no-restricted-syntax',
      'Host header',
    ],
    [
      FEATURE,
      'export const matches = (input: string, s: string) => new RegExp(input).test(s);',
      'security/detect-non-literal-regexp',
      'regex from input',
    ],
    [FEATURE, 'export const slow = (s: string) => /^(a+)+$/.test(s);', 'regexp/no-super-linear-backtracking', 'ReDoS'],
  ];
  for (const [file, code, rule, why] of cases) {
    assert.ok(rules(await lint(file, code)).includes(rule), `${why}: expected ${rule} in ${file}`);
  }
  const clean = [
    "declare const multer: (o: object) => unknown;\nexport const m = multer({ dest: 'tmp', limits: { fileSize: 1_000_000 } });",
    "import { createHash, randomUUID } from 'node:crypto';\nexport const h = createHash('sha256');\nexport const id = randomUUID();",
    'export const ok = (s: string) => /^[a-z]+$/.test(s);',
  ];
  for (const code of clean) assert.deepEqual(rules(await lint('src/core/http/client.ts', code)), [], code);
});

test('the toolkit security rules cannot be switched off inline either', { skip }, async () => {
  const code =
    '// eslint-disable-next-line regexp/no-super-linear-backtracking\nexport const slow = (s: string) => /^(a+)+$/.test(s);\n';
  assert.ok(rules(await lint(FEATURE, code)).includes('metayb/locked-disable'));
});

test(
  'boundary test names carry [<spec id>][<tag>]; app-level tests [app][auth|limits|errors|abuse] (decided 2026-12-09)',
  { skip },
  async () => {
    const named = (title) =>
      `import { expect, it } from 'vitest';\nit('${title}', () => {\n  expect(1).toBe(1);\n});\n`;
    const titleRule = async (file, title) => rules(await lint(file, named(title))).includes('vitest/valid-title');

    const BOUNDARY = 'src/modules/notes/test/notes.get.boundary.spec.ts';
    assert.equal(await titleRule(BOUNDARY, "[notes.get][data-owner] returns 404 for another user's note"), false);
    assert.equal(await titleRule(BOUNDARY, '[notes.get][db-schema] rejects a long title at the database'), false);
    assert.equal(
      await titleRule(BOUNDARY, '[notes.get][auth] is public'),
      false,
      'an operation may use an app tag where it differs',
    );
    assert.equal(await titleRule(BOUNDARY, 'returns 404 for another user'), true, 'no tags');
    assert.equal(await titleRule(BOUNDARY, '[notes.get][owner] returns 404'), true, 'unknown tag');
    assert.equal(await titleRule(BOUNDARY, '[Notes][inputs] rejects a bad id'), true, 'id is <feature>.<action>');

    // Every kind of work has a spec (decided 2026-12-16): jobs, data changes and integrations are
    // tested in the API with their own tags; pages in the web app with page tags.
    assert.equal(await titleRule(BOUNDARY, '[notes.purge-deleted][runs-once] skips notes already purged'), false);
    assert.equal(await titleRule(BOUNDARY, '[notes.backfill][rollback] restores the saved titles'), false);
    assert.equal(await titleRule(BOUNDARY, '[payments.card-webhook][outputs] sends only the amount'), false);
    assert.equal(
      await titleRule(BOUNDARY, '[notes.list-page][states] shows the empty state'),
      true,
      'page tags live in the web app',
    );
    const PAGE = 'src/features/notes/test/notes.list-page.boundary.spec.tsx';
    const pageRule = async (title) => rules(await lint(PAGE, named(title), 'web')).includes('vitest/valid-title');
    assert.equal(await pageRule('[notes.list-page][states] shows the empty state'), false);
    assert.equal(await pageRule('[notes.list-page][access] sends a signed-out user to sign in'), false);
    assert.equal(await pageRule('[notes.list-page][roles] admin only'), true, 'roles is not a page tag');
    assert.equal(await pageRule('shows the empty state'), true, 'no tags');

    const APP = 'test/app/auth.spec.ts';
    assert.equal(await titleRule(APP, '[app][auth] rejects every non-public route without a token with 401'), false);
    assert.equal(await titleRule(APP, '[app][roles] admin only'), true, 'roles is an operation tag, not an app tag');
    assert.equal(await titleRule(APP, '[notes.get][auth] wrong place'), true);

    assert.equal(
      await titleRule('src/core/auth/test/policy.spec.ts', 'keeps only known roles'),
      false,
      'unit tests are free-form',
    );
    assert.equal(
      await titleRule('test/smoke/startup.spec.ts', 'serves the health check'),
      false,
      'smoke tests are free-form',
    );
  },
);

const web = (file, code) => lint(file, code, 'web');
const PAGE = 'src/features/notes/notes-page.tsx';

test(
  'web: no tokens in browser storage, sanitised HTML only, rel on target=_blank (security area 06)',
  { skip },
  async () => {
    const bad = [
      "localStorage.setItem('access_token', t);",
      "window.sessionStorage.setItem('authToken', t);",
      'localStorage.token = t;',
      'export const A = () => <div dangerouslySetInnerHTML={{ __html: html }} />;',
      'export const B = () => <a href={u} target="_blank">x</a>;',
    ];
    for (const code of bad) {
      const found = rules(await web(PAGE, `declare const t: string, html: string, u: string;\n${code}`));
      assert.deepEqual(
        found.filter((r) => r !== '@typescript-eslint/no-unused-vars'),
        ['no-restricted-syntax'],
        code,
      );
    }
    const good = [
      "localStorage.setItem('theme', 'dark');",
      'export const A = () => <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />;',
      'export const B = () => <a href={u} target="_blank" rel="noopener noreferrer">x</a>;',
    ];
    for (const code of good) {
      const found = rules(
        await web(
          PAGE,
          `declare const html: string, u: string;\ndeclare const DOMPurify: { sanitize(h: string): string };\n${code}`,
        ),
      );
      assert.deepEqual(
        found.filter((r) => r !== '@typescript-eslint/no-unused-vars'),
        [],
        code,
      );
    }
  },
);

test('web: settings only through src/core/config; no secret-looking VITE_ variable anywhere', { skip }, async () => {
  assert.deepEqual(rules(await web(PAGE, 'export const u = import.meta.env.VITE_API_URL;')), ['no-restricted-syntax']);
  assert.deepEqual(rules(await web('src/core/config/config.ts', 'export const u = import.meta.env.VITE_API_URL;')), []);
  assert.deepEqual(
    rules(await web('src/core/config/config.ts', 'export const k = import.meta.env.VITE_CLIENT_SECRET;')),
    ['no-restricted-syntax'],
  );
});

test(
  'web: API calls only through src/core/api; features import core only from its public entry',
  { skip },
  async () => {
    assert.deepEqual(rules(await web(PAGE, "export const r = fetch('/v1/notes');")), ['no-restricted-globals']);
    assert.deepEqual(rules(await web(PAGE, "import axios from 'axios';\nexport const a = axios;")), [
      'no-restricted-imports',
    ]);
    assert.deepEqual(rules(await web('src/core/api/api-client.ts', "export const r = fetch('/v1/notes');")), []);
    assert.deepEqual(
      rules(
        await web(
          PAGE,
          "import { localDevAuth } from '../../core/auth/local-dev-auth';\nexport const a = localDevAuth;",
        ),
      ),
      ['no-restricted-imports'],
    );
    assert.deepEqual(rules(await web(PAGE, "import { useAuth } from '../../core';\nexport const a = useAuth;")), []);
  },
);

test('web: no console, no eval, size limits and the same lint-disable lock as the API', { skip }, async () => {
  assert.deepEqual(rules(await web(PAGE, "console.log('x');")), ['no-console']);
  assert.deepEqual(rules(await web(PAGE, "export const f = new Function('return 1');")), ['no-new-func']);
  const disabled = await web(
    PAGE,
    "// eslint-disable-next-line no-restricted-syntax\nlocalStorage.setItem('token', 'x');",
  );
  assert.ok(rules(disabled).includes('metayb/locked-disable'));
  const long = `export function f() {\n  let a = 0;\n${'  a += 1;\n'.repeat(61)}  return a;\n}`;
  assert.deepEqual(rules(await web(PAGE, long)), ['max-lines-per-function']);
});

test(
  'web: React hooks run only at the top level of a component, with complete effect dependencies',
  { skip },
  async () => {
    const head = "import { useEffect, useState } from 'react';\n";
    const conditional =
      "import { useState } from 'react';\n" +
      'export function A({ on }: { on: boolean }) {\n  if (on) {\n    const [x] = useState(1);\n    return <p>{x}</p>;\n  }\n  return null;\n}';
    assert.deepEqual(rules(await web(PAGE, conditional)), ['react-hooks/rules-of-hooks']);
    const missingDep =
      head +
      'export function B({ id }: { id: string }) {\n  const [v, setV] = useState(id);\n  useEffect(() => {\n    setV(id);\n  }, []);\n  return <p>{v}</p>;\n}';
    assert.deepEqual(rules(await web(PAGE, missingDep)), ['react-hooks/exhaustive-deps']);
    const fine =
      head +
      'export function C({ id }: { id: string }) {\n  const [v, setV] = useState(id);\n  useEffect(() => {\n    setV(id);\n  }, [id]);\n  return <p>{v}</p>;\n}';
    assert.deepEqual(rules(await web(PAGE, fine)), []);
  },
);

test('web tests: vitest rules, no skipped or focused tests', { skip }, async () => {
  const spec = "import { it, expect } from 'vitest';\nit.only('x', () => { expect(1).toBe(1); });";
  assert.deepEqual(rules(await web('src/features/notes/test/notes-page.spec.tsx', spec)), ['vitest/no-focused-tests']);
});

test('the template itself is lint-clean', { skip }, async () => {
  const results = await eslint.lintFiles(['.']);
  assert.ok(
    results.some((r) => r.filePath.includes(join('apps', 'api', 'src', 'core'))),
    'apps/api is linted',
  );
  const errors = results.flatMap((r) =>
    r.messages.filter((m) => m.severity === 2).map((m) => `${r.filePath}:${m.line} ${m.ruleId} ${m.message}`),
  );
  assert.deepEqual(errors, []);
});
