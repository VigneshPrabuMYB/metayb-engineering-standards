// Tests for `metayb add` (decided 2026-12-16): the standards go into an existing Node project without
// changing its structure, formatting or lint. Its own files are kept; what it already has wrong goes
// into .metayb/baseline.json; a Husky or Lefthook setup, another package manager or a clashing script
// stops the command before it writes anything.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { add } from '../add.mjs';
import { CliError, sync } from '../metayb.mjs';

const inTemp = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'metayb-add-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** A small existing project: loose versions, its own scripts, AGENTS.md and PR template. */
function existingProject(dir, over = {}) {
  const root = join(dir, 'shop-api');
  mkdirSync(join(root, '.git'), { recursive: true });
  mkdirSync(join(root, '.github'), { recursive: true });
  const pkg = {
    name: 'shop-api',
    version: '1.4.0',
    type: 'module',
    scripts: { lint: 'eslint .', test: 'jest' },
    dependencies: { express: '^4.21.0' },
    devDependencies: { jest: '^29.7.0' },
    ...over.pkg,
  };
  writeFileSync(join(root, 'package.json'), JSON.stringify(pkg, null, 2));
  writeFileSync(join(root, 'package-lock.json'), '{"lockfileVersion":3,"packages":{}}');
  writeFileSync(join(root, 'AGENTS.md'), '# Shop API\n\nUse pnpm-style imports.\n');
  writeFileSync(join(root, '.github', 'pull_request_template.md'), '## Our template\n');
  writeFileSync(join(root, '.npmrc'), 'registry=https://registry.npmjs.org/\n');
  for (const [path, text] of Object.entries(over.files ?? {})) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    if (text === null) mkdirSync(join(root, path), { recursive: true });
    else writeFileSync(join(root, path), text);
  }
  return root;
}

const quiet = (ran = []) => ({ install: false, log: () => {}, runCheck: (check) => ran.push(check) });

test('add: puts the standards in, keeps what the project already has, records the baseline', () =>
  inTemp((dir) => {
    const root = existingProject(dir);
    const ran = [];
    add({ project: root, ...quiet(ran) });
    const read = (path) => readFileSync(join(root, path), 'utf8');

    for (const kept of ['.metayb/lint/eslint.config.mjs', '.metayb/lint/dependency-cruiser.cjs', '.metayb/lint/package-lock.json', '.metayb/checks/standards-lint.mjs', '.metayb/AGENTS.md', '.metayb/checks/verify.mjs', '.metayb/security/README.md', 'lefthook.yml', 'commitlint.config.cjs', '.agents/skills/pre-pr-review/SKILL.md', '.cursor/hooks.json', '.codex/hooks.json', '.metayb/exceptions.yml']) {
      assert.ok(existsSync(join(root, kept)), kept);
    }
    assert.equal(existsSync(join(root, '.agents/skills/new-module')), false, 'template-only commands stay out');
    // Spec first for new features in existing projects too (decided 2026-12-16).
    for (const command of ['write-spec', 'write-boundary-tests']) {
      assert.ok(existsSync(join(root, `.agents/skills/${command}/SKILL.md`)), command);
    }
    assert.match(readFileSync(join(root, '.metayb/spec-format.md'), 'utf8'), /kind: page/);
    assert.equal(read('.github/pull_request_template.md'), '## Our template\n', "the project's own PR template is kept");

    const agents = read('AGENTS.md');
    assert.match(agents, /\.metayb\/AGENTS\.md/);
    assert.ok(agents.includes('Use pnpm-style imports.'), "the project's own rules stay");
    assert.match(read('CLAUDE.md'), /^@\.metayb\/AGENTS\.md$/m);

    const yml = read('.metayb.yml');
    assert.match(yml, /^stack: existing-node/m);
    assert.match(yml, /^ticket_pattern: TODO/m);

    const pkg = JSON.parse(read('package.json'));
    assert.equal(pkg.scripts.lint, 'eslint .', 'own scripts stay');
    assert.equal(pkg.scripts.verify, 'node .metayb/checks/verify.mjs');
    assert.equal(pkg.scripts['lint:standards'], 'node .metayb/checks/standards-lint.mjs', 'the standards lint (v0.1.2)');
    // The lint tools install inside .metayb/lint and are never committed.
    assert.equal(read('.metayb/lint/.gitignore'), 'node_modules/\n');
    assert.equal(pkg.dependencies.express, '^4.21.0', 'loose versions stay: they go into the baseline');
    assert.equal(pkg.devDependencies.lefthook, '2.2.4');
    assert.equal(pkg.allowScripts['lefthook@2.2.4'], true);
    assert.equal(pkg.type, 'module');

    const npmrc = read('.npmrc');
    assert.match(npmrc, /^registry=https:\/\/registry\.npmjs\.org\/$/m);
    assert.match(npmrc, /^min-release-age=15$/m);
    assert.match(npmrc, /^save-exact=true$/m);

    const manifest = JSON.parse(read('.metayb/managed.json'));
    assert.equal(manifest.files['.github/pull_request_template.md'], undefined);
    assert.deepEqual(manifest.declined, ['.github/pull_request_template.md']);
    assert.ok(manifest.files['.metayb/AGENTS.md']);

    assert.deepEqual(ran.sort(), [
      'check-audit',
      'check-dependency-policy',
      'check-licences',
      'check-pinned',
      'check-tls',
      'check-todo-tests',
    ]);
  }));

