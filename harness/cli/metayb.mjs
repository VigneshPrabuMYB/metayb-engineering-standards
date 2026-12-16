#!/usr/bin/env node
// The metayb command (PLAN R18). Run it from this repository, by tag, without installing anything:
//   npx github:<org>/metayb-engineering-standards#v0.1.0 create <name>
//
//   create <name> [--no-install] [--no-git]   a new project from templates/express-react (M2)
//   sync [--apply] [--overwrite]              update this project to the version this command comes from (M3)
//   add                                       add the standards to an existing project (after the pilot)

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sync as syncProject, SyncError } from './sync.mjs';

export class CliError extends Error {}

/** Updates the project (default: the current folder) to this version's template. */
export function sync({ source = TEMPLATE, ...options }) {
  try {
    return syncProject({ source, ...options });
  } catch (error) {
    if (error instanceof SyncError) throw new CliError(error.message);
    throw error;
  }
}

const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'templates', 'express-react');
// npm package name rules: lower case, digits, dots, hyphens and underscores; no path characters.
const NAME = /^[a-z0-9][a-z0-9._-]{0,213}$/;
// Installed, built and local-only files never travel into a new project.
const SKIP_DIRS = new Set(['node_modules', 'reports', 'dist', 'coverage', '.turbo']);
const SKIP_PATHS = new Set(['apps/api/src/generated']);
const isEnvFile = (name) => name === '.env' || name.startsWith('.env.');

function copyTemplate(target) {
  cpSync(TEMPLATE, target, {
    recursive: true,
    filter: (source) => {
      const rel = relative(TEMPLATE, source).split('\\').join('/');
      const name = basename(source);
      return !SKIP_DIRS.has(name) && !SKIP_PATHS.has(rel) && !isEnvFile(name) && !name.endsWith('.tsbuildinfo');
    },
  });
}

function nameProject(target, name) {
  const pkgPath = join(target, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  writeFileSync(pkgPath, `${JSON.stringify({ ...pkg, name, version: '0.1.0' }, null, 2)}\n`);
  const readme = join(target, 'README.md');
  writeFileSync(readme, readFileSync(readme, 'utf8').replace(/^# .*\n/, `# ${name}\n`));
}

function run(cmd, args, cwd, log) {
  log(`> ${cmd} ${args.join(' ')}`);
  // npm is a .cmd file on Windows and needs a shell; then pass one command string (the words are fixed here).
  const viaShell = process.platform === 'win32' && cmd === 'npm';
  const result = viaShell
    ? spawnSync([cmd, ...args].join(' '), { cwd, stdio: 'inherit', shell: true })
    : spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) throw new CliError(`${cmd} ${args.join(' ')} failed in ${cwd}`);
}

export function create(name, { cwd = process.cwd(), install = true, git = true, log = console.log } = {}) {
  if (!NAME.test(name ?? '')) {
    throw new CliError(
      `"${name}" is not a valid project name: use lower case letters, digits and hyphens, e.g. billing-portal.`,
    );
  }
  const target = resolve(cwd, name);
  if (existsSync(target) && readdirSync(target).length > 0) throw new CliError(`${target} exists and is not empty.`);
  copyTemplate(target);
  nameProject(target, name);
  // Git first, so npm ci installs the Git hooks into the new repository.
  if (git) run('git', ['init', '-b', 'main'], target, log);
  if (install) run('npm', ['ci'], target, log);
  log(`
Created ${name} in ${target}.

Next:
  1. The pod lead sets ticket_pattern and tier in .metayb.yml (with a standards-group member).
  2. cd ${name}, then follow README.md: env files, docker compose up -d, npm run dev:api / dev:web.
  3. Keep or delete the notes example (APPLICATION.md says how).`);
  return target;
}

function main(args) {
  const [command, ...rest] = args;
  if (command === 'create') {
    create(
      rest.find((a) => !a.startsWith('--')),
      { install: !rest.includes('--no-install'), git: !rest.includes('--no-git') },
    );
    return 0;
  }
  if (command === 'sync' && !rest.includes('--help')) {
    sync({ apply: rest.includes('--apply'), overwrite: rest.includes('--overwrite') });
    return 0;
  }
  if (command === 'add') throw new CliError('add is not available yet: it comes after the pilot (PLAN R18).');
  console.error(
    'Usage: metayb create <name> [--no-install] [--no-git]\n       metayb sync [--apply] [--overwrite]   (run inside the project)',
  );
  return 2;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    console.error(`metayb: ${error.message}`);
    process.exitCode = 1;
  }
}
