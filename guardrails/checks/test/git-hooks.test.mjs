// Tests for the checks Lefthook runs: branch name (pre-push), staged files and secret scan (pre-commit).
// Fake secrets are never needed here: Gitleaks itself is injected.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkBranch } from '../check-branch.mjs';
import { checkStagedFiles, MAX_FILE_BYTES } from '../check-staged.mjs';
import { runSecretScan } from '../check-secrets.mjs';
import { isEnvFile as guardIsEnvFile } from '../../guards/lib/secrets.mjs';
import { isEnvFile } from '../check-staged.mjs';

const CHECKS = join(dirname(fileURLToPath(import.meta.url)), '..');
const TICKET = { ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+' };

// ---------- branch name ----------

test('branch: allowed patterns (coding-standards/git.md)', () => {
  for (const name of [
    'feature/ABC-12-notes-read-api',
    'fix/ABC-7-null-title',
    'spec/AB2-100-notes',
    'chore/bump-prisma',
    'main',
    'develop',
    'release/1.4.0',
    'release/2026-12',
  ]) {
    assert.deepEqual(checkBranch(name, TICKET), { ok: true }, name);
  }
});

test('branch: refuses anything else with the expected pattern in the message', () => {
  for (const name of [
    'feature/notes-read-api', // no ticket
    'feature/abc-12-notes', // ticket does not match the pattern
    'feature/ABC-12-Notes', // slug not lower case
    'feature/ABC-12-no', // slug too short
    `feature/ABC-12-${'a'.repeat(41)}`, // slug too long
    'chore/ab',
    'hotfix/ABC-1-crash',
    'master',
    'release/',
    'my-branch',
  ]) {
    const r = checkBranch(name, TICKET);
    assert.equal(r.ok, false, name);
    assert.match(r.message, /feature\/<TICKET>-<slug>/, name);
  }
});

test('branch: fails for every branch until the project sets ticket_pattern', () => {
  for (const name of ['main', 'chore/bump-prisma', 'feature/ABC-12-notes']) {
    const r = checkBranch(name, { ticket_pattern: 'TODO' });
    assert.equal(r.ok, false);
    assert.match(r.message, /ticket_pattern/);
  }
});

test('branch: a detached HEAD (rebase, tag checkout) is not checked', () => {
  assert.equal(checkBranch('HEAD', TICKET).ok, true);
});

// ---------- staged files ----------

test('staged files: blocks .env files, build output and files over 5 MB', () => {
  const problems = checkStagedFiles([
    { path: '.env', size: 10 },
    { path: 'config/.env.production', size: 10 },
    { path: 'dist/main.js', size: 10 },
    { path: 'coverage/lcov.info', size: 10 },
    { path: 'reports/review/pre-pr-review.md', size: 10 },
    { path: 'node_modules/x/index.js', size: 10 },
    { path: 'src/generated/prisma/client.ts', size: 10 },
    { path: 'tsconfig.tsbuildinfo', size: 10 },
    { path: 'assets/video.mp4', size: MAX_FILE_BYTES + 1 },
  ]);
  assert.equal(problems.length, 9);
  assert.match(problems.join('\n'), /\.env.*never committed/);
  assert.match(problems.join('\n'), /assets\/video\.mp4.*5 MB/);
});

test('staged files: allows the example env file, source and files at the size limit', () => {
  assert.deepEqual(
    checkStagedFiles([
      { path: 'env.example', size: 10 },
      { path: 'src/modules/notes/notes.service.ts', size: 10 },
      { path: 'docs/distribution.md', size: 10 },
      { path: 'assets/logo.png', size: MAX_FILE_BYTES },
    ]),
    [],
  );
});

test('staged files: .env detection matches the AI guard exactly', () => {
  for (const name of ['.env', '.env.local', '.ENV', 'env.example', '.env.example', '.env.sample', 'app.env', 'environment.ts']) {
    assert.equal(isEnvFile(name), guardIsEnvFile(name), name);
  }
});

test('staged files: the script blocks a staged .env in a real repository', () => {
  const repo = mkdtempSync(join(tmpdir(), 'metayb-staged-'));
  try {
    const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    git('init', '-q');
    mkdirSync(join(repo, 'src'));
    writeFileSync(join(repo, 'src', 'ok.ts'), 'export const ok = 1;\n');
    git('add', 'src/ok.ts');
    const clean = spawnSync(process.execPath, [join(CHECKS, 'check-staged.mjs')], { cwd: repo, encoding: 'utf8' });
    assert.equal(clean.status, 0, clean.stderr);

    writeFileSync(join(repo, '.env'), 'NAME=value\n');
    git('add', '-f', '.env');
    const blocked = spawnSync(process.execPath, [join(CHECKS, 'check-staged.mjs')], { cwd: repo, encoding: 'utf8' });
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /\.env/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

// ---------- secret scan (Gitleaks) ----------

function fakeExec(responses) {
  const calls = [];
  const exec = (cmd, args) => {
    calls.push([cmd, ...args].join(' '));
    const key = args[0];
    return responses[key] ?? { status: 0, stdout: '', stderr: '' };
  };
  return { exec, calls };
}

test('secrets: fails with install instructions when Gitleaks is missing (decided 2026-12-09)', () => {
  const { exec } = fakeExec({ version: { error: Object.assign(new Error('spawn gitleaks ENOENT'), { code: 'ENOENT' }) } });
  const r = runSecretScan(exec);
  assert.equal(r.ok, false);
  assert.match(r.message, /winget install/);
  assert.match(r.message, /brew install gitleaks/);
});

test('secrets: asks for an upgrade below Gitleaks 8.19 (no `gitleaks git` command)', () => {
  const { exec } = fakeExec({ version: { status: 0, stdout: 'v8.18.4\n' } });
  const r = runSecretScan(exec);
  assert.equal(r.ok, false);
  assert.match(r.message, /8\.19/);
});

test('secrets: scans only staged changes, redacted, and fails when Gitleaks finds a leak', () => {
  const clean = fakeExec({ version: { status: 0, stdout: '8.28.0\n' }, git: { status: 0 } });
  assert.deepEqual(runSecretScan(clean.exec), { ok: true });
  assert.equal(clean.calls[1], 'gitleaks git --pre-commit --staged --redact --no-banner --exit-code 1');

  const leak = fakeExec({ version: { status: 0, stdout: '8.28.0\n' }, git: { status: 1 } });
  const r = runSecretScan(leak.exec);
  assert.equal(r.ok, false);
  assert.match(r.message, /secret/i);
  assert.match(r.message, /rotate/i);
});

test('secrets: a Gitleaks crash fails the commit (never passes silently)', () => {
  const { exec } = fakeExec({ version: { status: 0, stdout: '8.28.0\n' }, git: { status: 126, stderr: 'boom' } });
  assert.equal(runSecretScan(exec).ok, false);
});
