// npm run lint:standards: the standards' own lint and architecture rules in an existing project
// (metayb add, v0.1.2). Run by `npm run verify` (everything) and the pre-push hook (the files being
// pushed). The project's own lint is untouched; this runs next to it.
//
//   tools        .metayb/lint/ (own package.json and lockfile), installed here on first use with
//                npm ci --ignore-scripts, so the project's own ESLint version or Biome doesn't matter
//   old findings .metayb/lint-suppressions.json (ESLint's count per file and rule) and
//                .metayb/arch-known-violations.json, recorded once by `metayb add` or `sync`; they
//                only shrink (--prune drops what was fixed)
//   exceptions   .metayb/exceptions.yml, live entries with rule eslint:<rule> and the files they cover
//
//   node .metayb/checks/standards-lint.mjs                 everything (lint + architecture)
//   node .metayb/checks/standards-lint.mjs --files a b     lint these files only (pre-push)
//   node .metayb/checks/standards-lint.mjs --prune         drop old findings that are fixed

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { npm } from './check-audit.mjs';

const require = createRequire(import.meta.url);
const { covers, liveEntries, loadRegister } = require('./lib/exceptions.cjs');

export const TOOLS = join('.metayb', 'lint');
export const SUPPRESSIONS = '.metayb/lint-suppressions.json';
export const KNOWN_ARCH = '.metayb/arch-known-violations.json';
const MARKER = join(TOOLS, 'node_modules', '.metayb-lock-hash');
const ESLINT = join(TOOLS, 'node_modules', 'eslint', 'bin', 'eslint.js');
const DEPCRUISE = join(TOOLS, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');
const CODE = /\.(?:js|jsx|mjs|cjs|ts|tsx|mts|cts)$/;

const hash = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

/** Installs .metayb/lint/node_modules when it is missing or older than the lockfile. */
function ensureTools() {
  const lock = hash(readFileSync(join(TOOLS, 'package-lock.json'), 'utf8'));
  if (existsSync(MARKER) && readFileSync(MARKER, 'utf8').trim() === lock) return;
  console.log("standards-lint: installing the standards' lint tools in .metayb/lint (first run, about a minute)...");
  const run = npm(['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: TOOLS, stdio: 'inherit' });
  if (run.status !== 0) {
    console.error(
      "standards-lint: could not install the standards' lint tools (offline?). Try again, or run once:\n" +
        '  npm ci --prefix .metayb/lint --ignore-scripts',
    );
    process.exit(1);
  }
  writeFileSync(MARKER, `${lock}\n`);
}

/**
 * The messages that count: ESLint's JSON results minus notes about inline config (ignored on
 * purpose), files it could not parse (reported apart, they are not rule findings) and findings an
 * approved exception covers.
 * @returns {{ problems: string[], unparsed: string[], excepted: number }}
 */
export function countedMessages(results, register, cwd = process.cwd()) {
  const exceptions = liveEntries(register, 'eslint');
  const problems = [];
  const unparsed = [];
  let excepted = 0;
  for (const result of results) {
    const file = relative(cwd, result.filePath).split('\\').join('/');
    for (const m of result.messages) {
      if (m.ruleId === null && m.fatal) {
        unparsed.push(`${file}: ${m.message}`);
        continue;
      }
      if (m.ruleId === null) continue; // "has no effect because you have 'noInlineConfig'"
      if (exceptions.some((e) => e.target === m.ruleId && covers(e.files, file))) {
        excepted++;
        continue;
      }
      problems.push(`${file}:${m.line}:${m.column}  ${m.ruleId}  ${m.message}`);
    }
  }
  return { problems, unparsed, excepted };
}

/** How many old findings the suppressions file still holds. */
export function suppressedCount(text) {
  if (!text) return 0;
  let n = 0;
  for (const rules of Object.values(JSON.parse(text))) for (const { count } of Object.values(rules)) n += count;
  return n;
}

function lint({ files, record, prune }) {
  const args = [ESLINT, '--config', join(TOOLS, 'eslint.config.mjs'), '--suppressions-location', SUPPRESSIONS];
  args.push('--no-warn-ignored', '--pass-on-unpruned-suppressions', '--format', 'json');
  if (record) args.push('--suppress-all');
  if (prune) args.push('--prune-suppressions');
  args.push(...(files ?? ['.']));
  const run = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  let results;
  try {
    results = JSON.parse(run.stdout);
  } catch {
    console.error(`standards-lint: ESLint did not run:\n${(run.stderr || run.stdout).trim()}`);
    return { ok: false };
  }
  const { problems, unparsed, excepted } = countedMessages(results, loadRegister());
  const old = suppressedCount(existsSync(SUPPRESSIONS) ? readFileSync(SUPPRESSIONS, 'utf8') : '');
  if (record) return { ok: true, recorded: `${old} lint finding(s) in ${SUPPRESSIONS}` };
  for (const line of unparsed) console.warn(`standards-lint: warning: could not parse ${line} (not checked)`);
  if (problems.length > 0) {
    console.error(
      `standards-lint: new findings (.metayb/AGENTS.md; security rules: .metayb/security/areas/):\n  ${problems.join('\n  ')}\n` +
        'When a file has more findings of a rule than were recorded, ESLint shows all of them: fix the new one.\n' +
        'A rule that is wrong for a case needs an approved exception (rule: eslint:<rule>, files) in .metayb/exceptions.yml.',
    );
    return { ok: false };
  }
  const notes = [old && `${old} old finding(s) in ${SUPPRESSIONS}`, excepted && `${excepted} covered by exceptions`].filter(Boolean);
  console.log(`standards-lint: no new lint findings${notes.length ? ` (${notes.join('; ')})` : ''}.`);
  return { ok: true };
}

function architecture({ record }) {
  const base = [DEPCRUISE, '--config', join(TOOLS, 'dependency-cruiser.cjs')];
  if (record) {
    const run = spawnSync(process.execPath, [...base, '--output-type', 'baseline', '.'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (run.status !== 0) {
      console.error(`standards-lint: dependency-cruiser did not run:\n${run.stderr.trim()}`);
      return { ok: false };
    }
    writeFileSync(KNOWN_ARCH, run.stdout.endsWith('\n') ? run.stdout : `${run.stdout}\n`);
    return { ok: true, recorded: `${JSON.parse(run.stdout).length} architecture finding(s) in ${KNOWN_ARCH}` };
  }
  const known = existsSync(KNOWN_ARCH) ? ['--ignore-known', KNOWN_ARCH] : [];
  const run = spawnSync(process.execPath, [...base, ...known, '--output-type', 'err', '.'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const out = `${run.stdout}${run.stderr}`.trim();
  if (run.status !== 0) {
    console.error(`standards-lint: new architecture findings (no import cycles; app code never imports test code):\n${out}`);
    return { ok: false };
  }
  const oldCount = /(\d+) known violations? ignored/.exec(out)?.[1];
  console.log(`standards-lint: no new architecture findings${oldCount ? ` (${oldCount} old finding(s) in ${KNOWN_ARCH})` : ''}.`);
  return { ok: true };
}

export function parseArgs(argv) {
  const i = argv.indexOf('--files');
  const files = i === -1 ? undefined : argv.slice(i + 1).filter((f) => CODE.test(f) && existsSync(resolve(f)));
  return { files, prune: argv.includes('--prune') };
}

function main() {
  if (!existsSync(join(TOOLS, 'package-lock.json'))) {
    console.error('standards-lint: .metayb/lint is missing: restore it with npm run standards:sync (or from Git).');
    process.exit(1);
  }
  const { files, prune } = parseArgs(process.argv.slice(2));
  if (files && files.length === 0) return; // pre-push with no code files
  const record = process.env.METAYB_RECORD_BASELINE === '1';
  ensureTools();
  const lintResult = lint({ files, record, prune });
  // The architecture rules need the whole import graph: verify and add only, not pre-push.
  const archResult = files ? { ok: true } : architecture({ record });
  // One line: metayb add shows the last line a check prints.
  if (record && lintResult.ok && archResult.ok)
    console.log(`standards-lint: recorded ${lintResult.recorded} and ${archResult.recorded}`);
  process.exit(lintResult.ok && archResult.ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
