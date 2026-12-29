// Tests for the standards' own lint in existing projects (metayb add, v0.1.2): the ESLint config, run
// with the tools installed in the built kit (templates/existing-node/.metayb/lint), and the runner's
// pure parts. Install the tools once: npm ci --prefix templates/existing-node/.metayb/lint --ignore-scripts

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const KIT = join(ROOT, 'templates', 'existing-node');
const TOOLS = join(KIT, '.metayb', 'lint');
const skip = !existsSync(join(TOOLS, 'node_modules', 'eslint')) && 'install the lint tools in templates/existing-node/.metayb/lint first';

let eslint;
async function lint(file, code) {
  if (!eslint) {
    const { ESLint } = createRequire(join(TOOLS, 'package.json'))('eslint');
    eslint = new ESLint({ cwd: KIT, overrideConfigFile: join(TOOLS, 'eslint.config.mjs') });
  }
  const [result] = await eslint.lintText(code, { filePath: join(KIT, file) });
  return result.messages;
}
const rules = (messages) => [...new Set(messages.filter((m) => m.severity === 2).map((m) => m.ruleId))].sort();

test('existing lint: TLS switched off in code is found, in JS and TS (the pilot report)', { skip }, async () => {
  assert.deepEqual(rules(await lint('src/config/db.js', 'module.exports = { ssl: { rejectUnauthorized: false } };')), ['no-restricted-syntax']);
  assert.deepEqual(rules(await lint('src/db.ts', 'export const ssl = { rejectUnauthorized: false };')), ['no-restricted-syntax']);
  assert.deepEqual(rules(await lint('src/db.ts', 'export const ssl = { rejectUnauthorized: true };')), []);
});

test('existing lint: security rules for server and browser code, any folder layout', { skip }, async () => {
  const cases = {
    'server/routes.js': ["app.use(express.json({ limit: '5mb' }));", "db.query(`SELECT * FROM t WHERE id = ${id}`);", 'eval(code);'],
    'client/src/Login.jsx': ["localStorage.setItem('token', t);", 'const a = <a href={u} target="_blank">x</a>;'],
    'web/app/page.tsx': ['const k = process.env.NEXT_PUBLIC_API_KEY;'],
  };
  for (const [file, lines] of Object.entries(cases)) {
    for (const line of lines) {
      const found = rules(await lint(file, line));
      assert.ok(found.includes('no-restricted-syntax') || found.includes('no-eval'), `${file}: ${line} -> ${found}`);
    }
  }
});

test("existing lint: the project's own disable comments neither switch rules off nor fail on unknown rules", { skip }, async () => {
  const code = '// eslint-disable-next-line react-hooks/exhaustive-deps, no-eval\neval(x);\n';
  const messages = await lint('src/a.js', code);
  assert.deepEqual(rules(messages), ['no-eval'], 'no "Definition for rule ... was not found" error, and no-eval still applies');
});

test('existing lint: size rules for app code, not for tests, stories or config files', { skip }, async () => {
  const long = `export function f() {\n${'  const a = 1;\n'.repeat(70)}}\n`;
  assert.deepEqual(rules(await lint('src/service.ts', long)), ['max-lines-per-function']);
  for (const file of ['src/service.test.ts', 'src/__tests__/a.ts', 'src/Button.stories.tsx', 'vite.config.ts']) {
    assert.deepEqual(rules(await lint(file, long)), [], file);
  }
});

test('existing lint: build output, dependencies and dot folders are not linted', { skip }, async () => {
  for (const file of ['commitlint.config.cjs', 'dist/x.js', 'build/x.js', 'node_modules/a/x.js', '.next/x.js', '.metayb/checks/x.mjs', 'src/x.min.js']) {
    const [result] = await (async () => {
      const { ESLint } = createRequire(join(TOOLS, 'package.json'))('eslint');
      const e = new ESLint({ cwd: KIT, overrideConfigFile: join(TOOLS, 'eslint.config.mjs') });
      return [await e.isPathIgnored(join(KIT, file))];
    })();
    assert.equal(result, true, file);
  }
});

test('existing lint: its security selectors are the template ones, so the two stay in step', async () => {
  const config = await import(pathToFileURL(join(ROOT, 'guardrails/lint/existing-node/eslint.config.mjs')).href).catch(() => undefined);
  const template = readFileSync(join(ROOT, 'guardrails/lint/express-react/eslint.config.mjs'), 'utf8');
  const source = readFileSync(join(ROOT, 'guardrails/lint/existing-node/eslint.config.mjs'), 'utf8');
  const selectors = [...source.matchAll(/selector:\s*\n?\s*(['"`])((?:(?!\1).)+)\1/g)].map((m) => m[2]);
  assert.ok(selectors.length >= 15, `found ${selectors.length}`);
  for (const s of selectors.filter((s) => !s.includes('${'))) assert.ok(template.includes(s), `not in the template config: ${s}`);
  if (config) assert.ok(config.SECURITY_SYNTAX.length >= 14);
});

// ---------- the runner (.metayb/checks/standards-lint.mjs) ----------

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const runner = () => import(pathToFileURL(join(ROOT, 'guardrails/checks/standards-lint.mjs')).href);
const at = (file) => join(ROOT, file);

test('standards-lint: inline-config notes and unparsable files are not findings; exceptions cover their files only', async () => {
  const { countedMessages } = await runner();
  const results = [
    {
      filePath: at('src/a.js'),
      messages: [
        { ruleId: null, severity: 1, message: "'// eslint-disable-line' has no effect because you have 'noInlineConfig'" },
        { ruleId: 'no-eval', severity: 2, line: 3, column: 1, message: 'eval can be harmful.' },
        { ruleId: 'complexity', severity: 2, line: 9, column: 1, message: 'too complex' },
      ],
    },
    { filePath: at('src/flow.js'), messages: [{ ruleId: null, fatal: true, severity: 2, message: 'Parsing error: x' }] },
    { filePath: at('src/b.js'), messages: [{ ruleId: 'complexity', severity: 2, line: 1, column: 1, message: 'too complex' }] },
  ];
  const register = [
    {
      id: 'EX-001',
      rule: 'eslint:complexity',
      files: ['src/a.js'],
      reason: 'generated parser table',
      fix_plan: 'split it',
      approved_by: ['lead', 'group member'],
      approved_on: day(-1),
      expires: day(30), // at most 90 days, or the register rejects it
    },
  ];
  const r = countedMessages(results, register, ROOT);
  assert.deepEqual(r.problems, ['src/a.js:3:1  no-eval  eval can be harmful.', 'src/b.js:1:1  complexity  too complex']);
  assert.deepEqual(r.unparsed, ['src/flow.js: Parsing error: x']);
  assert.equal(r.excepted, 1);
});

test('standards-lint: old findings are counted from the suppressions file; pre-push passes only code files that exist', async () => {
  const { suppressedCount, parseArgs } = await runner();
  assert.equal(suppressedCount(JSON.stringify({ 'src/a.js': { 'no-eval': { count: 2 }, complexity: { count: 1 } }, 'b.ts': { 'max-lines': { count: 1 } } })), 4);
  assert.equal(suppressedCount(''), 0);
  assert.deepEqual(parseArgs(['--files', 'package.json', 'guardrails/checks/standards-lint.mjs', 'gone.ts']).files, [
    'guardrails/checks/standards-lint.mjs',
  ]);
  assert.equal(parseArgs([]).files, undefined);
  assert.equal(parseArgs(['--prune']).prune, true);
});
