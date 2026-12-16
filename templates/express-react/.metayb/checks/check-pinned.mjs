// npm run verify: every dependency is an exact version, and a lockfile is committed.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { applyBaseline, passLine } = createRequire(import.meta.url)('./lib/baseline.cjs');

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const LOCAL = /^(?:file|link|workspace):/;
const ALIAS = /^npm:(?:@[^/@]+\/)?[^@]+@(.+)$/;
const SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies'];
export const LOCKFILES = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock'];

function isExact(spec) {
  if (LOCAL.test(spec)) return true;
  const alias = ALIAS.exec(spec);
  return EXACT.test(alias ? alias[1] : spec);
}

/** @param {object} pkg package.json  @param {string[]} lockfiles lockfile names that exist */
export function checkPinned(pkg, lockfiles) {
  const problems = [];
  if (!LOCKFILES.some((name) => lockfiles.includes(name))) {
    problems.push('no lockfile: run npm install and commit package-lock.json');
  }
  for (const section of SECTIONS) {
    for (const [name, spec] of Object.entries(pkg[section] ?? {})) {
      if (!isExact(spec)) problems.push(`${section}.${name}: "${spec}" is not an exact version (use npm install --save-exact)`);
    }
  }
  checkOverrides(pkg.overrides ?? {}, 'overrides', problems);
  return problems;
}

// npm overrides may nest: { "parent": { ".": "2.0.0", "child": "1.0.0" } }
function checkOverrides(overrides, path, problems) {
  for (const [name, spec] of Object.entries(overrides)) {
    const where = name === '.' ? path : `${path}.${name}`;
    if (spec && typeof spec === 'object') checkOverrides(spec, where, problems);
    else if (!isExact(String(spec))) problems.push(`${where}: "${spec}" is not an exact version`);
  }
}

/**
 * The folders of the npm workspaces (`"workspaces": ["apps/*", "tools/x"]`) that hold a package.json.
 * @param {{ workspaces?: string[] | { packages?: string[] } }} rootPkg
 * @param {{ exists: (path: string) => boolean, list: (dir: string) => string[] }} fs
 */
export function workspaceDirs(rootPkg, fs) {
  const patterns = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : (rootPkg.workspaces?.packages ?? []);
  const dirs = [];
  for (const pattern of patterns) {
    const candidates = pattern.endsWith('/*') ? fs.list(pattern.slice(0, -2)).map((name) => `${pattern.slice(0, -2)}/${name}`) : [pattern];
    for (const dir of candidates) if (fs.exists(`${dir}/package.json`)) dirs.push(dir);
  }
  return dirs.sort();
}

/** @param {{ file: string, pkg: object }[]} files root package.json first  @param {string[]} lockfiles at the root */
export function pinnedProblemsAcross(files, lockfiles) {
  return files.flatMap(({ file, pkg }, i) => checkPinned(pkg, i === 0 ? lockfiles : LOCKFILES).map((p) => `${file}: ${p}`));
}

function main() {
  const root = JSON.parse(readFileSync('package.json', 'utf8'));
  const dirs = workspaceDirs(root, { exists: existsSync, list: (dir) => (existsSync(dir) ? readdirSync(dir) : []) });
  const files = [
    { file: 'package.json', pkg: root },
    ...dirs.map((dir) => ({ file: `${dir}/package.json`, pkg: JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')) })),
  ];
  const problems = applyBaseline(
    'check-pinned',
    pinnedProblemsAcross(files, LOCKFILES.filter((name) => existsSync(name))),
  );
  if (problems.length > 0) {
    console.error(`check-pinned:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(passLine('check-pinned', problems, 'every dependency is pinned to an exact version.'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
