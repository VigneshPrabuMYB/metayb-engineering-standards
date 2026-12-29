// npm run verify: every PRODUCTION dependency has a licence on the allowed list (decided 2026-12-09:
// allow-list; production dependencies only, since dev tools are not shipped).
//   allowed list:  .metayb/licences.yml            (from the standards; do not edit)
//   exceptions:    .metayb/exceptions.yml, live entries with rule licence:<package> and licence: <found>

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { applyBaseline, passLine } = createRequire(import.meta.url)('./lib/baseline.cjs');

const require = createRequire(import.meta.url);
const { readYamlFile } = require('./lib/project.cjs');
const { loadRegister, liveEntries } = require('./lib/exceptions.cjs');

// ---------- SPDX expressions: OR needs one allowed licence, AND needs all; WITH uses the base ----------

function tokenize(expr) {
  return expr.replace(/[()]/g, ' $& ').trim().split(/\s+/).filter(Boolean);
}

function evaluate(tokens, allowed) {
  let pos = 0;
  const peek = () => tokens[pos]?.toUpperCase();
  const isId = (t) => t !== undefined && !['AND', 'OR', 'WITH', '(', ')'].includes(t.toUpperCase());
  const ok = (id) => allowed.some((a) => a.toLowerCase() === id.replace(/\+$/, '').toLowerCase());

  function factor() {
    if (tokens[pos] === '(') {
      pos++;
      const value = expression();
      if (tokens[pos++] !== ')') throw new Error('missing )');
      return value;
    }
    const id = tokens[pos++];
    if (!isId(id)) throw new Error('expected a licence');
    if (peek() === 'WITH') {
      pos++;
      if (!isId(tokens[pos++])) throw new Error('expected an exception');
    }
    return ok(id);
  }
  function term() {
    let value = factor();
    while (peek() === 'AND') {
      pos++;
      value = factor() && value;
    }
    return value;
  }
  function expression() {
    let value = term();
    while (peek() === 'OR') {
      pos++;
      value = term() || value;
    }
    return value;
  }

  const value = expression();
  if (pos !== tokens.length) throw new Error('unexpected text');
  return value;
}

export function licenceAllowed(expr, allowed) {
  if (typeof expr !== 'string' || expr.trim() === '') return false;
  try {
    return evaluate(tokenize(expr), allowed);
  } catch {
    return false;
  }
}

// ---------- the production dependency tree, resolved from the lockfile like Node does ----------

function resolve(packages, fromPath, name) {
  let base = fromPath;
  for (;;) {
    const candidate = `${base ? `${base}/` : ''}node_modules/${name}`;
    if (packages[candidate]) return candidate;
    if (!base) return undefined;
    const idx = base.lastIndexOf('node_modules/');
    base = idx <= 0 ? '' : base.slice(0, idx - 1);
  }
}

function requiredDeps(entry, isRoot) {
  const optionalPeers = new Set(
    Object.entries(entry.peerDependenciesMeta ?? {})
      .filter(([, m]) => m?.optional)
      .map(([n]) => n),
  );
  return [
    ...Object.keys(entry.dependencies ?? {}),
    ...Object.keys(entry.optionalDependencies ?? {}),
    ...(isRoot ? [] : Object.keys(entry.peerDependencies ?? {}).filter((n) => !optionalPeers.has(n))),
  ];
}

/** @returns {Map<string, object>} lockfile path -> entry, for every package the app needs at run time */
export function productionPackages(lock) {
  const packages = lock.packages ?? {};
  const found = new Map();
  // The root and every workspace (apps/api, apps/web): entries outside node_modules.
  const queue = Object.keys(packages).filter((path) => !path.includes('node_modules/'));
  while (queue.length > 0) {
    const from = queue.shift();
    for (const name of requiredDeps(packages[from] ?? {}, !from.includes('node_modules/'))) {
      let path = resolve(packages, from, name);
      if (path && packages[path].link) path = packages[path].resolved;
      if (!path || found.has(path) || !packages[path]) continue;
      found.set(path, packages[path]);
      queue.push(path);
    }
  }
  return found;
}

// ---------- the check ----------

