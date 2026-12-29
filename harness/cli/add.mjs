// metayb add: put the standards into an existing Node project (decided 2026-12-16).
//   cd my-project && npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.2 add
//
// Copies the existing-project kit (templates/existing-node, assembled from the pillars): the rules as
// .metayb/AGENTS.md, the AI commands and edit guards, the Git hooks (secrets, banned files, commit
// message, branch name), the checks behind `npm run verify`, and .metayb.yml. The project keeps its
// own structure, formatting and lint. Its own files are never overwritten: AGENTS.md and CLAUDE.md get
// a pointer to .metayb/AGENTS.md, and a PR template or AI-tool hook file it already has is kept
// ("declined": sync leaves it alone too). Problems the project already has are recorded in
// .metayb/baseline.json (and, for the standards' lint, .metayb/lint-suppressions.json and
// .metayb/arch-known-violations.json), so only new ones fail. It stops, writing nothing, when the project has
// Husky or Lefthook hooks, another package manager, or a script name the standards need.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliError } from './errors.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const KIT = join(REPO, 'templates', 'existing-node');
const NPMRC = join(REPO, 'guardrails', 'dependencies', 'npmrc');

// Files a project may already have its own version of: kept, and never synced.
const KEEP_THEIRS = new Set(['.github/pull_request_template.md', '.cursor/hooks.json', '.codex/hooks.json']);
// Files a project may already have its own version of that must hold the standards' settings too.
const MERGE_HINTS = {
  '.gitleaks.toml':
    ".gitleaks.toml exists: merge it by hand with the standards' one (keep useDefault = true and allow the path .metayb/managed.json), ask the standards group",
};
// The checks whose existing problems go into the baseline.
export const BASELINE_CHECKS = [
  'check-pinned',
  'check-audit',
  'check-licences',
  'check-dependency-policy',
  'check-tls',
  'check-todo-tests',
];
// Recorded only after npm install (v0.1.2): the project's own steps need its packages, the
// standards' lint installs its tools in .metayb/lint.
export const INSTALLED_BASELINE_CHECKS = ['verify', 'standards-lint'];
const POINTER = '<!-- metayb:standards -->';

const hash = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const has = (root, path) => existsSync(join(root, path));

/** Every reason the project can't take the standards as it is. Empty: go ahead. */
function blockers(root, kitPkg) {
  if (!has(root, 'package.json')) return ['no package.json: add works on Node projects only (v0.1)'];
  if (has(root, '.metayb.yml'))
    return ['this project already has the Metayb standards (.metayb.yml): update it with npm run standards:sync'];
  const found = [];
  const pkg = readJson(join(root, 'package.json'));
  if (!has(root, '.git')) found.push('not a Git repository: run git init first (the hooks need it)');
  const otherLocks = ['yarn.lock', 'pnpm-lock.yaml'].filter((lock) => has(root, lock));
  for (const lock of otherLocks) found.push(`${lock}: v0.1 supports npm only (package-lock.json)`);
  // With another lockfile, npm install would only add a second one (fixed in v0.1.1).
  if (otherLocks.length === 0 && !has(root, 'package-lock.json'))
    found.push('no package-lock.json: run npm install and commit it first');
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  if (deps.husky || has(root, '.husky') || /husky/.test(pkg.scripts?.prepare ?? '')) {
    const hooks = has(root, '.husky') ? readdirSync(join(root, '.husky')).filter((f) => !f.startsWith('_')) : [];
    found.push(
      `Husky is set up: two hook managers conflict. Move these hooks into lefthook.yml after add, then remove Husky: ${
        hooks.map((h) => `.husky/${h}`).join(', ') || '(no hook files)'
      }`,
    );
  }
  for (const file of ['lefthook.yml', 'lefthook.yaml', '.lefthook.yml'])
    if (has(root, file)) found.push(`${file} exists: merge it by hand with the standards' lefthook.yml (ask the standards group)`);
  for (const [name, value] of Object.entries(kitPkg.scripts))
    if (pkg.scripts?.[name] !== undefined && pkg.scripts[name] !== value)
      found.push(`script "${name}" exists in package.json: rename it, the standards need the name`);
  return found;
}

