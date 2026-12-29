// metayb sync: update a project to the standards version this command comes from (PLAN R10, R18).
//   npx github:VigneshPrabuMYB/metayb-engineering-standards#<new tag> sync            shows the plan, writes nothing
//   npx github:VigneshPrabuMYB/metayb-engineering-standards#<new tag> sync --apply    writes it
//
// Only the files the standards manage change: the ones listed in .metayb/managed.json. That list
// records each file's hash as the standards shipped it, so a file the project edited is found and the
// sync stops (decided 2026-12-15) until the developer resolves it or re-runs with --overwrite after
// review. The scripts the standards define in package.json (root and each app) are managed one by
// one the same way; the project's own scripts and the rest of package.json are never touched.
// Project-owned files (APPLICATION.md, package.json apart from those scripts, src/ outside src/core, the settings files
// src/core/config/project.ts, zap/rules.tsv, generator/templates/, .metayb/exceptions.yml, ...) are never
// touched. A project that swaps a library inside src/core (R14) lists that folder under project_owned in
// .metayb.yml; sync then skips it and says so (decided 2026-12-15). core/security can't be listed:
// changing a security default needs an exception (R11). Run by the developer, on a
// chore/ branch, and reviewed like any change; CHANGELOG.md lists steps for project-owned files.
// A project given the standards by `metayb add` may have kept its own copy of some files (a PR template,
// AI-tool hook files): those are listed as `declined` in its managed.json and never synced.
// Such a project also gets, once, the baseline of a check that is new to it (v0.1.2: the project's
// own failing steps, the standards' lint), so a new check fails only on new problems there too. A
// check a release widened (it finds more than before) is recorded again, once, for the same reason:
// new blocking rules warn for one release first (PLAN R11). Each line added is printed for review.

import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { recordCheck } from './add.mjs';

const MANIFEST = join('.metayb', 'managed.json');
const { parseYaml } = createRequire(import.meta.url)('../../guardrails/checks/lib/project.cjs');
const CORE_FOLDER = /^apps\/(api|web)\/src\/core\/[a-z][a-z0-9-]*\/$/;

export class SyncError extends Error {}

const hash = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const readText = (root, path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined);

function manifestOf(root, what) {
  const text = readText(root, MANIFEST);
  if (text === undefined)
    throw new SyncError(`${what} has no ${MANIFEST.split('\\').join('/')}: is it a Metayb project?`);
  return JSON.parse(text);
}

const SCRIPT_ENTRY = /^(.+) scripts\.(.+)$/;
const scriptsIn = (root, pkg) => {
  const text = readText(root, pkg);
  return text === undefined ? undefined : (JSON.parse(text).scripts ?? {});
};

/** The same plan as for files, one entry per script: "package.json scripts.verify". */
function planScripts(project, before, after, plan) {
  const found = { add: [], update: [], remove: [], conflicts: [] };
  const pkgs = [...new Set([...Object.keys(before.scripts ?? {}), ...Object.keys(after.scripts ?? {})])];
  for (const pkg of pkgs) {
    const shippedAll = before.scripts?.[pkg] ?? {};
    const nextAll = after.scripts?.[pkg] ?? {};
    const localAll = scriptsIn(project, pkg);
    for (const name of [...new Set([...Object.keys(shippedAll), ...Object.keys(nextAll)])]) {
      const entry = `${pkg} scripts.${name}`;
      const [shipped, next] = [shippedAll[name], nextAll[name]];
      const local = localAll?.[name];
      if (local === next) continue;
      if (localAll === undefined) found.conflicts.push({ path: entry, why: `${pkg} is missing in this project` });
      else if (next === undefined) {
        if (local === shipped) found.remove.push(entry);
        else found.conflicts.push({ path: entry, why: 'removed in the new version, but edited in this project' });
      } else if (shipped === undefined) {
        if (local === undefined) found.add.push(entry);
        else found.conflicts.push({ path: entry, why: 'a project script already has this name' });
      } else if (local === shipped) found.update.push(entry);
      else
        found.conflicts.push({
          path: entry,
          why: local === undefined ? 'deleted in this project' : 'edited in this project',
        });
    }
  }
  plan.add.push(...found.add.sort());
  plan.update.push(...found.update.sort());
  plan.remove.push(...found.remove.sort());
  plan.conflicts.push(...found.conflicts.sort((x, y) => x.path.localeCompare(y.path)));
}

