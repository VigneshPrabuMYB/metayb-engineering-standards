// Tests for the commit message rules (coding-standards/git.md), run with the template's installed
// commitlint and the template copy of commitlint.config.js.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const TEMPLATE = join(ROOT, 'templates', 'express-react');
const skip = !existsSync(join(TEMPLATE, 'node_modules', '@commitlint', 'lint')) && 'run `npm ci` in templates/express-react first';

let check;

before(async () => {
  if (skip) return;
  const req = createRequire(join(TEMPLATE, 'package.json'));
  const load = (await import(pathToFileURL(req.resolve('@commitlint/load')).href)).default;
  const lint = (await import(pathToFileURL(req.resolve('@commitlint/lint')).href)).default;
  const config = await load({}, { file: join(TEMPLATE, 'commitlint.config.js'), cwd: TEMPLATE });
  const opts = { plugins: config.plugins, parserOpts: config.parserPreset?.parserOpts, defaultIgnores: config.defaultIgnores };
  check = async (message, extraRules = {}) => {
    const r = await lint(message, { ...config.rules, ...extraRules }, opts);
    return r.errors.map((e) => e.name).sort();
  };
});

test('good messages pass (GIT-AND-SECRETS.md examples)', { skip }, async () => {
  for (const m of [
    'test(notes): add failing boundary tests for GET /v1/notes/{id}',
    'feat(notes): return 404 when a note belongs to another user',
    'docs(spec): add APPLICATION.md entry for POST /v1/notes',
    'chore(core-auth): pin jose to 6.3.1 for the RS256 fix',
  ]) {
    assert.deepEqual(await check(m), [], m);
  }
});

test('vague messages fail, with or without a type', { skip }, async () => {
  for (const m of ['fix', 'update', 'wip', 'minor fixes', 'fix: fixed stuff', 'chore: update some things', 'chore: misc changes', 'fix(notes): minor fixes and updates']) {
    assert.notDeepEqual(await check(m), [], m);
  }
  assert.ok((await check('chore: update some things')).includes('metayb/subject-not-vague'));
});

test('format rules: type, scope case, subject case, length, full stop, body width', { skip }, async () => {
  assert.ok((await check('feature: add the read endpoint for notes')).includes('type-enum'));
  assert.ok((await check('feat(Notes): add the read endpoint for notes')).includes('scope-case'));
  assert.ok((await check('feat: Add the read endpoint for notes')).includes('subject-case'));
  assert.ok((await check('feat: add the read endpoint for notes.')).includes('subject-full-stop'));
  assert.ok((await check('feat: add read')).includes('subject-min-length'));
  assert.ok((await check(`feat: add ${'a'.repeat(70)}`)).includes('subject-max-length'));
  assert.ok((await check(`feat: add the read endpoint for notes\n\n${'word '.repeat(30)}`)).includes('body-max-line-length'));
});

test('Refs footer is optional, and must match ticket_pattern when present', { skip }, async () => {
  const pattern = { 'metayb/refs-ticket': [2, 'always', '[A-Z][A-Z0-9]+-[0-9]+'] };
  assert.deepEqual(await check('feat(notes): add the read endpoint for notes', pattern), []);
  assert.deepEqual(await check('feat(notes): add the read endpoint for notes\n\nRefs: ABC-12', pattern), []);
  assert.deepEqual(await check('feat(notes): add the read endpoint for notes\n\nRefs: nope', pattern), ['metayb/refs-ticket']);
});
