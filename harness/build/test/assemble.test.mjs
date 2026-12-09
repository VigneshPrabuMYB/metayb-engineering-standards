// Tests for harness/build/assemble.mjs. Run: node --test
// They read the plan only; they never write to the repo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
      `templates/node-nestjs/.agents/skills/${name}/SKILL.md`,
      `templates/node-nestjs/.metayb/ai-kit/commands/${name}.md`,
    ]) assert.equal(byPath.get(p), text, p);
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
    ...parse('templates/node-nestjs/.cursor/hooks.json').hooks.preToolUse.map((h) => h.command),
    ...parse('templates/node-nestjs/.codex/hooks.json').hooks.PreToolUse[0].hooks.map((h) => h.command),
  ];
  for (const cmd of projectScripts) {
    const script = cmd.split(' ')[1];
    assert.ok(byPath.has(`templates/node-nestjs/${script}`), script);
  }
});

test('template copies match their pillar sources byte for byte', () => {
  for (const [to, from] of Object.entries(kit.templates['node-nestjs'].copy)) {
    if (!to.endsWith('/')) {
      assert.equal(byPath.get(`templates/node-nestjs/${to}`), src(from), to);
      continue;
    }
    // Folder copy: every copied file matches its source; repo-only *.test.mjs files are not copied.
    const copied = [...byPath.keys()].filter((p) => p.startsWith(`templates/node-nestjs/${to}`));
    assert.ok(copied.length > 0, `${to} copied nothing`);
    for (const dest of copied) {
      assert.doesNotMatch(dest, /\.test\.mjs$/);
      assert.equal(byPath.get(dest), src(from + dest.slice(`templates/node-nestjs/${to}`.length)), dest);
    }
  }
  assert.equal(byPath.get('templates/node-nestjs/AGENTS.md'), src('guidelines/AGENTS.md'));
  assert.match(byPath.get('templates/node-nestjs/CLAUDE.md'), /^@AGENTS\.md$/m);
});

test('every command file is in kit.json and the merged review commands are gone (PLAN R3)', async () => {
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(join(ROOT, kit.commands.source)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  assert.deepEqual([...files].sort(), [...kit.commands.list].sort());
  assert.equal(kit.commands.list.length, 5);
  for (const old of ['sync-spec', 'standards-check', 'security-review', 'vapt-check']) {
    assert.ok(![...byPath.keys()].some((p) => p.includes(`/${old}`)), old);
  }
});
