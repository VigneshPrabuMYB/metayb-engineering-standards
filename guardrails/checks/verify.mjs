// npm run verify: the full check before opening a PR (PLAN R5). Local only; DevOps may call it.
// Runs every step even after a failure, then prints one summary. Needs `docker compose up` for the
// tests that use PostgreSQL. Hooks can be skipped with --no-verify; this command is the evidence.

import { pathToFileURL } from 'node:url';
import { npm } from './check-audit.mjs';

export const STEPS = [
  { name: 'type check', script: 'typecheck' },
  { name: 'lint', script: 'lint' },
  { name: 'architecture', script: 'arch' },
  { name: 'formatting', script: 'format:check' },
  { name: 'all tests + coverage >= 80%', script: 'test:coverage' },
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
 */
export function runSteps(steps, run) {
  const results = steps.map((step) => {
    const started = Date.now();
    const code = run(step.script);
    return { ...step, ok: code === 0, seconds: (Date.now() - started) / 1000 };
  });
  return { ok: results.every((r) => r.ok), results };
}

function main() {
  const { ok, results } = runSteps(STEPS, (script) => {
    console.log(`\n=== verify: ${script} ===`);
    return npm(['run', '--silent', script], { stdio: 'inherit' }).status;
  });
  console.log('\n=== verify summary ===');
  for (const r of results) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(30)} ${r.seconds.toFixed(1)}s`);
  console.log(
    ok ? '\nverify: all checks passed. Paste this summary into the PR.' : '\nverify: some checks FAILED (see above).',
  );
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
