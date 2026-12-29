// npm run verify (check:tls): TLS checking is never switched off outside the code, in package.json
// scripts, env examples, Docker and YAML files, or .npmrc. Adapted from the MYB Secure Development
// Toolkit's tls-config guard (security area 08).
//
// Why a check: the lint rules see `rejectUnauthorized: false` in code, but not a
// `NODE_TLS_REJECT_UNAUTHORIZED=0` in a script or a container file, nor an app's own setting such as
// `DB_SSL_REJECT_UNAUTHORIZED=false` or `sslmode=no-verify` in an env example (v0.1.2).

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { applyBaseline, passLine } = createRequire(import.meta.url)('./lib/baseline.cjs');

const FILES =
  /(^|\/)(package\.json|\.npmrc|\.?env\.(example|sample|template)|env\.example|Dockerfile[\w.-]*|docker-compose[\w.-]*\.ya?ml|nodemon\.json|[\w.-]+\.ya?ml)$/;
const PATTERNS = [
  [
    /NODE_TLS_REJECT_UNAUTHORIZED["']?\s*[:=]\s*["']?0/,
    'NODE_TLS_REJECT_UNAUTHORIZED=0 switches off TLS checking for the whole process',
  ],
  [/^\s*strict-ssl\s*=\s*false/, 'strict-ssl=false lets npm install packages over unverified TLS'],
  // An app's own setting, read by its code (v0.1.2): DB_SSL_REJECT_UNAUTHORIZED=false, rejectUnauthorized: false.
  [
    /(?:^|[^A-Za-z0-9_])(?!NODE_TLS_)[A-Za-z0-9_]*reject_?unauthorized["']?\s*[:=]\s*["']?(?:false|0)\b/i,
    'a *REJECT_UNAUTHORIZED setting of false or 0 switches off certificate checks for that connection',
  ],
  [/sslmode=no-verify|PGSSLMODE\s*[:=]\s*["']?no-verify/i, 'sslmode=no-verify accepts any database certificate'],
];

export const isTlsSettingsFile = (path) => FILES.test(path) && !path.split('/').includes('node_modules');

/** @param {{ path: string, text: string }[]} files  @returns {string[]} "path:line  reason" */
export function tlsProblems(files) {
  const problems = [];
  for (const { path, text } of files.filter((f) => isTlsSettingsFile(f.path))) {
    text.split('\n').forEach((line, i) => {
      for (const [pattern, why] of PATTERNS) if (pattern.test(line)) problems.push(`${path}:${i + 1}  ${why}`);
    });
  }
  return problems;
}

function main() {
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const files = tracked.filter(isTlsSettingsFile).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
  const problems = applyBaseline('check-tls', tlsProblems(files));
  if (problems.length > 0) {
    console.error(
      `check-tls: TLS checking is switched off (fix the certificate trust instead):\n  ${problems.join('\n  ')}`,
    );
    process.exit(1);
  }
  console.log(passLine('check-tls', problems, 'TLS checking is on everywhere.'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
