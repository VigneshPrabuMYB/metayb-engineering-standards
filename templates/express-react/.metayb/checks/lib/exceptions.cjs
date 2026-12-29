// The project's exceptions register, .metayb/exceptions.yml (governance/exceptions.md, decided 2026-12-15).
// One entry per approved exception; the lint rules, the licence check and the ZAP scan accept a
// finding only when it cites a live entry (EX-NNN) for that rule. CommonJS, so the ESLint config,
// the checks and the scan can all load it.

const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseYaml } = require('./project.cjs');

const REGISTER = join('.metayb', 'exceptions.yml');
const ID = /^EX-\d{3,}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['eslint:', 'licence:', 'package:', 'zap:', 'standard:'];
const REQUIRED = ['id', 'rule', 'reason', 'fix_plan', 'approved_by', 'approved_on', 'expires'];
const MAX_DAYS = 90;
const WARN_DAYS = 14;
const DAY_MS = 86_400_000;

const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const blank = (value) => value === undefined || value === null || String(value).trim() === '';

/** The entries of a register file's text. */
function parseRegister(text) {
  return parseYaml(text)?.exceptions ?? [];
}

/** The entries of the project's register; none when the file does not exist. */
function loadRegister(root = process.cwd()) {
  const file = join(root, REGISTER);
  return existsSync(file) ? parseRegister(readFileSync(file, 'utf8')) : [];
}

/** Local date as YYYY-MM-DD. */
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function entryProblems(entry, on) {
  const name = entry?.id ?? '(no id)';
  const problems = REQUIRED.filter((field) => blank(entry?.[field])).map((field) => `${name}: ${field} is missing`);
  if (!blank(entry?.id) && !ID.test(entry.id)) problems.push(`${name}: the id must look like EX-NNN (EX-001)`);
  if (!blank(entry?.rule) && !KINDS.some((kind) => String(entry.rule).startsWith(kind))) {
    problems.push(`${name}: rule must start with eslint:, licence:, package:, zap: or standard:`);
  }
  if (String(entry?.rule).startsWith('eslint:') && !(Array.isArray(entry.files) && entry.files.length > 0)) {
    problems.push(`${name}: an eslint: exception lists the files it covers (files:)`);
  }
  if (String(entry?.rule).startsWith('licence:') && blank(entry.licence)) {
    problems.push(`${name}: a licence: exception names the licence (licence:)`);
  }
  if (!blank(entry?.approved_by) && !(Array.isArray(entry.approved_by) && entry.approved_by.length >= 2)) {
    problems.push(`${name}: approved_by lists two people: a pod lead and a standards-group member`);
  }
  for (const field of ['approved_on', 'expires']) {
    if (!blank(entry?.[field]) && !DATE.test(String(entry[field])))
      problems.push(`${name}: ${field} must be YYYY-MM-DD`);
  }
  if (problems.length > 0) return problems;
  if (days(entry.approved_on, entry.expires) > MAX_DAYS) {
    problems.push(`${name}: lasts more than 90 days (${entry.approved_on} to ${entry.expires}); re-approve instead`);
  }
  if (entry.expires < on) problems.push(`${name}: expired on ${entry.expires}; fix it or have it re-approved`);
  return problems;
}

/** Problems (verify fails) and notes (printed) for the whole register on the given date. */
function registerProblems(entries, on = today()) {
  const problems = [];
  const notes = [];
  const seen = new Set();
  for (const entry of entries ?? []) {
    problems.push(...entryProblems(entry, on));
    if (seen.has(entry?.id)) problems.push(`${entry.id}: used more than once`);
    seen.add(entry?.id);
    if (DATE.test(String(entry?.expires)) && entry.expires >= on && days(on, entry.expires) <= WARN_DAYS) {
      notes.push(`${entry.id} (${entry.rule}) ends on ${entry.expires}: fix it or have it re-approved`);
    }
  }
  return { problems, notes };
}

const covers = (files, file) =>
  (files ?? []).some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));

/** Whether the cited id is a live exception for this rule (and file, when given). */
function liveException(entries, id, rule, file, on = today()) {
  const entry = (entries ?? []).find((e) => e?.id === id);
  if (!entry) return { ok: false, why: `${id} is not in .metayb/exceptions.yml` };
  if (entryProblems(entry, on).length > 0) {
    return { ok: false, why: entry.expires < on ? `${id} expired on ${entry.expires}` : `${id} is not a valid entry` };
  }
  if (entry.rule !== rule) return { ok: false, why: `${id} covers ${entry.rule}, not ${rule}` };
  if (file !== undefined && !covers(entry.files, file)) return { ok: false, why: `${id} does not list ${file}` };
  return { ok: true, entry };
}

/** The valid, unexpired entries of one kind (licence, package, ...), with target = the part after the colon. */
function liveEntries(entries, kind, on = today()) {
  return (entries ?? [])
    .filter((entry) => String(entry?.rule).startsWith(`${kind}:`) && entryProblems(entry, on).length === 0)
    .map((entry) => ({ ...entry, target: String(entry.rule).slice(kind.length + 1) }));
}

/** The EX ids cited in a comment or a reason. */
function citedIds(text) {
  return String(text ?? '').match(/\bEX-\d+\b/g) ?? [];
}

module.exports = {
  covers,
  REGISTER,
  parseRegister,
  loadRegister,
  registerProblems,
  liveException,
  liveEntries,
  citedIds,
  today,
};