test('add: without npm install, the steps that need it are named instead of run; the report asks for a history scan (v0.1.2)', () =>
  inTemp((dir) => {
    const root = existingProject(dir);
    const lines = [];
    const ran = [];
    add({ project: root, install: false, log: (line) => lines.push(line), runCheck: (check) => ran.push(check) });
    const text = lines.join('\n');
    assert.ok(!ran.includes('verify') && !ran.includes('standards-lint'));
    assert.match(text, /METAYB_RECORD_BASELINE=1 node \.metayb\/checks\/verify\.mjs/);
    assert.match(text, /METAYB_RECORD_BASELINE=1 node \.metayb\/checks\/standards-lint\.mjs/);
    assert.match(text, /gitleaks git --redact/);
    assert.match(text, /rotated/);
    assert.match(text, /ticket_pattern: '\[A-Z\]/);
  }));

test('add: with npm install, the project steps and the standards lint are recorded too (v0.1.2)', async () => {
  const { INSTALLED_BASELINE_CHECKS } = await import('../add.mjs');
  assert.deepEqual(INSTALLED_BASELINE_CHECKS, ['verify', 'standards-lint']);
});

test('add: stops before writing anything when the project does not fit, and says every reason', () =>
  inTemp((dir) => {
    const root = existingProject(dir, {
      pkg: { scripts: { verify: 'jest --ci', prepare: 'husky' }, devDependencies: { husky: '^9.0.0' } },
      files: { 'yarn.lock': '', '.husky/pre-commit': 'npm test\n', 'lefthook.yml': 'pre-commit:\n' },
    });
    rmSync(join(root, '.git'), { recursive: true });
    const before = readFileSync(join(root, 'package.json'), 'utf8');
    assert.throws(
      () => add({ project: root, ...quiet() }),
      (error) =>
        error instanceof CliError &&
        /not a Git repository/.test(error.message) &&
        /yarn\.lock/.test(error.message) &&
        /Husky/.test(error.message) &&
        /\.husky\/pre-commit/.test(error.message) &&
        /lefthook\.yml/.test(error.message) &&
        /script "verify"/.test(error.message),
    );
    assert.equal(readFileSync(join(root, 'package.json'), 'utf8'), before);
    assert.equal(existsSync(join(root, '.metayb')), false);
  }));

test('add: asks for npm install only when the project has no lockfile at all (v0.1.1)', () =>
  inTemp((dir) => {
    const pnpm = existingProject(dir, { files: { 'pnpm-lock.yaml': 'lockfileVersion: 9.0\n' } });
    rmSync(join(pnpm, 'package-lock.json'));
    assert.throws(
      () => add({ project: pnpm, ...quiet() }),
      (error) => /pnpm-lock\.yaml: v0\.1 supports npm only/.test(error.message) && !/npm install/.test(error.message),
      'following "run npm install" would add a second lockfile',
    );
    rmSync(join(pnpm, 'pnpm-lock.yaml'));
    assert.throws(() => add({ project: pnpm, ...quiet() }), /no package-lock\.json: run npm install and commit it first/);
  }));

test("add: a project's own .gitleaks.toml is a conflict that says what to merge (v0.1.1)", () =>
  inTemp((dir) => {
    const root = existingProject(dir, { files: { '.gitleaks.toml': '[extend]\nuseDefault = true\n' } });
    assert.throws(
      () => add({ project: root, ...quiet() }),
      (error) =>
        /\.gitleaks\.toml exists: merge it by hand/.test(error.message) && /\.metayb\/managed\.json/.test(error.message),
    );
    assert.equal(existsSync(join(root, '.metayb')), false);
  }));

test('add: refuses a project that already has the standards, or is not a Node project', () =>
  inTemp((dir) => {
    const root = existingProject(dir, { files: { '.metayb.yml': 'stack: express-react\n' } });
    assert.throws(() => add({ project: root, ...quiet() }), /already has the Metayb standards.*standards:sync/s);
    const empty = join(dir, 'empty');
    mkdirSync(join(empty, '.git'), { recursive: true });
    assert.throws(() => add({ project: empty, ...quiet() }), /no package\.json/);
  }));

test('sync after add: updates from the existing-project kit and leaves the declined files alone', () =>
  inTemp((dir) => {
    const root = existingProject(dir);
    add({ project: root, ...quiet() });
    const plan = sync({ project: root, apply: false, log: () => {} });
    assert.deepEqual([...plan.add, ...plan.update, ...plan.remove, ...plan.conflicts], [], 'up to date with itself');
    sync({ project: root, apply: true, log: () => {} });
    assert.equal(readFileSync(join(root, '.github/pull_request_template.md'), 'utf8'), '## Our template\n');
    assert.deepEqual(JSON.parse(readFileSync(join(root, '.metayb/managed.json'), 'utf8')).declined, [
      '.github/pull_request_template.md',
    ]);
  }));
