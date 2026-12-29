// The baseline (decided 2026-12-16). When `metayb add` puts the standards into an existing project, the
// problems the project already has are recorded in .metayb/baseline.json. The checks then report those
// as warnings and fail only on new problems. The file is protected (.metayb/): it can only shrink, by
// fixing the code and deleting the line; new problems need a fix or an exception, never a baseline line.
// New projects from the template have no baseline file, so every problem is new.

const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');

const BASELINE = '.metayb/baseline.json';
const same = (problem) => problem;

/** npm audit wording changes when a fix appears; the package and severity are what matter. */
const auditKey = (problem) => problem.split(':')[0].trim();

function load(root) {
  const path = join(root, BASELINE);
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${BASELINE} is not valid JSON (${error.message}); restore it from Git`);
  }
}

/**
 * @param {string} check  e.g. 'check-pinned'
 * @param {string[]} problems what the check found today
 * @returns {{ fresh: string[], known: string[], fixed: string[] }}
 */
function splitByBaseline(check, problems, { root = process.cwd(), keyOf = same } = {}) {
  const recorded = load(root)?.checks?.[check] ?? [];
  const keys = new Set(recorded.map(keyOf));
  const now = new Set(problems.map(keyOf));
  return {
    fresh: problems.filter((p) => !keys.has(keyOf(p))),
    known: problems.filter((p) => keys.has(keyOf(p))),
    fixed: recorded.filter((p) => !now.has(keyOf(p))),
  };
}

/** What was recorded for one check (empty when nothing was). */
function recordedProblems(check, { root = process.cwd() } = {}) {
  return load(root)?.checks?.[check] ?? [];
}

/** Used only by `metayb add`: records today's problems of one check. */
function recordBaseline(check, problems, { root = process.cwd() } = {}) {
  const current = load(root) ?? {
    note: 'Problems this project had when the Metayb standards were added. Fix them and delete the line; never add lines.',
    checks: {},
  };
  current.checks[check] = [...new Set(problems)].sort();
  const sorted = Object.fromEntries(Object.entries(current.checks).sort(([a], [b]) => a.localeCompare(b)));
  mkdirSync(dirname(join(root, BASELINE)), { recursive: true });
  writeFileSync(join(root, BASELINE), `${JSON.stringify({ ...current, checks: sorted }, null, 2)}\n`);
}

/**
 * What every check's main does with its problems: records them when `metayb add` asks
 * (METAYB_RECORD_BASELINE=1), else prints known ones as warnings and returns only the new ones.
 * `display` may shorten the printed list (licences: one line per package family); the file is unchanged.
 */
function applyBaseline(check, problems, { keyOf = same, log = console.warn, display = (list) => list } = {}) {
  if (process.env.METAYB_RECORD_BASELINE === '1') {
    recordBaseline(check, problems);
    return Object.assign([], { recorded: problems.length });
  }
  const { fresh, known, fixed } = splitByBaseline(check, problems, { keyOf });
  if (known.length > 0)
    log(`${check}: warning: ${known.length} problem(s) from ${BASELINE} (there before the standards; fix over time):\n  ${display(known).join('\n  ')}`);
  if (fixed.length > 0)
    log(`${check}: fixed since the baseline, delete these lines from ${BASELINE}:\n  ${fixed.join('\n  ')}`);
  return Object.assign(fresh, { known: known.length });
}

/** The line a check prints when nothing new fails: its own message only when there is nothing at all. */
function passLine(check, result, allClear) {
  if (result.recorded !== undefined) return `${check}: recorded ${result.recorded} existing problem(s) in ${BASELINE}`;
  if (result.known) return `${check}: no new problems (${result.known} from ${BASELINE} remain, see above)`;
  return `${check}: ${allClear}`;
}

module.exports = { BASELINE, auditKey, splitByBaseline, recordedProblems, recordBaseline, applyBaseline, passLine };
