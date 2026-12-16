// npm run verify: the project's exceptions register (.metayb/exceptions.yml, governance/exceptions.md)
// is valid: every field present, ids EX-NNN and unique, two approvers, at most 90 days, none expired.
// Exceptions ending within 14 days are printed as notes. Lint, the licence check and the ZAP scan
// accept a finding only when it cites a live entry.

import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { loadRegister, registerProblems, REGISTER } = require('./lib/exceptions.cjs');

function main() {
  const entries = loadRegister();
  const { problems, notes } = registerProblems(entries);
  for (const note of notes) console.log(`check-exceptions: note: ${note}`);
  if (problems.length > 0) {
    console.error(`check-exceptions: ${REGISTER} has problems:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`check-exceptions: ${entries.length} exception(s), all valid and live.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
