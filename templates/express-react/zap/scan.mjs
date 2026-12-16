// npm run scan: the local ZAP security scan before a PR (AGENTS.md section 8). Assembled from the standards.
//
//   1. starts PostgreSQL and the fake login service (docker compose), and a fresh scan database;
//   2. writes the OpenAPI description from the route table (apps/api/src/openapi.ts; never served);
//   3. starts the API on SCAN_PORT (default 3999) against the scan database;
//   4. runs ZAP's API scan twice in Docker: without login, then as test-user-a;
//   5. fails on any High or Medium finding (decided 2026-12-15), unless zap/rules.tsv says otherwise.
//
// Reports: reports/zap/{no-login,logged-in}.{html,json} and the OpenAPI file. Needs Docker.
// ZAP_IMAGE overrides the ZAP image (DevOps own image pinning); DB_PORT as for docker compose.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ACTIONS = ['IGNORE', 'WARN', 'FAIL'];
const RISK = { 3: 'High', 2: 'Medium', 1: 'Low', 0: 'Informational' };

/** zap/rules.tsv: "<rule id>\t<IGNORE|WARN|FAIL>\t<reason>" per line; # comments. */
export function parseRules(text) {
  const rules = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, action, reason] = line.split('\t').map((part) => part?.trim());
    if (!ACTIONS.includes(action)) throw new Error(`zap/rules.tsv: "${line}": the action must be IGNORE, WARN or FAIL`);
    if (!reason) throw new Error(`zap/rules.tsv: rule ${id} needs a reason`);
    rules.set(id, { action, reason });
  }
  return rules;
}

/**
 * IGNORE and WARN lines must cite a live exception for their ZAP rule (governance/exceptions.md):
 * check(id, 'zap:<rule id>') gives { ok, why }.
 */
export function citationProblems(rules, check) {
  const problems = [];
  for (const [id, { action, reason }] of rules) {
    if (action === 'FAIL') continue;
    const ids = reason.match(/\bEX-\d+\b/g) ?? [];
    const results = ids.map((ex) => check(ex, `zap:${id}`));
    if (results.some((r) => r.ok)) continue;
    const why = results.map((r) => r.why).join('; ');
    problems.push(
      `zap/rules.tsv: rule ${id} (${action}) must cite a live exception (EX-NNN) for zap:${id}${why ? `: ${why}` : ''}`,
    );
  }
  return problems;
}

/** Sorts every finding of every run into fail / warn / ignored. */
export function evaluate(reports, rules) {
  const byRule = new Map();
  for (const report of reports) {
    for (const site of report.site ?? []) {
      for (const alert of site.alerts ?? []) {
        const key = `${alert.pluginid}:${alert.name}`;
        const seen = byRule.get(key) ?? {
          pluginid: String(alert.pluginid),
          name: alert.name,
          risk: Number(alert.riskcode),
          runs: [],
        };
        if (report.run && !seen.runs.includes(report.run)) seen.runs.push(report.run);
        byRule.set(key, seen);
      }
    }
  }
  const result = { fail: [], warn: [], ignored: [] };
  for (const finding of byRule.values()) {
    const rule = rules.get(finding.pluginid);
    if (rule?.action === 'IGNORE') result.ignored.push({ ...finding, reason: rule.reason });
    else if (rule?.action === 'FAIL' || (!rule && finding.risk >= 2)) result.fail.push(finding);
    else result.warn.push(finding);
  }
  return result;
}

// ---------- the run (Docker, the API, ZAP) ----------

// No shell: arguments reach the program as they are (no splitting or quoting), on Windows too.
// npm is a .cmd file on Windows and needs one; its arguments here are fixed words.
const run = (cmd, args, options = {}) => {
  const shell = cmd === 'npm' && process.platform === 'win32';
  const result = shell
    ? spawnSync([cmd, ...args].join(' '), { stdio: 'inherit', shell, ...options })
    : spawnSync(cmd, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`${cmd} ${args[0]} ${args[1] ?? ''} failed (exit ${result.status})`);
};
const quiet = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
// TypeScript entry points run by Node itself with the tsx loader, so stopping the API stops Node.
const tsNode = (file, args = []) => [process.execPath, ['--import', 'tsx', file, ...args]];

function settings() {
  const dbPort = process.env.DB_PORT ?? '5432';
  const port = process.env.SCAN_PORT ?? '3999';
  return {
    port,
    image: process.env.ZAP_IMAGE ?? 'ghcr.io/zaproxy/zaproxy:stable',
    reports: resolve('reports', 'zap'),
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: port,
      LOG_LEVEL: 'warn',
      // A separate database, recreated for every scan: ZAP's attack requests never touch local data.
      DATABASE_URL: `postgresql://app:local_only@localhost:${dbPort}/app_scan`,
      AUTH_ISSUER: 'http://localhost:4010',
      AUTH_AUDIENCE: 'metayb-api',
      // ZAP sends thousands of requests; the rate limit itself is tested in test/app/limits.spec.ts.
      RATE_LIMIT_PER_MINUTE: '1000000',
    },
  };
}

