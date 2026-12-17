// Tests for harness/build/assemble.mjs. Run: node --test
// They read the plan only; they never write to the repo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPlan, diffPlan, loadKit } from '../assemble.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const kit = loadKit();
const plan = buildPlan(kit);
const byPath = new Map(plan.outputs.map((o) => [o.path, o.text]));
const src = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const parse = (path) => JSON.parse(byPath.get(path));

test('the build is deterministic', () => {
  assert.deepEqual(buildPlan(kit), plan);
});

test('generated files on disk match the sources (run assemble.mjs if this fails)', () => {
  assert.deepEqual(diffPlan(plan), []);
});

test('outputs use LF line endings only', () => {
  for (const { path, text } of plan.outputs) assert.ok(!text.includes('\r'), path);
});

test('Claude plugin manifest and marketplace agree', () => {
  const plugin = parse('harness/build/dist/claude/.claude-plugin/plugin.json');
  assert.equal(plugin.name, kit.name);
  assert.equal(plugin.version, kit.version);
  const market = parse('.claude-plugin/marketplace.json');
  assert.equal(market.plugins[0].name, kit.name);
  assert.match(market.plugins[0].source, /^\.\/(?!.*\.\.)/);
});

test('every command becomes a skill for every tool and a project command', () => {
  for (const name of kit.commands.list) {
    const text = src(`harness/commands/${name}.md`);
    for (const p of [
      `harness/build/dist/claude/skills/${name}/SKILL.md`,
      `harness/build/dist/cursor/.agents/skills/${name}/SKILL.md`,
      `harness/build/dist/codex/.agents/skills/${name}/SKILL.md`,
      `templates/express-react/.agents/skills/${name}/SKILL.md`,
      `templates/express-react/.metayb/ai-kit/commands/${name}.md`,
    ])
      assert.equal(byPath.get(p), text, p);
    assert.match(text, new RegExp(`^---\\nname: ${name}\\ndescription: .+`, 'm'));
  }
});

test('every hook points at a guard script that is shipped', () => {
  const claude = parse('harness/build/dist/claude/hooks/hooks.json').hooks.PreToolUse[0];
  assert.equal(claude.matcher, 'Edit|Write');
  for (const h of claude.hooks) {
    const script = h.args[0].replace('${CLAUDE_PLUGIN_ROOT}', 'harness/build/dist/claude');
    assert.ok(byPath.has(script), script);
  }
  const projectScripts = [
    ...parse('templates/express-react/.cursor/hooks.json').hooks.preToolUse.map((h) => h.command),
    ...parse('templates/express-react/.codex/hooks.json').hooks.PreToolUse[0].hooks.map((h) => h.command),
  ];
  for (const cmd of projectScripts) {
    const script = cmd.split(' ')[1];
    assert.ok(byPath.has(`templates/express-react/${script}`), script);
  }
});

test('template copies match their pillar sources byte for byte', () => {
  for (const [to, from] of Object.entries(kit.templates['express-react'].copy)) {
    if (!to.endsWith('/')) {
      assert.equal(byPath.get(`templates/express-react/${to}`), src(from), to);
      continue;
    }
    // Folder copy: every copied file matches its source; repo-only *.test.mjs files are not copied.
    const copied = [...byPath.keys()].filter((p) => p.startsWith(`templates/express-react/${to}`));
    assert.ok(copied.length > 0, `${to} copied nothing`);
    for (const dest of copied) {
      assert.doesNotMatch(dest, /\.test\.mjs$/);
      assert.equal(byPath.get(dest), src(from + dest.slice(`templates/express-react/${to}`.length)), dest);
    }
  }
  assert.equal(byPath.get('templates/express-react/AGENTS.md'), src('guidelines/AGENTS.md'));
  assert.match(byPath.get('templates/express-react/CLAUDE.md'), /^@AGENTS\.md$/m);
});

test("both kits ship the Gitleaks settings: Gitleaks' rules on, only .metayb/managed.json allowed (v0.1.1)", () => {
  const source = src('guardrails/hooks/gitleaks.toml');
  assert.match(source, /^\[extend\]\nuseDefault = true$/m, "Gitleaks' own rules stay on");
  const allowed = [...source.matchAll(/^paths = \[(.*)\]$/gm)].map((m) => m[1]);
  assert.deepEqual(allowed, ["'''^\\.metayb[\\\\/]managed\\.json$'''"], 'one allowed path, nothing else');
  assert.doesNotMatch(source, /^(regexes|stopwords|commits) =/m, 'no allowed values or commits');
  for (const name of ['express-react', 'existing-node']) {
    assert.equal(byPath.get(`templates/${name}/.gitleaks.toml`), source, name);
    const manifest = JSON.parse(byPath.get(`templates/${name}/.metayb/managed.json`));
    assert.ok(manifest.files['.gitleaks.toml'], `${name}: managed, so sync updates it`);
  }
  const regex = new RegExp(source.match(/'''(.*)'''/)[1]);
  for (const p of ['.metayb/managed.json', '.metayb\\managed.json']) assert.ok(regex.test(p), p);
  for (const p of ['src/managed.json', '.metayb/managed.json.bak', 'x/.metayb/managed.json', '.metayb/baseline.json'])
    assert.equal(regex.test(p), false, p);
});