function writeScripts(project, source, entries) {
  const byPkg = new Map();
  for (const entry of entries) {
    const [, pkg, name] = SCRIPT_ENTRY.exec(entry);
    byPkg.set(pkg, [...(byPkg.get(pkg) ?? []), name]);
  }
  const next = manifestOf(source, 'the new standards version').scripts ?? {};
  for (const [pkg, names] of byPkg) {
    const json = JSON.parse(readText(project, pkg));
    json.scripts ??= {};
    for (const name of names) {
      const value = next[pkg]?.[name];
      if (value === undefined) delete json.scripts[name];
      else json.scripts[name] = value;
    }
    writeFileSync(join(project, pkg), `${JSON.stringify(json, null, 2)}\n`);
  }
}

/** The folders inside src/core the project took over (project_owned in .metayb.yml). */
function ownedFolders(project) {
  const yml = readText(project, '.metayb.yml');
  const listed = yml === undefined ? [] : (parseYaml(yml).project_owned ?? []);
  if (!Array.isArray(listed)) throw new SyncError('.metayb.yml: project_owned must be a list of folders');
  for (const folder of listed) {
    if (/^apps\/(api|web)\/src\/core\/security\/$/.test(folder))
      throw new SyncError(
        `.metayb.yml project_owned: ${folder} can't be listed: core/security stays managed, and changing a default needs an exception`,
      );
    if (typeof folder !== 'string' || !CORE_FOLDER.test(folder))
      throw new SyncError(
        `.metayb.yml project_owned: ${folder}: only a folder inside apps/api/src/core/ or apps/web/src/core/, ending with /`,
      );
  }
  return listed;
}

/** What a sync would do: add / update / remove, conflicts (managed files edited in this project), and
 * skipped (changes in folders the project owns). */
export function planSync(project, source) {
  const before = manifestOf(project, project);
  const after = manifestOf(source, 'the new standards version');
  const owned = ownedFolders(project);
  const declined = new Set(before.declined ?? []);
  const plan = {
    from: before.standards_version,
    to: after.standards_version,
    owned,
    add: [],
    update: [],
    remove: [],
    conflicts: [],
    skipped: [],
  };
  const paths = [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].sort();
  for (const path of paths) {
    if (declined.has(path)) continue;
    const local = readText(project, path);
    const shipped = before.files[path];
    const next = after.files[path];
    const localHash = local === undefined ? undefined : hash(local);
    const edited = shipped !== undefined && localHash !== shipped;
    if (owned.some((folder) => path.startsWith(folder))) {
      if (next !== localHash && (next !== undefined || local !== undefined)) plan.skipped.push(path);
      continue;
    }
    if (next === undefined) {
      if (local === undefined) continue;
      if (edited) plan.conflicts.push({ path, why: 'removed in the new version, but edited in this project' });
      else plan.remove.push(path);
    } else if (localHash === next) {
      continue;
    } else if (shipped === undefined && local === undefined) {
      plan.add.push(path);
    } else if (edited || shipped === undefined) {
      plan.conflicts.push({ path, why: local === undefined ? 'deleted in this project' : 'edited in this project' });
    } else if (next !== shipped) {
      plan.update.push(path);
    }
  }
  planScripts(project, before, after, plan);
  return plan;
}

function report(plan, log) {
  log(`standards ${plan.from} -> ${plan.to}`);
  for (const [title, list] of [
    ['add', plan.add],
    ['update', plan.update],
    ['remove', plan.remove],
  ]) {
    for (const path of list) log(`  ${title.padEnd(7)} ${path}`);
  }
  for (const { path, why } of plan.conflicts) log(`  CONFLICT ${path}: ${why}`);
  for (const path of plan.skipped) log(`  skipped ${path} (project-owned in .metayb.yml: not updated)`);
  if (plan.add.length + plan.update.length + plan.remove.length + plan.conflicts.length + plan.skipped.length === 0)
    log('  nothing to change');
}