function prepareDatabase(s) {
  run('docker', ['compose', 'up', '-d', '--wait', 'db', 'test-auth']);
  for (const sql of ['DROP DATABASE IF EXISTS app_scan WITH (FORCE)', 'CREATE DATABASE app_scan']) {
    run('docker', [
      'compose',
      'exec',
      '-T',
      'db',
      'psql',
      '-U',
      'app',
      '-d',
      'app',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      sql,
    ]);
  }
  run('npm', ['run', 'db:deploy', '-w', 'apps/api'], { env: s.env });
}

async function startApi(s) {
  const output = join(s.reports, 'openapi.json');
  run(...tsNode(join('apps', 'api', 'src', 'openapi.ts'), [output, `http://host.docker.internal:${s.port}`]), {
    env: s.env,
  });
  const api = spawn(...tsNode(join('apps', 'api', 'src', 'main.ts')), { env: s.env, stdio: 'inherit' });
  for (let i = 0; i < 60; i += 1) {
    const up = await globalThis.fetch(`http://localhost:${s.port}/v1/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (up) return api;
    await sleep(1000);
  }
  api.kill();
  throw new Error(`the API did not start on port ${s.port}`);
}

async function testUserToken() {
  const res = await globalThis.fetch('http://localhost:4010/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'test-user-a' }),
  });
  if (!res.ok) throw new Error('the fake login service refused to issue a token');
  return (await res.json()).access_token;
}

function zap(s, name, token) {
  // The token goes through the environment (-e NAME without a value), never the command line or a log.
  const auth = token ? ['-e', 'ZAP_AUTH_HEADER', '-e', 'ZAP_AUTH_HEADER_VALUE'] : [];
  const env = token
    ? { ...process.env, ZAP_AUTH_HEADER: 'Authorization', ZAP_AUTH_HEADER_VALUE: `Bearer ${token}` }
    : process.env;
  // -I: ZAP never fails the run itself; this script decides from the JSON report.
  const args = [
    'run',
    '--rm',
    '--add-host=host.docker.internal:host-gateway',
    '-v',
    `${s.reports}:/zap/wrk:rw`,
    ...auth,
    s.image,
  ];
  run(
    'docker',
    [
      ...args,
      'zap-api-scan.py',
      '-t',
      'openapi.json',
      '-f',
      'openapi',
      '-I',
      '-r',
      `${name}.html`,
      '-J',
      `${name}.json`,
    ],
    { env },
  );
  return { ...JSON.parse(readFileSync(join(s.reports, `${name}.json`), 'utf8')), run: name };
}

function print(result) {
  const line = (f) =>
    `  [${RISK[f.risk] ?? f.risk}] ${f.pluginid} ${f.name}${f.runs.length ? ` (${f.runs.join(', ')})` : ''}${f.reason ? `: ${f.reason}` : ''}`;
  for (const [title, list] of [
    ['FAIL', result.fail],
    ['WARN', result.warn],
    ['IGNORED (zap/rules.tsv)', result.ignored],
  ]) {
    if (list.length > 0) console.log(`\n${title}\n${list.map(line).join('\n')}`);
  }
  console.log(`\nscan: ${result.fail.length} failing, ${result.warn.length} warnings. Reports: reports/zap/`);
}

async function main() {
  if (quiet('docker', ['info']).status !== 0)
    throw new Error('Docker is not running. Start Docker Desktop, then run npm run scan again.');
  const s = settings();
  const rules = parseRules(existsSync('zap/rules.tsv') ? readFileSync('zap/rules.tsv', 'utf8') : '');
  const { liveException, loadRegister } = createRequire(resolve('package.json'))('./.metayb/checks/lib/exceptions.cjs');
  const register = loadRegister();
  const cited = citationProblems(rules, (id, rule) => liveException(register, id, rule));
  if (cited.length > 0) throw new Error(cited.join('\n'));
  rmSync(s.reports, { recursive: true, force: true });
  mkdirSync(s.reports, { recursive: true });
  prepareDatabase(s);
  const api = await startApi(s);
  try {
    const reports = [zap(s, 'no-login'), zap(s, 'logged-in', await testUserToken())];
    const result = evaluate(reports, rules);
    print(result);
    process.exitCode = result.fail.length > 0 ? 1 : 0;
  } finally {
    api.kill();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(`scan: ${error.message}`);
    process.exit(1);
  });
}