/** Kit files that would overwrite one of the project's own: kept (declined) or a conflict. */
function sortFiles(root, manifest) {
  const declined = [];
  const conflicts = [];
  for (const path of Object.keys(manifest.files)) {
    if (!has(root, path) || hash(readFileSync(join(root, path), 'utf8')) === manifest.files[path]) continue;
    if (KEEP_THEIRS.has(path)) declined.push(path);
    else conflicts.push(MERGE_HINTS[path] ?? `${path} exists in this project`);
  }
  return { declined: declined.sort(), conflicts };
}

function copyKit(root, manifest, declined) {
  for (const path of Object.keys(manifest.files)) {
    if (declined.includes(path)) continue;
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(join(KIT, path), join(root, path));
  }
  for (const own of ['.metayb.yml', '.metayb/exceptions.yml'])
    if (!has(root, own)) cpSync(join(KIT, own), join(root, own));
  const files = Object.fromEntries(Object.entries(manifest.files).filter(([path]) => !declined.includes(path)));
  writeFileSync(
    join(root, '.metayb', 'managed.json'),
    `${JSON.stringify({ ...manifest, files, ...(declined.length > 0 ? { declined } : {}) }, null, 2)}\n`,
  );
}

/** AGENTS.md (Codex, Cursor) and CLAUDE.md point at .metayb/AGENTS.md; the project's own text stays. */
function pointAiTools(root) {
  const agents = `${POINTER}\n> **Metayb standards:** read and follow \`.metayb/AGENTS.md\` before any change. Where this file disagrees, \`.metayb/AGENTS.md\` wins.\n\n`;
  const claude = `${POINTER}\n@.metayb/AGENTS.md\n\n`;
  for (const [file, block] of [
    ['AGENTS.md', agents],
    ['CLAUDE.md', claude],
  ]) {
    const current = has(root, file) ? readFileSync(join(root, file), 'utf8') : '';
    if (!current.includes(POINTER)) writeFileSync(join(root, file), block + current);
  }
}

/** Adds the standards' scripts, tools and allowed install scripts; keeps everything the project has. */
function mergePackage(root, kitPkg, log) {
  const path = join(root, 'package.json');
  const pkg = readJson(path);
  pkg.scripts = { ...pkg.scripts, ...kitPkg.scripts };
  pkg.devDependencies ??= {};
  for (const [name, version] of Object.entries(kitPkg.devDependencies)) {
    const theirs = pkg.dependencies?.[name] ?? pkg.devDependencies[name];
    if (theirs === undefined) pkg.devDependencies[name] = version;
    else if (theirs !== version) log(`  kept ${name}@${theirs} (the standards use ${version})`);
  }
  pkg.allowScripts = { ...pkg.allowScripts, ...kitPkg.allowScripts };
  writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`);
}

/** The standards' npm settings (15-day wait, exact versions) for keys the project hasn't set. */
function mergeNpmrc(root) {
  const current = has(root, '.npmrc') ? readFileSync(join(root, '.npmrc'), 'utf8') : '';
  const keys = new Set(current.split(/\r?\n/).map((l) => l.split('=')[0].trim()));
  const wanted = readFileSync(NPMRC, 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[a-z-]+=/.test(l) && !keys.has(l.split('=')[0]));
  if (wanted.length === 0) return;
  const sep = current === '' || current.endsWith('\n') ? '' : '\n';
  writeFileSync(join(root, '.npmrc'), `${current}${sep}# Metayb standards (security area 12)\n${wanted.join('\n')}\n`);
}