function declaredLicence(entry, pkgJson) {
  if (typeof entry.license === 'string' && entry.license) return entry.license;
  const source = pkgJson ?? {};
  if (typeof source.license === 'string' && source.license) return source.license;
  if (source.license && typeof source.license.type === 'string') return source.license.type;
  if (Array.isArray(source.licenses) && source.licenses.length > 0) {
    return source.licenses.map((l) => (typeof l === 'string' ? l : l.type)).join(' OR ');
  }
  return undefined;
}

/**
 * @param {{ lock: object, allowed: string[], exceptions: {package: string, licence: string, reason?: string}[],
 *           readPackageJson: (lockPath: string) => object | undefined }} input
 * @returns {string[]} problems
 */
export function licenceProblems({ lock, allowed, exceptions, readPackageJson }) {
  const problems = [];
  const valid = [];
  for (const ex of exceptions ?? []) {
    if (!ex?.reason || String(ex.reason).trim() === '')
      problems.push(`exception for ${ex?.package ?? '?'} has no reason (.metayb/licence-exceptions.yml)`);
    else valid.push(ex);
  }
  const seen = new Set();
  for (const [path, entry] of productionPackages(lock)) {
    const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const id = `${name}@${entry.version}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const licence = declaredLicence(entry, entry.license ? undefined : readPackageJson(path));
    const excepted = valid.some((ex) => ex.package === name && ex.licence === (licence ?? 'none'));
    if (excepted) continue;
    if (licence === undefined) problems.push(`${id}: no licence declared`);
    else if (!licenceAllowed(licence, allowed)) problems.push(`${id}: ${licence} is not on the allowed list`);
  }
  return problems;
}

// ---------- display: one line per package family (v0.1.2) ----------

// Packages published once per platform (lightningcss-darwin-arm64, @esbuild/linux-x64, ...).
const PLATFORM = /[-/]((?:darwin|linux|win32|freebsd|openbsd|netbsd|android|sunos|aix|wasm32)(?:-[a-z0-9_]+)*)$/;

/** Shows a package and its per-platform builds as one line. The baseline keeps one line per package. */
export function groupLicenceLines(lines) {
  const groups = new Map();
  for (const line of lines) {
    const m = /^(@?[^@]+)@([^:]+): (.*)$/.exec(line);
    const platform = m && PLATFORM.exec(m[1]);
    const family = platform ? m[1].slice(0, platform.index) : m?.[1];
    const key = m ? `${family}\n${m[3]}` : line;
    if (!groups.has(key)) groups.set(key, { line, family, reason: m?.[3], base: undefined, builds: [] });
    const group = groups.get(key);
    if (platform) group.builds.push({ suffix: platform[1], version: m[2] });
    else if (m) group.base = m[2];
  }
  return [...groups.values()].map((g) => {
    if (g.builds.length === 0 || (g.builds.length === 1 && g.base === undefined)) return g.line;
    const suffixes = g.builds.map((b) => b.suffix).sort().join(', ');
    const n = g.builds.length;
    return g.base !== undefined
      ? `${g.family}@${g.base} and ${n} platform builds (${suffixes}): ${g.reason}`
      : `${g.family}@${g.builds[0].version}, ${n} platform builds (${suffixes}): ${g.reason}`;
  });
}

function main() {
  if (!existsSync('package-lock.json')) {
    console.error(
      'check-licences: needs package-lock.json. With another package manager, replace this check (PLAN R14).',
    );
    process.exit(1);
  }
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const allowed = readYamlFile(join('.metayb', 'licences.yml')).allowed ?? [];
  // The register itself is checked by check-exceptions (fields, approvers, expiry).
  const exceptions = liveEntries(loadRegister(), 'licence').map((e) => ({
    package: e.target,
    licence: e.licence,
    reason: e.reason,
  }));
  const readPackageJson = (path) => {
    const file = join(path, 'package.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
  };
  const problems = applyBaseline('check-licences', licenceProblems({ lock, allowed, exceptions, readPackageJson }), {
    display: groupLicenceLines,
  });
  if (problems.length > 0) {
    console.error(
      `check-licences: production dependencies with licences that are not allowed:\n  ${groupLicenceLines(problems).join('\n  ')}\n` +
        'Replace the package, or record an approved exception (rule: licence:<package>, licence: <licence>) in .metayb/exceptions.yml (governance/exceptions.md).',
    );
    process.exit(1);
  }
  console.log(passLine('check-licences', problems, 'every production dependency has an allowed licence.'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
