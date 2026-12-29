// Tests for the metayb CLI (R18): `create` makes a new project from the template.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { create, CliError, sync } from '../metayb.mjs';

const CLI = fileURLToPath(new URL('../metayb.mjs', import.meta.url));
const inTemp = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'metayb-cli-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const quick = { install: false, git: false, log: () => {} };

test('create copies the template, names the project, and leaves out installed and generated files', () =>
  inTemp((dir) => {
    const target = join(dir, 'billing-portal');
    create('billing-portal', { ...quick, cwd: dir });
    const pkg = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'billing-portal');
    assert.equal(pkg.version, '0.1.0');
    assert.match(readFileSync(join(target, 'README.md'), 'utf8'), /^# billing-portal\n/);
    for (const kept of [
      'AGENTS.md',
      'APPLICATION.md',
      '.metayb.yml',
      'apps/api/src/core/index.ts',
      'apps/web/src/core/index.ts',
      'generator/new-module.mjs',
      'zap/scan.mjs',
      'package-lock.json',
      '.gitignore',
    ]) {
      assert.ok(existsSync(join(target, kept)), kept);
    }
    for (const left of ['node_modules', 'reports', 'apps/api/src/generated', 'apps/api/.env', 'apps/web/dist']) {
      assert.equal(existsSync(join(target, left)), false, left);
    }
    assert.match(
      readFileSync(join(target, '.metayb.yml'), 'utf8'),
      /^ticket_pattern: TODO/m,
      'the pod lead sets the ticket pattern',
    );
  }));

test('create refuses a bad name or a folder that is not empty, and writes nothing', () =>
  inTemp((dir) => {
    for (const name of ['Billing Portal', '../escape', '', 'UPPER']) {
      assert.throws(() => create(name, { ...quick, cwd: dir }), CliError, name);
    }
    mkdirSync(join(dir, 'taken'));
    writeFileSync(join(dir, 'taken', 'keep.txt'), 'x');
    assert.throws(() => create('taken', { ...quick, cwd: dir }), /not empty/);
    assert.equal(readFileSync(join(dir, 'taken', 'keep.txt'), 'utf8'), 'x');
  }));

test('the command line: usage lists create, add and sync', () => {
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  assert.equal(cli().status, 2);
  assert.match(cli().stderr, /Usage: .*create <name>/);
  assert.match(cli('sync', '--help').stderr, /metayb sync \[--apply\]/);
  assert.match(cli().stderr, /metayb add/);
});

