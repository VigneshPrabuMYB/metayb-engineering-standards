// Tests for the node-nestjs ESLint config, run with the template's installed ESLint against the
// template copy (templates/node-nestjs/eslint.config.mjs, built by `npm run build`).
// Needs `npm ci` in templates/node-nestjs (with LEFTHOOK=0, see templates/README.md).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const TEMPLATE = join(ROOT, 'templates', 'node-nestjs');
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'eslint')) && 'run `npm ci` in templates/node-nestjs first';

let eslint;
async function lint(file, code) {
  if (!eslint) {
    const { ESLint } = createRequire(join(TEMPLATE, 'package.json'))('eslint');
    eslint = new ESLint({ cwd: TEMPLATE });
  }
  const [result] = await eslint.lintText(code, { filePath: join(TEMPLATE, file) });
  return result.messages.map((m) => ({ rule: m.ruleId, text: m.message, severity: m.severity }));
}
const rules = (messages) => [...new Set(messages.filter((m) => m.severity === 2).map((m) => m.rule))].sort();

const FEATURE = 'src/modules/notes/notes.service.ts';

test('banned imports by concern: each concern only in its owning src/core folder (R14 list)', { skip }, async () => {
  const cases = [
    ['jsonwebtoken', 'src/core/auth'],
    ['bcrypt', 'src/core/auth'],
    ['@nestjs/passport', 'src/core/auth'],
    ['helmet', 'src/core/security'],
    ['cookie-parser', 'src/core/security'],
    ['dotenv', 'src/core/config'],
    ['@nestjs/config', 'src/core/config'],
    ['winston', 'src/core/logging'],
    ['pino', 'src/core/logging'],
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

test('the owning core folder may use its own libraries, but not another concern\'s', { skip }, async () => {
  assert.deepEqual(rules(await lint('src/core/http/client.ts', "import axios from 'axios';\nexport const a = axios;\n")), []);
  assert.deepEqual(rules(await lint('src/core/auth/verify.ts', "import * as jose from 'jose';\nexport const j = jose;\n")), []);
  assert.deepEqual(rules(await lint('src/core/db/client.ts', "import { Pool } from 'pg';\nexport const p = Pool;\n")), []);
  assert.deepEqual(rules(await lint('src/core/http/client.ts', "import { Pool } from 'pg';\nexport const p = Pool;\n")), ['no-restricted-imports']);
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

test('no console, no global fetch outside its owner, no raw request/response, no framework exceptions in features', { skip }, async () => {
  assert.deepEqual(rules(await lint(FEATURE, "console.log('x');\n")), ['no-console']);
  assert.deepEqual(rules(await lint(FEATURE, "export const r = fetch('https://x.example');\n")), ['no-restricted-globals']);
  assert.deepEqual(rules(await lint('src/core/http/client.ts', "export const r = fetch('https://x.example');\n")), []);
  assert.deepEqual(rules(await lint('src/core/auth/discovery.ts', "export const r = fetch('https://x.example');\n")), []);
  for (const name of ['Req', 'Res', 'Request', 'Response', 'Headers', 'BadRequestException', 'HttpException']) {
    const messages = await lint('src/modules/notes/notes.controller.ts', `import { ${name} } from '@nestjs/common';\nexport const x = ${name};\n`);
    assert.deepEqual(rules(messages), ['no-restricted-imports'], name);
  }
  assert.deepEqual(rules(await lint(FEATURE, "import type { Request } from 'express';\nexport type R = Request;\n")), ['no-restricted-imports']);
});

test('dangerous code is banned everywhere, core included', { skip }, async () => {
  for (const file of [FEATURE, 'src/core/db/raw.ts']) {
    assert.deepEqual(rules(await lint(file, 'export const q = (db: { $queryRawUnsafe(s: string): unknown }, s: string) => db.$queryRawUnsafe(s);\n')), ['no-restricted-syntax'], file);
    assert.deepEqual(rules(await lint(file, 'export const q = (db: { $executeRawUnsafe(s: string): unknown }, s: string) => db.$executeRawUnsafe(s);\n')), ['no-restricted-syntax'], file);
  }
  assert.deepEqual(rules(await lint(FEATURE, "export const v = eval('1');\n")), ['no-eval']);
  assert.deepEqual(rules(await lint(FEATURE, "export const f = new Function('return 1');\n")), ['no-new-func']);
  assert.deepEqual(rules(await lint('src/core/http/x.ts', "import { exec } from 'node:child_process';\nexport const e = exec;\n")), ['no-restricted-imports']);
});

test('no lint-disable for security, architecture and size rules; no ts-ignore', { skip }, async () => {
  const disabled = await lint(FEATURE, "// eslint-disable-next-line no-restricted-imports\nimport axios from 'axios';\nexport const a = axios;\n");
  assert.ok(rules(disabled).includes('@eslint-community/eslint-comments/no-restricted-disable'));
  const blanket = await lint(FEATURE, "/* eslint-disable */\nimport axios from 'axios';\nexport const a = axios;\n");
  assert.ok(rules(blanket).includes('@eslint-community/eslint-comments/no-unlimited-disable'));
  for (const rule of ['max-lines-per-function', 'complexity', 'no-console', '@typescript-eslint/ban-ts-comment', 'jest/no-focused-tests']) {
    const m = await lint(FEATURE, `/* eslint-disable ${rule} */\nexport const a = 1;\n`);
    assert.ok(rules(m).includes('@eslint-community/eslint-comments/no-restricted-disable'), rule);
  }
  const tsIgnore = await lint(FEATURE, '// @ts-ignore\nexport const a: number = 1;\n');
  assert.deepEqual(rules(tsIgnore), ['@typescript-eslint/ban-ts-comment']);
});

// A function of exactly `lines` lines: header, (lines - 3) statements, return, closing brace.
const fn = (lines) =>
  `export function f(): number {\n${Array.from({ length: lines - 3 }, (_, i) => `  const a${i} = ${i};\n`).join('')}  return a0;\n}\n`;

test('size and complexity limits: function 60 lines, file 300 lines, complexity 10', { skip }, async () => {
  assert.ok(!rules(await lint(FEATURE, fn(60))).includes('max-lines-per-function'), '60 lines is allowed');
  assert.ok(rules(await lint(FEATURE, fn(61))).includes('max-lines-per-function'), '61 lines is not');
  const branches = Array.from({ length: 11 }, (_, i) => `  if (x === ${i}) return ${i};`).join('\n');
  assert.ok(rules(await lint(FEATURE, `export function g(x: number): number {\n${branches}\n  return -1;\n}\n`)).includes('complexity'));
  const long = Array.from({ length: 301 }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
  assert.ok(rules(await lint(FEATURE, long)).includes('max-lines'));
  assert.ok(!rules(await lint('src/modules/notes/test/notes.spec.ts', long)).includes('max-lines'), 'test files are exempt from file length only');
});

test('tests: no skipped or focused tests; todo is allowed while working (verify catches it)', { skip }, async () => {
  const spec = 'src/modules/notes/test/notes.spec.ts';
  const body = '() => { expect(1).toBe(1); }';
  assert.deepEqual(rules(await lint(spec, `it.skip('x', ${body});\n`)), ['jest/no-disabled-tests']);
  assert.ok(rules(await lint(spec, `xit('x', ${body});\n`)).includes('jest/no-disabled-tests'));
  assert.deepEqual(rules(await lint(spec, `describe.only('x', () => { it('y', ${body}); });\n`)), ['jest/no-focused-tests']);
  assert.deepEqual(rules(await lint(spec, "it.todo('[notes.get][inputs] rejects a bad id');\n")), []);
});

test('boundary test names carry [<api id>][<tag>]; app-level tests [app][auth|limits|errors|abuse] (decided 2026-12-09)', { skip }, async () => {
  const named = (title) => `it('${title}', () => {\n  expect(1).toBe(1);\n});\n`;
  const titleRule = async (file, title) => rules(await lint(file, named(title))).includes('jest/valid-title');

  const BOUNDARY = 'src/modules/notes/test/notes.get.boundary.spec.ts';
  assert.equal(await titleRule(BOUNDARY, "[notes.get][data-owner] returns 404 for another user's note"), false);
  assert.equal(await titleRule(BOUNDARY, '[notes.get][db-schema] rejects a long title at the database'), false);
  assert.equal(await titleRule(BOUNDARY, '[notes.get][auth] is public'), false, 'an operation may use an app tag where it differs');
  assert.equal(await titleRule(BOUNDARY, 'returns 404 for another user'), true, 'no tags');
  assert.equal(await titleRule(BOUNDARY, '[notes.get][owner] returns 404'), true, 'unknown tag');
  assert.equal(await titleRule(BOUNDARY, '[Notes][inputs] rejects a bad id'), true, 'id is <feature>.<action>');

  const APP = 'test/app/auth.spec.ts';
  assert.equal(await titleRule(APP, '[app][auth] rejects every non-public route without a token with 401'), false);
  assert.equal(await titleRule(APP, '[app][roles] admin only'), true, 'roles is an operation tag, not an app tag');
  assert.equal(await titleRule(APP, '[notes.get][auth] wrong place'), true);

  assert.equal(await titleRule('src/core/auth/test/policy.spec.ts', 'keeps only known roles'), false, 'unit tests are free-form');
  assert.equal(await titleRule('test/smoke/startup.spec.ts', 'serves the health check'), false, 'smoke tests are free-form');
});

test('the template itself is lint-clean', { skip }, async () => {
  const results = await eslint.lintFiles(['.']);
  const errors = results.flatMap((r) => r.messages.filter((m) => m.severity === 2).map((m) => `${r.filePath}:${m.line} ${m.ruleId} ${m.message}`));
  assert.deepEqual(errors, []);
});
