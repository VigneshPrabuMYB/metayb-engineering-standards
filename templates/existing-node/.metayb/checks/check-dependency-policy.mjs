// npm run verify (check:deps-policy): packages npm audit cannot see. Adapted from the MYB Secure
// Development Toolkit's dependency-policy guard (security areas 07 and 12).
//   - banned packages (e.g. SheetJS copies on npm), anywhere in the installed tree;
//   - versions below a known-problem floor, anywhere in the installed tree;
//   - direct dependencies that shadow a Node built-in module (`crypto`, `fs`, ...).
// npm audit only knows advisories in the GitHub database; these problems are not all there.
//
// The list is standards-owned data (.metayb/dependency-policy.yml), dated `vetted_on`; older than 90
// days gives a warning to re-vet it. A project excepts a package with an approved entry in
// .metayb/exceptions.yml (rule: package:<name>; governance/exceptions.md).

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { applyBaseline, passLine } = createRequire(import.meta.url)('./lib/baseline.cjs');

const STALE_AFTER_DAYS = 90;
const DAY_MS = 86_400_000;

const parse = (v) => (String(v).match(/(\d+)\.(\d+)\.(\d+)/) ?? []).slice(1).map(Number);
export function below(version, floor) {
  const a = parse(version);
  const b = parse(floor);
  if (a.length < 3 || b.length < 3) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** The package name of a lockfile path: node_modules/a/node_modules/@s/b -> @s/b. */
const nameOf = (path) => path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);

/** Dependencies declared by the root and each workspace (lockfile entries outside node_modules). */
export function directDependencyNames(lock) {
  const names = new Set();
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path.includes('node_modules/')) continue;
    for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
      for (const name of Object.keys(entry[section] ?? {})) names.add(name);
    }
  }
  return names;
}

/**
 * @param {{ lock: object, policy: { vetted_on?: string, banned?: Record<string,string>,
 *   floors?: Record<string,string>, shadows_builtin?: string[] },
 *   exceptions: { package?: string, reason?: string }[], today?: Date }} input
 * @returns {{ problems: string[], warnings: string[] }}
 */
export function dependencyPolicyProblems({ lock, policy, exceptions, today = new Date() }) {
  const problems = [];
  const warnings = [];
  const excepted = new Set();
  for (const ex of exceptions ?? []) {
    if (!ex?.package) continue;
    if (!ex.reason) problems.push(`exception for ${ex.package} has no reason`);
    else excepted.add(ex.package);
  }
  const banned = policy.banned ?? {};
  const floors = policy.floors ?? {};

  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (!path.includes('node_modules/') || entry.link) continue;
    const name = nameOf(path);
    if (excepted.has(name)) continue;
    const id = `${name}@${entry.version} (${path})`;
    if (banned[name]) problems.push(`${id} is not allowed: ${banned[name]}`);
    if (floors[name] && below(entry.version, floors[name])) problems.push(`${id} is below the floor ${floors[name]}`);
  }
  for (const name of directDependencyNames(lock)) {
    if ((policy.shadows_builtin ?? []).includes(name) && !excepted.has(name)) {
      problems.push(`${name} is a direct dependency that shadows a Node built-in module: use node:${name}`);
    }
  }
  if (policy.vetted_on) {
    const age = Math.floor((today.getTime() - new Date(policy.vetted_on).getTime()) / DAY_MS);
    if (age > STALE_AFTER_DAYS) {
      warnings.push(
        `the policy was vetted on ${policy.vetted_on}, ${age} days ago: re-vet it (vet-dependency, npm audit)`,
      );
    }
  }
  return { problems, warnings };
}

function main() {
  const { readYamlFile } = createRequire(import.meta.url)('./lib/project.cjs');
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const policy = readYamlFile('.metayb/dependency-policy.yml');
  // The register itself is checked by check-exceptions (fields, approvers, expiry).
  const { loadRegister, liveEntries } = createRequire(import.meta.url)('./lib/exceptions.cjs');
  const exceptions = liveEntries(loadRegister(), 'package').map((e) => ({ package: e.target, reason: e.reason }));
  const found = dependencyPolicyProblems({ lock, policy, exceptions });
  const { warnings } = found;
  const problems = applyBaseline('check-dependency-policy', found.problems);
  for (const warning of warnings) console.warn(`check-dependency-policy: warning: ${warning}`);
  if (problems.length > 0) {
    console.error(
      `check-dependency-policy (replace the package, or record an approved exception, rule: package:<name>, in .metayb/exceptions.yml):\n  ${problems.join('\n  ')}`,
    );
    process.exit(1);
  }
  console.log(passLine('check-dependency-policy', problems, 'no banned, below-floor or shadowing packages.'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
