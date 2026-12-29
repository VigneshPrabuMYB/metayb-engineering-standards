// npm run verify: the full check before opening a PR (PLAN R5). Local only; DevOps may call it.
// Runs every step even after a failure, then prints one summary. Needs `docker compose up` for the
// tests that use PostgreSQL. Hooks can be skipped with --no-verify; this command is the evidence.
//
// Existing projects (metayb add, v0.1.2): a project step (type check, lint, formatting, tests) that
// already failed when the standards were added is recorded in .metayb/baseline.json (verify-steps)
// and shows as WARN; a step that passed then and fails now is a FAIL. npm's placeholder test script
// (`echo "Error: no test specified" && exit 1`) is not a test: SKIP.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { npm } from './check-audit.mjs';

const { BASELINE, recordBaseline, recordedProblems } = createRequire(import.meta.url)('./lib/baseline.cjs');

export const STEPS = [
  { name: 'type check', script: 'typecheck', or: ['type-check'] },
  { name: 'lint', script: 'lint' },
  { name: 'architecture', script: 'arch' },
  // Existing projects only (metayb add, v0.1.2): the standards' security, size and architecture rules.
  { name: 'standards lint + architecture', script: 'lint:standards', optional: true },
  { name: 'formatting', script: 'format:check' },
  // An existing project (metayb add) without a coverage script runs its own tests; coverage is not checked.
  {
    name: 'all tests + coverage >= 80%',
    script: 'test:coverage',
    or: ['test'],
    fallbackName: 'all tests (coverage not checked)',
  },
  { name: 'no pending tests', script: 'check:todo' },
  { name: 'pinned versions + lockfile', script: 'check:pinned' },
  { name: 'dependency audit', script: 'check:audit' },
  { name: 'licences', script: 'check:licences' },
  { name: 'dependency policy (banned, floors)', script: 'check:deps-policy' },
  { name: 'TLS checking never switched off', script: 'check:tls' },
  { name: 'exceptions register valid, none expired', script: 'check:exceptions' },
];

const PLACEHOLDER_TEST = /no test specified/i;
/** The project's own scripts; the standards' checks (check:*, lint:standards) have their own baseline. */
const isProjectStep = (script) => !script.startsWith('check:') && script !== 'lint:standards';

/**
 * @param {{ name: string, script: string, or?: string[], optional?: boolean, fallbackName?: string }[]} steps
 * @param {(script: string) => number | null} run returns the exit code
 * @param {Record<string, string>} [scripts] package.json scripts; a step without its script is skipped.
 *   Projects from the template define them all; an existing project (metayb add) may not have a
 *   typecheck, lint or coverage script yet, and the summary shows SKIP for those.
 * @param {{ failingBefore?: string[] }} [options] project steps that failed when the standards were added
 */
export function runSteps(steps, run, scripts, { failingBefore = [] } = {}) {
  const results = [];
  for (const step of steps) {
    const script = scripts ? [step.script, ...(step.or ?? [])].find((name) => name in scripts) : step.script;
    if (script === undefined && step.optional) continue;
    if (script === undefined) {
      results.push({ ...step, label: step.name, ok: true, skipped: true, why: `no "${step.script}" script in package.json`, seconds: 0 });
      continue;
    }
    const label = script !== step.script && step.fallbackName ? step.fallbackName : step.name;
    if (scripts && PLACEHOLDER_TEST.test(scripts[script])) {
      results.push({ ...step, label, ok: true, skipped: true, why: `"${script}" is npm's placeholder script, not a test`, seconds: 0 });
      continue;
    }
    const started = Date.now();
    const passed = run(script) === 0;
    const warned = !passed && isProjectStep(step.script) && failingBefore.includes(step.script);
    const seconds = (Date.now() - started) / 1000;
    results.push({ ...step, label, ran: script, ok: passed || warned, ...(warned ? { warned } : {}), skipped: false, seconds });
  }
  return { ok: results.every((r) => r.ok), results };
}

/** The project steps that fail now: what `metayb add` records as verify-steps. */
export function failingProjectSteps(results) {
  return results.filter((r) => !r.skipped && !r.ok && isProjectStep(r.script)).map((r) => r.script);
}

function summaryLine(r) {
  const status = r.skipped ? 'SKIP' : r.warned ? 'WARN' : r.ok ? 'PASS' : 'FAIL';
  const instead = r.ran && r.ran !== r.script ? ` (ran "${r.ran}": no "${r.script}" script)` : '';
  const before = r.warned ? `; failed before the standards were added (${BASELINE}), fix over time` : '';
  const note = r.skipped ? r.why : `${r.seconds.toFixed(1)}s${instead}${before}`;
  return `  ${status}  ${r.label.padEnd(32)} ${note}`;
}

function main() {
  const { scripts = {} } = JSON.parse(readFileSync('package.json', 'utf8'));
  const record = process.env.METAYB_RECORD_BASELINE === '1';
  const runOne = (script) => {
    console.log(`\n=== verify: ${script} ===`);
    // Recording (metayb add): CI=true keeps test runners out of watch mode; a step that hangs counts as failing.
    const env = record ? { ...process.env, CI: process.env.CI ?? 'true' } : process.env;
    return npm(['run', '--silent', script], { stdio: 'inherit', env, ...(record ? { timeout: 900_000 } : {}) }).status;
  };
  if (record) {
    const { results } = runSteps(STEPS.filter((s) => isProjectStep(s.script)), runOne, scripts);
    const failing = failingProjectSteps(results);
    recordBaseline('verify-steps', failing);
    console.log(`verify: recorded ${failing.length} project step(s) failing today in ${BASELINE}${failing.length ? ` (${failing.join(', ')})` : ''}`);
    return;
  }
  const failingBefore = recordedProblems('verify-steps');
  const { ok, results } = runSteps(STEPS, runOne, scripts, { failingBefore });
  console.log('\n=== verify summary ===');
  for (const r of results) console.log(summaryLine(r));
  const fixed = results.filter((r) => !r.skipped && !r.warned && failingBefore.includes(r.script)).map((r) => r.script);
  if (fixed.length > 0) console.log(`\nFixed since the baseline: delete ${fixed.join(', ')} from verify-steps in ${BASELINE}.`);
  console.log(
    ok ? '\nverify: all checks passed. Paste this summary into the PR.' : '\nverify: some checks FAILED (see above).',
  );
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
