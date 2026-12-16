// pre-commit: staged files that must never be committed.
//   .env files (except the example), build output, files over 5 MB.
// Secrets inside files are Gitleaks' job (check-secrets.mjs).

import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const TOP_LEVEL_OUTPUT = new Set(['dist', 'build', 'coverage', 'reports']);

/** Same rule as the AI guard (guards/lib/secrets.mjs); a test keeps the two in step. */
export function isEnvFile(name) {
  if (/^(?:env\.example|\.env\.example|\.env\.sample|\.env\.template)$/i.test(name)) return false;
  return /^\.env(?:\..+)?$/i.test(name);
}

function isBuildOutput(path) {
  const parts = path.split('/');
  return (
    TOP_LEVEL_OUTPUT.has(parts[0]) ||
    parts.includes('node_modules') ||
    path.startsWith('src/generated/') ||
    path.endsWith('.tsbuildinfo')
  );
}

/** @param {{ path: string, size: number }[]} files  @returns {string[]} problems */
export function checkStagedFiles(files) {
  const problems = [];
  for (const { path, size } of files) {
    if (isEnvFile(basename(path))) problems.push(`${path}: .env files are never committed (put names and safe examples in env.example)`);
    else if (isBuildOutput(path)) problems.push(`${path}: build output is never committed (it is in .gitignore)`);
    else if (size > MAX_FILE_BYTES) problems.push(`${path}: ${(size / 1024 / 1024).toFixed(1)} MB is over the 5 MB limit`);
  }
  return problems;
}

function stagedFiles() {
  const names = spawnSync('git', ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'], { encoding: 'utf8' });
  if (names.status !== 0) throw new Error(names.stderr || 'git diff failed');
  const paths = names.stdout.split('\0').filter(Boolean);
  if (paths.length === 0) return [];
  const sizes = spawnSync('git', ['cat-file', '--batch-check=%(objectsize)'], {
    input: paths.map((p) => `:${p}`).join('\n') + '\n',
    encoding: 'utf8',
  });
  if (sizes.status !== 0) throw new Error(sizes.stderr || 'git cat-file failed');
  const lines = sizes.stdout.trim().split('\n');
  return paths.map((path, i) => ({ path, size: Number(lines[i]) || 0 }));
}

function main() {
  let problems;
  try {
    problems = checkStagedFiles(stagedFiles());
  } catch (err) {
    console.error(`check-staged: could not read the staged files: ${err.message}`);
    process.exit(1);
  }
  if (problems.length > 0) {
    console.error(`check-staged: these files cannot be committed:\n  ${problems.join('\n  ')}\nUnstage them: git restore --staged <file>`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
