// pre-push: the branch name follows coding-standards/git.md.
//   feature/<TICKET>-<slug> (or feat/, the commit type's spelling; v0.1.2)  fix/<TICKET>-<slug>  spec/<TICKET>-<slug>  chore/<slug>
//   main  develop  release/<version>
// <TICKET> matches ticket_pattern in .metayb.yml, which each project must set.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { loadMetayb, ticketRegex } = require('./lib/project.cjs');

const SLUG = '(?=[a-z0-9-]{3,40}$)[a-z0-9]+(?:-[a-z0-9]+)*';
const FIXED = /^(?:main|develop|release\/[0-9a-z][0-9a-z.-]*)$/;
const CHORE = new RegExp(`^chore/${SLUG}$`);

function rule(ticketSource) {
  return [
    'Allowed branch names (coding-standards/git.md):',
    '  feature/<TICKET>-<slug> (or feat/)   fix/<TICKET>-<slug>   spec/<TICKET>-<slug>   chore/<slug>',
    '  main   develop   release/<version>',
    `  <TICKET> matches ${ticketSource}; <slug> is lower-case kebab-case, 3-40 characters.`,
    'Rename the branch: git branch -m <new-name>',
  ].join('\n');
}

/** @returns {{ ok: true } | { ok: false, message: string }} */
export function checkBranch(name, meta) {
  const ticket = ticketRegex(meta);
  if (ticket.error) return { ok: false, message: ticket.error };
  if (name === 'HEAD') return { ok: true }; // detached HEAD: nothing to name
  if (FIXED.test(name) || CHORE.test(name)) return { ok: true };
  const withTicket = new RegExp(`^(?:feature|feat|fix|spec)/(?:${ticket.source})-${SLUG}$`);
  if (withTicket.test(name)) return { ok: true };
  return { ok: false, message: `Branch "${name}" does not follow the naming rule.\n${rule(ticket.source)}` };
}

function main() {
  const git = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' });
  if (git.status !== 0) {
    console.error('check-branch: could not read the current branch.');
    process.exit(1);
  }
  const result = checkBranch(git.stdout.trim(), loadMetayb());
  if (!result.ok) {
    console.error(`check-branch: ${result.message}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
