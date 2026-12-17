// Tests for the Metayb AI guards. Run: node --test
// Fake secrets are built at runtime so this file never contains one (keeps Gitleaks quiet).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { editsFromInput, parsePatch } from '../lib/guard-io.mjs';
import { findSecrets, isEnvFile } from '../lib/secrets.mjs';
import { protectedReason } from '../lib/protected.mjs';

const GUARDS = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAKE = {
  aws: 'AKIA' + 'Q'.repeat(16),
  github: 'ghp_' + 'a1B2'.repeat(9),
  key: '-----BEGIN ' + 'RSA PRIVATE KEY-----',
  password: 'pass' + 'word = "' + 'S3cr3tV4lue!' + '"',
  dbUrl: 'postgres://app:' + 'Real' + 'Pass123' + '@db.internal:5432/app',
};

function run(guard, tool, input) {
  const r = spawnSync(process.execPath, [join(GUARDS, guard), `--tool=${tool}`], {
    input: JSON.stringify(input),
    encoding: 'utf8',
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

// Hook input in the shape each tool sends.
const claudeWrite = (file_path, content) => ({ tool_name: 'Write', tool_input: { file_path, content } });
const claudeEdit = (file_path, new_string) => ({ tool_name: 'Edit', tool_input: { file_path, old_string: 'x', new_string } });
const cursorWrite = (file_path, content) => ({ hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { file_path, content } });
const codexPatch = (path, lines) => ({
  tool_name: 'apply_patch',
  tool_input: { command: ['*** Begin Patch', `*** Add File: ${path}`, ...lines.map((l) => `+${l}`), '*** End Patch'].join('\n') },
});

// ---------- lib ----------

test('findSecrets spots real-looking secrets and names them without values', () => {
  assert.deepEqual(findSecrets(`const k = '${FAKE.aws}';`), ['AWS access key ID']);
  assert.ok(findSecrets(FAKE.key).includes('private key'));
  assert.ok(findSecrets(FAKE.github).includes('GitHub token'));
  assert.ok(findSecrets(FAKE.password).includes('hard-coded credential'));
  assert.ok(findSecrets(FAKE.dbUrl).includes('connection string with password'));
});

test('findSecrets ignores placeholders and config reads', () => {
  assert.deepEqual(findSecrets('password = "changeme"'), []);
  assert.deepEqual(findSecrets('apiKey: "<your-api-key>"'), []);
  assert.deepEqual(findSecrets('DATABASE_URL=postgres://app:example@localhost:5432/app'), []);
  assert.deepEqual(findSecrets('const password = config.get("DB_PASSWORD");'), []);
});

test('isEnvFile blocks .env files but allows the example file', () => {
  for (const n of ['.env', '.env.local', '.env.production']) assert.equal(isEnvFile(n), true, n);
  for (const n of ['env.example', '.env.example', '.env.sample', 'environment.ts']) assert.equal(isEnvFile(n), false, n);
});

test('protectedReason covers lockfiles, configs and AI-tool settings', () => {
  for (const p of ['package-lock.json', 'lefthook.yml', '.github/workflows/x.yml', 'C:\\work\\app\\.metayb.yml',
    '/work/app/.cursor/hooks.json', '.codex/hooks.json', '.claude/settings.json', '.agents/skills/x/SKILL.md', 'AGENTS.md',
    'apps/api/.dependency-cruiser.cjs', 'eslint.config.mjs',
    // an AI tool must not widen the secret scan's allow-list (v0.1.1)
    '.gitleaks.toml', '.gitleaksignore', 'C:\\work\\app\\.gitleaks.toml']) {
    assert.ok(protectedReason(p), p);
  }
  for (const p of ['src/modules/notes/notes.service.ts', 'apps/api/src/modules/notes/notes.feature.ts', 'APPLICATION.md', 'test/notes.e2e-spec.ts']) {
    assert.equal(protectedReason(p), null, p);
  }
});

test('parsePatch reads Codex apply_patch headers and added lines', () => {
  const edits = parsePatch('*** Begin Patch\n*** Update File: a.ts\n-old\n+new\n*** Add File: b.ts\n+hello\n*** End Patch');
  assert.deepEqual(edits, [{ path: 'a.ts', text: 'new\n' }, { path: 'b.ts', text: 'hello\n' }]);
});

test('editsFromInput handles Claude, Cursor and Codex shapes', () => {
  assert.equal(editsFromInput(claudeEdit('a.ts', 'x'))[0].path, 'a.ts');
  assert.equal(editsFromInput(cursorWrite('b.ts', 'y'))[0].text, 'y');
  assert.equal(editsFromInput(codexPatch('c.ts', ['z'])).at(-1).path, 'c.ts');
});

// ---------- block-secrets ----------

for (const tool of ['claude', 'cursor', 'codex']) {
  const write = tool === 'codex' ? (p, c) => codexPatch(p, c.split('\n')) : tool === 'cursor' ? cursorWrite : claudeWrite;

  test(`block-secrets (${tool}) denies a secret with exit 2 and does not print it`, () => {
    const r = run('block-secrets.mjs', tool, write('src/aws.ts', `export const key = '${FAKE.aws}';`));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /AWS access key ID/);
    assert.ok(!r.stderr.includes(FAKE.aws) && !r.stdout.includes(FAKE.aws));
  });

  test(`block-secrets (${tool}) denies writing .env`, () => {
    const r = run('block-secrets.mjs', tool, write('.env', 'PORT=3000'));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /env\.example/);
  });

  test(`block-secrets (${tool}) allows normal code and env.example`, () => {
    assert.equal(run('block-secrets.mjs', tool, write('src/a.ts', 'export const a = 1;')).code, 0);
    assert.equal(run('block-secrets.mjs', tool, write('env.example', 'DB_PASSWORD=changeme')).code, 0);
  });
}

test('block-secrets checks every edit in a Claude Edit call', () => {
  assert.equal(run('block-secrets.mjs', 'claude', claudeEdit('src/a.ts', FAKE.key)).code, 2);
});

test('Cursor gets JSON on stdout for allow and deny', () => {
  assert.deepEqual(JSON.parse(run('block-secrets.mjs', 'cursor', cursorWrite('a.ts', 'ok')).stdout), { permission: 'allow' });
  const denied = JSON.parse(run('block-secrets.mjs', 'cursor', cursorWrite('.env', 'X=1')).stdout);
  assert.equal(denied.permission, 'deny');
});

test('empty or broken hook input is allowed (nothing to check)', () => {
  const r = spawnSync(process.execPath, [join(GUARDS, 'block-secrets.mjs'), '--tool=claude'], { input: 'not json', encoding: 'utf8' });
  assert.equal(r.status, 0);
});

// ---------- protect-files ----------

test('protect-files asks the developer in Claude Code', () => {
  const r = run('protect-files.mjs', 'claude', claudeEdit('package-lock.json', '{}'));
  assert.equal(r.code, 0);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'ask');
});

test('protect-files denies in Cursor and Codex (no enforced ask)', () => {
  assert.equal(run('protect-files.mjs', 'cursor', cursorWrite('.cursor/hooks.json', '{}')).code, 2);
  const r = run('protect-files.mjs', 'codex', codexPatch('.github/workflows/ci.yml', ['on: push']));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /developer must make or confirm/);
});

test('protect-files allows normal source files', () => {
  assert.equal(run('protect-files.mjs', 'claude', claudeWrite('src/modules/notes/notes.service.ts', 'x')).code, 0);
  assert.equal(run('protect-files.mjs', 'codex', codexPatch('src/a.ts', ['x'])).code, 0);
});