// A "new standards version": a fresh copy of the template with changes, and its manifest updated.
function newVersion(dir, change) {
  const root = create('next', { ...quick, cwd: dir });
  change(root);
  const manifestPath = join(root, '.metayb', 'managed.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.standards_version = '0.2.0';
  for (const path of Object.keys(manifest.files)) {
    if (!existsSync(join(root, path))) delete manifest.files[path];
    else
      manifest.files[path] = createHash('sha256')
        .update(readFileSync(join(root, path), 'utf8'))
        .digest('hex');
  }
  manifest.files['docs/standards-new.md'] = createHash('sha256').update('new\n').digest('hex');
  for (const pkg of Object.keys(manifest.scripts))
    manifest.scripts[pkg] = JSON.parse(readFileSync(join(root, pkg), 'utf8')).scripts;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return root;
}

test('sync: updates managed files the project did not edit, stops on ones it did, never touches its own', () =>
  inTemp((dir) => {
    const project = create('app', { ...quick, cwd: dir });
    const read = (path) => readFileSync(join(project, path), 'utf8');
    writeFileSync(join(project, 'lefthook.yml'), read('lefthook.yml') + '# local tweak\n');
    writeFileSync(join(project, 'APPLICATION.md'), '# our own spec\n');
    const next = newVersion(dir, (root) => {
      writeFileSync(join(root, 'AGENTS.md'), readFileSync(join(root, 'AGENTS.md'), 'utf8') + '\nNew rule.\n');
      writeFileSync(
        join(root, 'lefthook.yml'),
        readFileSync(join(root, 'lefthook.yml'), 'utf8') + '# upstream change\n',
      );
      writeFileSync(join(root, 'zap', 'rules.tsv'), 'changed upstream\n');
      rmSync(join(root, 'REVIEW.md'));
      mkdirSync(join(root, 'docs'), { recursive: true });
      writeFileSync(join(root, 'docs', 'standards-new.md'), 'new\n');
    });

    const plan = sync({ project, source: next, apply: false, log: () => {} });
    assert.deepEqual(plan.update, ['AGENTS.md']);
    assert.deepEqual(plan.add, ['docs/standards-new.md']);
    assert.deepEqual(plan.remove, ['REVIEW.md']);
    assert.deepEqual(
      plan.conflicts.map((c) => c.path),
      ['lefthook.yml'],
    );
    assert.equal(read('AGENTS.md').includes('New rule.'), false, 'a dry run writes nothing');

    assert.throws(
      () => sync({ project, source: next, apply: true, log: () => {} }),
      /edited in this project.*lefthook.yml/s,
    );
    assert.equal(read('AGENTS.md').includes('New rule.'), false, 'a refused sync writes nothing');

    sync({ project, source: next, apply: true, overwrite: true, log: () => {} });
    assert.ok(read('AGENTS.md').includes('New rule.'));
    assert.ok(read('lefthook.yml').includes('# upstream change') && !read('lefthook.yml').includes('# local tweak'));
    assert.equal(read('docs/standards-new.md'), 'new\n');
    assert.equal(existsSync(join(project, 'REVIEW.md')), false);
    assert.equal(read('APPLICATION.md'), '# our own spec\n', 'project-owned files are never touched');
    assert.notEqual(read('zap/rules.tsv'), 'changed upstream\n', "zap/rules.tsv is the project's own");
    assert.match(read('.metayb.yml'), /^standards_version: 0\.2\.0 # /m);
    assert.equal(JSON.parse(read('.metayb/managed.json')).standards_version, '0.2.0');
    assert.deepEqual(sync({ project, source: next, apply: false, log: () => {} }).update, [], 'nothing left to do');
  }));

const ownFolders = (project, ...folders) =>
  writeFileSync(
    join(project, '.metayb.yml'),
    readFileSync(join(project, '.metayb.yml'), 'utf8') + `project_owned:\n${folders.map((f) => `  - ${f}\n`).join('')}`,
  );

test('sync: src/core is managed, except the settings files and folders listed as project_owned', () =>
  inTemp((dir) => {
    const project = create('app', { ...quick, cwd: dir });
    const read = (path) => readFileSync(join(project, path), 'utf8');
    const append = (root, path, text) => writeFileSync(join(root, path), readFileSync(join(root, path), 'utf8') + text);
    append(project, 'apps/api/src/core/db/database.ts', '// swapped to another library\n');
    append(project, 'apps/api/src/core/config/project.ts', '// our settings\n');
    ownFolders(project, 'apps/api/src/core/db/');
    const next = newVersion(dir, (root) => {
      append(root, 'apps/api/src/core/db/database.ts', '// upstream fix\n');
      append(root, 'apps/api/src/core/db/scoped-access.ts', '// upstream fix\n');
      append(root, 'apps/api/src/core/errors/errors.ts', '// upstream fix\n');
      append(root, 'apps/api/src/core/config/project.ts', '// upstream example\n');
    });

    const plan = sync({ project, source: next, apply: false, log: () => {} });
    assert.deepEqual(plan.update, ['apps/api/src/core/errors/errors.ts']);
    assert.deepEqual(plan.conflicts, []);
    assert.deepEqual(plan.skipped, ['apps/api/src/core/db/database.ts', 'apps/api/src/core/db/scoped-access.ts']);

    sync({ project, source: next, apply: true, log: () => {} });
    assert.ok(read('apps/api/src/core/errors/errors.ts').endsWith('// upstream fix\n'));
    assert.ok(read('apps/api/src/core/db/database.ts').endsWith('// swapped to another library\n'));
    assert.ok(!read('apps/api/src/core/db/scoped-access.ts').includes('upstream fix'));
    assert.ok(
      read('apps/api/src/core/config/project.ts').endsWith('// our settings\n'),
      "the settings file is the project's",
    );
  }));

test('sync: project_owned accepts only folders inside src/core, never core/security', () =>
  inTemp((dir) => {
    for (const [folder, why] of [
      ['lefthook.yml', /lefthook\.yml: only a folder inside apps\/api\/src\/core\/ or apps\/web\/src\/core\//],
      ['apps/api/src/core/', /only a folder inside/],
      ['apps/api/src/core/security/', /core\/security.*exception/],
    ]) {
      const project = create(`app-${Math.random().toString(36).slice(2, 8)}`, { ...quick, cwd: dir });
      ownFolders(project, folder);
      assert.throws(() => sync({ project, source: project, apply: false, log: () => {} }), why);
    }
  }));

const editScripts = (root, pkg, change) => {
  const file = join(root, pkg);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  change(json.scripts);
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
};
const scriptsOf = (root, pkg = 'package.json') => JSON.parse(readFileSync(join(root, pkg), 'utf8')).scripts;

test("sync: adds, updates and removes the standards scripts in package.json, never the project's own", () =>
  inTemp((dir) => {
    const project = create('app', { ...quick, cwd: dir });
    editScripts(project, 'package.json', (s) => {
      s['report:sales'] = 'node scripts/sales.mjs';
    });
    const next = newVersion(dir, (root) => {
      editScripts(root, 'package.json', (s) => {
        s['check:new'] = 'node .metayb/checks/check-new.mjs';
        s.scan = 'node zap/scan.mjs --fast';
        delete s.gen;
      });
      editScripts(root, 'apps/api/package.json', (s) => {
        s['test:unit'] = 'vitest run --project unit --bail=1';
      });
    });

    const plan = sync({ project, source: next, apply: false, log: () => {} });
    const scriptsOnly = (list) => list.filter((entry) => entry.includes(' scripts.'));
    assert.deepEqual(scriptsOnly(plan.add), ['package.json scripts.check:new']);
    assert.deepEqual(scriptsOnly(plan.update), [
      'apps/api/package.json scripts.test:unit',
      'package.json scripts.scan',
    ]);
    assert.deepEqual(scriptsOnly(plan.remove), ['package.json scripts.gen']);
    assert.equal(scriptsOf(project)['check:new'], undefined, 'a dry run writes nothing');

    sync({ project, source: next, apply: true, log: () => {} });
    const after = scriptsOf(project);
    assert.equal(after['check:new'], 'node .metayb/checks/check-new.mjs');
    assert.equal(after.scan, 'node zap/scan.mjs --fast');
    assert.equal(after.gen, undefined);
    assert.equal(after['report:sales'], 'node scripts/sales.mjs', "the project's own script stays");
    assert.equal(scriptsOf(project, 'apps/api/package.json')['test:unit'], 'vitest run --project unit --bail=1');
    assert.equal(JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')).name, 'app', 'the rest is untouched');
  }));

test('sync: stops on a standards script the project edited, or a project script with a new standards name', () =>
  inTemp((dir) => {
    const project = create('app', { ...quick, cwd: dir });
    editScripts(project, 'package.json', (s) => {
      s.lint = 'eslint . --max-warnings 0 --quiet';
      s['check:new'] = 'echo ours';
    });
    const next = newVersion(dir, (root) => {
      editScripts(root, 'package.json', (s) => {
        s.lint = 'eslint . --max-warnings 0 --cache';
        s['check:new'] = 'node .metayb/checks/check-new.mjs';
      });
    });
    const plan = sync({ project, source: next, apply: false, log: () => {} });
    assert.deepEqual(
      plan.conflicts.map((c) => c.path),
      ['package.json scripts.check:new', 'package.json scripts.lint'],
    );
    assert.throws(() => sync({ project, source: next, apply: true, log: () => {} }), /scripts\.lint/);
    assert.equal(scriptsOf(project).lint, 'eslint . --max-warnings 0 --quiet', 'a refused sync writes nothing');
    sync({ project, source: next, apply: true, overwrite: true, log: () => {} });
    assert.equal(scriptsOf(project).lint, 'eslint . --max-warnings 0 --cache');
  }));

test('sync: an existing project gets the baseline of checks new to it, once; a template project never (v0.1.2)', async () => {
  const { baselinesToRecord } = await import('../sync.mjs');
  inTemp((dir) => {
    const write = (path, text) => (mkdirSync(join(dir, path, '..'), { recursive: true }), writeFileSync(join(dir, path), text));
    write('package.json', JSON.stringify({ scripts: { 'lint:standards': 'node .metayb/checks/standards-lint.mjs' } }));
    assert.deepEqual(baselinesToRecord(dir), [], 'no baseline file: a template project');
    write('.metayb/baseline.json', JSON.stringify({ checks: { 'check-tls': [] } }));
    assert.deepEqual(baselinesToRecord(dir), ['verify', 'standards-lint']);
    write('.metayb/baseline.json', JSON.stringify({ checks: { 'check-tls': [], 'verify-steps': ['lint'] } }));
    write('.metayb/lint-suppressions.json', '{}');
    assert.deepEqual(baselinesToRecord(dir), [], 'recorded already: never again');
  });
});

test('sync: a check a release widened is recorded again on upgrade past that release, never otherwise (v0.1.2)', async () => {
  const { widenedChecks } = await import('../sync.mjs');
  assert.deepEqual(widenedChecks('0.1.1', '0.1.2'), ['check-tls']);
  assert.deepEqual(widenedChecks('0.1.0', '0.2.0'), ['check-tls']);
  assert.deepEqual(widenedChecks('0.1.2', '0.1.3'), [], 'already past it');
  assert.deepEqual(widenedChecks('0.1.0', '0.1.1'), [], 'not reached yet');
});

test('sync: refuses a folder that is not a Metayb project', () =>
  inTemp((dir) => {
    assert.throws(() => sync({ project: dir, apply: false, log: () => {} }), /\.metayb\/managed\.json/);
  }));
