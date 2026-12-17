// pre-commit: Gitleaks scans the staged changes for secrets. It is the primary secret net (PLAN R7).
// Each developer installs Gitleaks once; if it is missing the commit fails (decided 2026-12-09).
// The project's .gitleaks.toml (guardrails/hooks/gitleaks.toml) keeps Gitleaks' rules and allows only
// .metayb/managed.json, whose SHA-256 values look like API keys (v0.1.1).

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// `gitleaks git` replaced `gitleaks protect` in 8.19.0, but 8.19.0 crashes when the project has a
// .gitleaks.toml and 8.19.1-8.19.3 find nothing in staged changes (fixed in 8.20.0; tested 2026-12-17).
const MIN_VERSION = [8, 20, 0];
export const SCAN = ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--exit-code', '1'];

const INSTALL = [
  'Gitleaks was not found on PATH. It checks every commit for secrets and is required (guidelines/GIT-AND-SECRETS.md).',
  'If you have just installed it, open a new terminal (restart your editor if the terminal is inside it) and commit again.',
  'Otherwise install it once, then commit again:',
  '  Windows:  winget install Gitleaks.Gitleaks',
  '  macOS:    brew install gitleaks',
  '  Linux:    see https://github.com/gitleaks/gitleaks#installing',
].join('\n');

// Gitleaks exits 1 for "leaks found" and for some errors; the output above says which.
const LEAK = [
  'Gitleaks reported a possible secret in the staged changes, or an error (details above, values redacted).',
  'Remove it from the files and use env.example / environment variables instead.',
  'If it is a real secret, treat it as leaked even though it was never committed: rotate it and tell your pod lead.',
].join('\n');

function olderThan(version, min) {
  for (let i = 0; i < 3; i++) if (version[i] !== min[i]) return version[i] < min[i];
  return false;
}

/**
 * @param {(cmd: string, args: string[]) => { status?: number | null, stdout?: string, stderr?: string, error?: Error }} exec
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function runSecretScan(exec) {
  const v = exec('gitleaks', ['version']);
  if (v.error) return { ok: false, message: v.error.code === 'ENOENT' ? INSTALL : `Gitleaks could not start: ${v.error.message}` };
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(v.stdout ?? '');
  if (!m) return { ok: false, message: `Could not read the Gitleaks version from "${(v.stdout ?? '').trim()}".` };
  const version = m.slice(1).map(Number);
  if (olderThan(version, MIN_VERSION)) {
    return { ok: false, message: `Gitleaks ${m[0]} is too old; 8.20 or later is required. Upgrade it (winget upgrade Gitleaks.Gitleaks / brew upgrade gitleaks).` };
  }
  const scan = exec('gitleaks', SCAN);
  if (scan.status === 0) return { ok: true };
  if (scan.status === 1) return { ok: false, message: LEAK };
  return { ok: false, message: `Gitleaks failed to run (exit ${scan.status ?? 'unknown'}). ${scan.stderr ?? ''}`.trim() };
}

function exec(cmd, args) {
  const capture = args[0] === 'version';
  return spawnSync(cmd, args, { encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit' });
}

function main() {
  const result = runSecretScan(exec);
  if (!result.ok) {
    console.error(`check-secrets: ${result.message}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
