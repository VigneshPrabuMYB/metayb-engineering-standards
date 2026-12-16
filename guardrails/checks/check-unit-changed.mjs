// pre-push: the unit tests affected by this branch's changes (decided 2026-12-15, to keep pre-push
// within 60 s; PLAN R5). npm run verify still runs every test before a PR.
//
//   1. The base is where this branch left develop, else main (the remote copy first).
//      Without one, every unit test runs.
//   2. Only the workspaces the branch touched run; a change to a root dependency file runs them all.
//   3. Inside each, Vitest's --changed=<base> runs the tests whose files, or the files they import,
//      changed (with "=": a separate value would be read as a file filter).

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const CANDIDATES = ['origin/develop', 'origin/main', 'develop', 'main'];
// Root files that change what every workspace installs or runs.
const ROOT_TRIGGERS = new Set(['package.json', 'package-lock.json', '.npmrc']);

const realGit = (args) => spawnSync('git', args, { encoding: 'utf8' });

export function findBase(git = realGit) {
  for (const ref of CANDIDATES) {
    if (git(['rev-parse', '--verify', '--quiet', ref]).status !== 0) continue;
    const base = git(['merge-base', 'HEAD', ref]);
    if (base.status === 0 && base.stdout.trim()) return base.stdout.trim();
  }
  return undefined;
}

export function workspacesToTest(changedFiles, workspaces) {
  if (changedFiles.some((file) => ROOT_TRIGGERS.has(file))) return [...workspaces];
  return workspaces.filter((ws) => changedFiles.some((file) => file.startsWith(`${ws}/`)));
}

export function unitTestArgs(base, workspaces) {
  if (!base) return ['run', '--silent', 'test:unit', '--workspaces', '--if-present'];
  const chosen = workspaces.flatMap((ws) => ['-w', ws]);
  return ['run', '--silent', 'test:unit', ...chosen, '--if-present', '--', `--changed=${base}`, '--passWithNoTests'];
}

function main() {
  const base = findBase();
  const all = JSON.parse(readFileSync('package.json', 'utf8')).workspaces ?? [];
  let workspaces = all;
  if (base) {
    // Committed changes since the base, plus anything not yet committed.
    const changed = realGit(['diff', '--name-only', base]).stdout.split('\n').filter(Boolean);
    workspaces = workspacesToTest(changed, all);
    if (workspaces.length === 0) {
      console.log('unit tests: this branch changes no workspace code; nothing to run (verify runs everything)');
      return;
    }
    console.log(`unit tests affected since ${base.slice(0, 12)} in ${workspaces.join(', ')}`);
  } else console.log('no develop or main branch found: every unit test');
  // npm is a .cmd file on Windows and needs a shell; the words are fixed, workspace paths and a commit hash.
  const result = spawnSync(['npm', ...unitTestArgs(base, workspaces)].join(' '), { stdio: 'inherit', shell: true });
  process.exit(result.status ?? 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