function write(project, source, plan, overwrite) {
  const all = [...plan.add, ...plan.update, ...(overwrite ? plan.conflicts.map((c) => c.path) : [])];
  const scripts = [...all, ...plan.remove].filter((entry) => SCRIPT_ENTRY.test(entry));
  const take = all.filter((entry) => !SCRIPT_ENTRY.test(entry));
  writeScripts(project, source, scripts);
  for (const path of take) {
    const text = readText(source, path);
    if (text === undefined) {
      rmSync(join(project, path), { force: true });
      continue;
    }
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  }
  for (const path of plan.remove.filter((entry) => !SCRIPT_ENTRY.test(entry)))
    rmSync(join(project, path), { force: true });
  const next = JSON.parse(readText(source, MANIFEST));
  const { declined } = manifestOf(project, project);
  if (declined?.length) {
    for (const path of declined) delete next.files[path];
    next.declined = declined;
  }
  writeFileSync(join(project, MANIFEST), `${JSON.stringify(next, null, 2)}\n`);
  const yml = readText(project, '.metayb.yml');
  if (yml !== undefined) {
    writeFileSync(
      join(project, '.metayb.yml'),
      yml.replace(/^(standards_version:[ \t]*)[^ \t#\r\n]+/m, (_, key) => key + plan.to),
    );
  }
}

// The checks each release widened: old problems they newly find go into the baseline on upgrade.
const WIDENED = { '0.1.2': ['check-tls'] };
const parts = (v) => String(v).split('.').map(Number);
const newer = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

/** The checks widened by a release after `from`, up to and including `to`. */
export function widenedChecks(from, to) {
  const found = Object.entries(WIDENED)
    .filter(([version]) => newer(version, from) && !newer(version, to))
    .flatMap(([, checks]) => checks);
  return [...new Set(found)];
}

const recordedLines = (project, check) =>
  JSON.parse(readText(project, join('.metayb', 'baseline.json')) ?? '{}').checks?.[check] ?? [];

/**
 * The checks new to an existing project (one with .metayb/baseline.json) whose problems today have
 * not been recorded yet. Template projects have no baseline: every problem is new there.
 */
export function baselinesToRecord(project) {
  const text = readText(project, join('.metayb', 'baseline.json'));
  if (text === undefined) return [];
  const checks = JSON.parse(text).checks ?? {};
  const scripts = scriptsIn(project, 'package.json') ?? {};
  const todo = [];
  if (!('verify-steps' in checks)) todo.push('verify');
  if ('lint:standards' in scripts && !existsSync(join(project, '.metayb', 'lint-suppressions.json')))
    todo.push('standards-lint');
  return todo;
}

/** Plans the sync, and with apply writes it. Throws SyncError on conflicts unless overwrite. */
export function sync({
  project = process.cwd(),
  source,
  apply = false,
  overwrite = false,
  log = console.log,
  record = recordCheck,
}) {
  const plan = planSync(project, source);
  report(plan, log);
  if (!apply) {
    log('\nNothing written. Re-run with --apply on a chore/ branch, then review the change with git diff.');
    return plan;
  }
  if (plan.conflicts.length > 0 && !overwrite) {
    const list = plan.conflicts.map((c) => `${c.path} (${c.why})`).join(', ');
    throw new SyncError(
      `managed files edited in this project: ${list}. Move the local change elsewhere or into an exception, ` +
        'or re-run with --apply --overwrite after reviewing what will be lost.',
    );
  }
  write(project, source, plan, overwrite);
  const todo = baselinesToRecord(project);
  if (todo.length > 0) {
    log('\nRecording what the project already has for the new checks (.metayb/baseline.json):');
    for (const check of todo) record(check, project, log);
  }
  const widened = readText(project, join('.metayb', 'baseline.json')) === undefined ? [] : widenedChecks(plan.from, plan.to);
  if (widened.length > 0) {
    log('\nRecording old problems that widened checks now find (.metayb/baseline.json; review them in git diff):');
    for (const check of widened) {
      const before = new Set(recordedLines(project, check));
      record(check, project, log);
      for (const line of recordedLines(project, check).filter((l) => !before.has(l))) log(`  + ${check}: ${line}`);
    }
  }
  log(`\nUpdated to ${plan.to}. Review with git diff; CHANGELOG.md lists any steps for project-owned files.`);
  return plan;
}