test("both kits' .metayb.yml carry the release version (written by hand, RELEASING.md step 3)", () => {
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  for (const name of ['express-react', 'existing-node']) {
    const yml = readFileSync(join(ROOT, `templates/${name}/.metayb.yml`), 'utf8');
    assert.match(yml, new RegExp(`^standards_version: ${version.replace(/\./g, '\\.')} `, 'm'), name);
  }
});

test('every command file is in kit.json and the merged review commands are gone (PLAN R3)', async () => {
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(join(ROOT, kit.commands.source))
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.slice(0, -3));
  assert.deepEqual([...files].sort(), [...kit.commands.list].sort());
  assert.equal(kit.commands.list.length, 7); // 5 from R3, plus security-audit and vet-dependency (R17)
  // write-api-spec became write-spec: every kind of work gets a spec (R23).
  assert.ok(kit.commands.list.includes('write-spec'));
  assert.equal(kit.commands.list.includes('write-api-spec'), false);
  assert.ok(existsSync(join(ROOT, 'templates/express-react/.metayb/spec-format.md')), 'the format ships to projects');
  for (const old of ['sync-spec', 'standards-check', 'security-review', 'vapt-check']) {
    assert.ok(![...byPath.keys()].some((p) => p.includes(`/${old}`)), old);
  }
});

test('projects get the package settings: 15-day wait for new versions, exact saves (security area 12, R17)', () => {
  const npmrc = byPath.get('templates/express-react/.npmrc');
  assert.ok(npmrc, 'the template ships .npmrc');
  assert.match(npmrc, /^min-release-age=15$/m);
  assert.match(npmrc, /^save-exact=true$/m);
  assert.doesNotMatch(
    npmrc,
    /^ignore-scripts=true$/m,
    'a project decision: it would also stop the prepare script that installs the hooks',
  );
});

test('the template records the files the standards manage, with hashes, for sync (R10, R18)', async () => {
  const { createHash } = await import('node:crypto');
  const plan = buildPlan();
  const byPath = new Map(plan.outputs.map((o) => [o.path, o.text]));
  const manifest = JSON.parse(byPath.get('templates/express-react/.metayb/managed.json'));
  assert.equal(manifest.standards_version, JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version);
  const paths = Object.keys(manifest.files);
  for (const managed of [
    'AGENTS.md',
    'lefthook.yml',
    '.metayb/checks/verify.mjs',
    'zap/scan.mjs',
    '.metayb/ai-kit/commands/new-module.md',
    // src/core of both apps is managed too, tests included (decided 2026-12-15)
    'apps/api/src/core/config/config.ts',
    'apps/api/src/core/routing/routes.ts',
    'apps/api/src/core/security/headers.ts',
    'apps/api/src/core/validation/test/validation.spec.ts',
    'apps/web/src/core/api/api-client.ts',
  ]) {
    assert.ok(paths.includes(managed), managed);
  }
  for (const own of [
    'zap/rules.tsv',
    'generator/templates/feature.ts.tmpl',
    '.metayb/managed.json',
    'APPLICATION.md',
    'package.json',
    'apps/api/src/core/config/project.ts',
    'apps/web/src/core/config/project.ts',
    'apps/api/src/app.ts',
    'apps/api/src/modules/notes/notes.feature.ts',
  ]) {
    assert.ok(!paths.includes(own), `${own} is the project's own`);
  }
  for (const [path, hash] of Object.entries(manifest.files)) {
    const text =
      byPath.get(`templates/express-react/${path}`) ??
      readFileSync(join(ROOT, 'templates/express-react', path), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(hash, createHash('sha256').update(text).digest('hex'), path);
  }
  // package.json scripts are the standards' too (decided 2026-12-15): sync adds and updates them
  for (const pkg of ['package.json', 'apps/api/package.json', 'apps/web/package.json']) {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, 'templates/express-react', pkg), 'utf8'));
    assert.deepEqual(manifest.scripts[pkg], scripts, pkg);
  }
});
