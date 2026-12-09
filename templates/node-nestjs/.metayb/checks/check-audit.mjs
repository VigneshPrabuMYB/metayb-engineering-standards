// npm run verify: no known high or critical vulnerability in any dependency (npm audit).
// An audit that cannot run (no network, registry down) fails: "could not check" is not "safe".

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const BLOCKING = ['critical', 'high'];

function describe(vuln) {
  const titles = (vuln.via ?? []).filter((v) => typeof v === 'object' && v.title).map((v) => v.title);
  const through = (vuln.via ?? []).filter((v) => typeof v === 'string');
  const what = titles.length > 0 ? [...new Set(titles)].join('; ') : `via ${through.join(', ')}`;
  return `${vuln.name} (${vuln.severity}): ${what}; ${vuln.fixAvailable ? 'fix available' : 'no fix yet'}`;
}

/** @param {object | undefined} report output of `npm audit --json`  @returns {string[]} problems */
export function auditProblems(report) {
  if (!report || report.error || !report.vulnerabilities) {
    const why = report?.error?.summary ?? report?.error?.code ?? 'no report';
    return [`could not run npm audit (${why}); check the network and run it again`];
  }
  return Object.entries(report.vulnerabilities)
    .map(([name, v]) => ({ ...v, name: v.name ?? name }))
    .filter((v) => BLOCKING.includes(v.severity))
    .sort((a, b) => BLOCKING.indexOf(a.severity) - BLOCKING.indexOf(b.severity) || a.name.localeCompare(b.name))
    .map(describe);
}

export function npm(args, options = {}) {
  const cli = process.env.npm_execpath;
  return cli && /\.c?js$/.test(cli)
    ? spawnSync(process.execPath, [cli, ...args], options)
    : spawnSync('npm', args, { ...options, shell: true });
}

function main() {
  const run = npm(['audit', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    report = { error: { summary: (run.stderr || 'unreadable output').trim().split('\n')[0] } };
  }
  const problems = auditProblems(report);
  if (problems.length > 0) {
    console.error(`check-audit: high or critical vulnerabilities (fix with npm update / a newer pinned version, or ask your pod lead):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('check-audit: no high or critical vulnerabilities.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
