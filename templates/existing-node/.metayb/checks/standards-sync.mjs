// npm run standards:sync -- <version> [--apply] [--overwrite]
// Runs the sync command of that standards release (PLAN R10, R18) against this project: without
// --apply it only shows what would change. The release comes from standards_repo in .metayb.yml.
// Run by the developer, on a chore/ branch; never by an AI tool.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const OPTIONS = new Set(['--apply', '--overwrite']);
const VERSION = /^v?\d+\.\d+\.\d+$/;

export function syncCommand(meta, args) {
  const [version, ...options] = args;
  if (!version) throw new Error('Usage: npm run standards:sync -- <version> [--apply] [--overwrite]');
  if (!VERSION.test(version)) throw new Error(`"${version}": give a version like 0.2.0`);
  const unknown = options.find((o) => !OPTIONS.has(o));
  if (unknown) throw new Error(`unknown option ${unknown} (use --apply, --overwrite)`);
  const repo = String(meta?.standards_repo ?? '');
  if (!repo.startsWith('github:') || repo.includes('<')) {
    throw new Error('set standards_repo in .metayb.yml (github:<org>/metayb-engineering-standards) first');
  }
  return ['npx', '--yes', `${repo}#v${version.replace(/^v/, '')}`, 'sync', ...options];
}

function main() {
  const { loadMetayb } = createRequire(import.meta.url)('./lib/project.cjs');
  try {
    const command = syncCommand(loadMetayb(), process.argv.slice(2));
    // npx is a .cmd file on Windows and needs a shell; the words are checked above.
    const result = spawnSync(command.join(' '), { stdio: 'inherit', shell: true });
    process.exit(result.status ?? 1);
  } catch (error) {
    console.error(`standards:sync: ${error.message}`);
    process.exit(2);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
