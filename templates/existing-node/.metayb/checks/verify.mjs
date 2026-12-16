// npm run verify: the full check before opening a PR (PLAN R5). Local only; DevOps may call it.
// Runs every step even after a failure, then prints one summary. Needs `docker compose up` for the
// tests that use PostgreSQL. Hooks can be skipped with --no-verify; this command is the evidence.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { npm } from './check-audit.mjs';

export const STEPS = [
  { name: 'type check', script: 'typecheck', or: ['type-check'] },
  { name: 'lint', script: 'lint' },
  { name: 'architecture', script: 'arch' },
  { name: 'formatting', script: 'format:check' },
  // An existing project (metayb add) without a coverage script runs its own tests; coverage is not checked.
  { name: 'all tests + coverage >= 80%', script: 'test:coverage', or: ['test'] },
  { name: 'no pending tests', script: 'check:todo' },
  { name: 'pinned versions + lockfile', script: 'check:pinned' },
  { name: 'dependency audit', script: 'check:audit' },
  { name: 'licences', script: 'check:licences' },
  { name: 'dependency policy (banned, floors)', script: 'check:deps-policy' },
  { name: 'TLS checking never switched off', script: 'check:tls' },
  { name: 'exceptions register valid, none expired', script: 'check:exceptions' },
];

/**
 * @param {{ name: string, script: string }[]} steps
 * @param {(script: string) => number | null} run returns the exit code
 * @param {Record<string, string>} [scripts] package.json scripts; a step without its script is skipped.
 *   Projects from the template define them all; an existing project (metayb add) may not have a
 *   typecheck, lint or coverage script yet, and the summary shows SKIP for those.
 */
export function runSteps(steps, run, scripts) {
  const results = steps.map((step) => {
    const script = scripts ? [step.script, ...(step.or ?? [])].find((name) => name in scripts) : step.script;
    if (script === undefined) return { ...step, ok: true, skipped: true, seconds: 0 };
    const started = Date.now();
    const code = run(script);
    return { ...step, ran: script, ok: code === 0, skipped: false, seconds: (Date.now() - started) / 1000 };
  });
  return { ok: results.every((r) => r.ok), results };
}

function main() {
  const { scripts = {} } = JSON.parse(readFileSync('package.json', 'utf8'));
  const { ok, results } = runSteps(
    STEPS,
    (script) => {
      console.log(`\n=== verify: ${script} ===`);
      return npm(['run', '--silent', script], { stdio: 'inherit' }).status;
    },
    scripts,
  );
  console.log('\n=== verify summary ===');
  for (const r of results) {
    const status = r.skipped ? 'SKIP' : r.ok ? 'PASS' : 'FAIL';
    const instead = r.ran && r.ran !== r.script ? ` (ran "${r.ran}": no "${r.script}" script)` : '';
    const note = r.skipped ? `no "${r.script}" script in package.json` : `${r.seconds.toFixed(1)}s${instead}`;
    console.log(`  ${status}  ${r.name.padEnd(30)} ${note}`);
  }
  console.log(
    ok ? '\nverify: all checks passed. Paste this summary into the PR.' : '\nverify: some checks FAILED (see above).',
  );
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