function ignoreReports(root) {
  const current = has(root, '.gitignore') ? readFileSync(join(root, '.gitignore'), 'utf8') : '';
  if (/^\/?reports\/?$/m.test(current)) return;
  const sep = current === '' || current.endsWith('\n') ? '' : '\n';
  writeFileSync(join(root, '.gitignore'), `${current}${sep}# Metayb review and scan reports\nreports/\n`);
}

function runNpm(args, cwd, log) {
  log(`> npm ${args.join(' ')}`);
  const result = spawnSync(['npm', ...args].join(' '), { cwd, stdio: 'inherit', shell: true });
  if (result.status !== 0) throw new CliError(`npm ${args.join(' ')} failed in ${cwd}`);
}

/** Runs one check in record mode: its problems today go into .metayb/baseline.json. */
export function recordCheck(check, root, log = console.log) {
  const result = spawnSync(process.execPath, [join('.metayb', 'checks', `${check}.mjs`)], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, METAYB_RECORD_BASELINE: '1' },
    maxBuffer: 256 * 1024 * 1024,
  });
  // A check that could not run (e.g. npm audit offline) records nothing: say so, it is not "clean".
  if (result.status === 0) log(`  ${result.stdout.trim().split('\n').pop()}`);
  else log(`  ${check}: could not record (${(result.stderr || result.stdout).trim().split('\n')[0]}); run add's step again: METAYB_RECORD_BASELINE=1 node .metayb/checks/${check}.mjs`);
}

export function add({ project = process.cwd(), install = true, log = console.log, runCheck = recordCheck } = {}) {
  const kitPkg = readJson(join(KIT, 'package.json'));
  const manifest = readJson(join(KIT, '.metayb', 'managed.json'));
  const problems = blockers(project, kitPkg);
  const { declined, conflicts } = problems.length > 0 ? { declined: [], conflicts: [] } : sortFiles(project, manifest);
  if (problems.length + conflicts.length > 0)
    throw new CliError(`can't add the standards yet; nothing was changed:\n  - ${[...problems, ...conflicts].join('\n  - ')}`);

  copyKit(project, manifest, declined);
  pointAiTools(project);
  mergePackage(project, kitPkg, log);
  mergeNpmrc(project);
  ignoreReports(project);
  if (install) {
    runNpm(['install'], project, log);
    // Lefthook installs the hooks after its own install only; this also covers an npm install that was up to date.
    runNpm(['exec', '--', 'lefthook', 'install'], project, log);
  }
  log('Recording what the project already has (.metayb/baseline.json):');
  for (const check of BASELINE_CHECKS) runCheck(check, project, log);
  if (install) for (const check of INSTALLED_BASELINE_CHECKS) runCheck(check, project, log);
  else log(`  after npm install, record the rest once: ${INSTALLED_BASELINE_CHECKS.map((c) => `METAYB_RECORD_BASELINE=1 node .metayb/checks/${c}.mjs`).join(' and ')}`);
  report(project, declined, install, log);
  return { declined };
}

function report(project, declined, install, log) {
  log(`
Added the Metayb standards to ${project}.
${declined.map((p) => `  kept the project's own ${p} (not managed by the standards)`).join('\n')}
Next:
  1. ${install ? '' : 'Run npm install (it installs the Git hooks), then '}review the change with git diff and commit it on a chore/ branch,
     e.g. "chore: add the Metayb engineering standards". .metayb/baseline.json lists what was already there.
  2. The pod lead sets ticket_pattern and tier in .metayb.yml (with a standards-group member), in quotes,
     e.g. ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+'.
  3. Install Gitleaks 8.20 or later: commits are refused without it (secret scan). The hook checks new
     changes only, so scan the whole history once: gitleaks git --redact --no-banner .
     A secret found there must be rotated (changed where it is used) and reported to the pod lead;
     deleting it in a new commit does not remove it from the history.
  4. Read .metayb/AGENTS.md; before a PR run npm run verify.`);
}
