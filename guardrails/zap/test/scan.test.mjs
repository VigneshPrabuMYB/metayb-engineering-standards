// Tests for the ZAP scan's decision logic (zap/scan.mjs): which findings fail the scan.
// The Docker run itself is tried by hand (npm run scan in the template).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { citationProblems, evaluate, parseRules } from '../scan.mjs';

const { liveException } = createRequire(import.meta.url)('../../checks/lib/exceptions.cjs');

const report = (...alerts) => ({
  site: [{ alerts: alerts.map(([pluginid, riskcode, name]) => ({ pluginid, riskcode, name, instances: [{}] })) }],
});

test('rules.tsv: rule id, IGNORE / WARN / FAIL and a reason; comments and blank lines skipped', () => {
  const rules = parseRules(
    '# comment\n\n10021\tIGNORE\tset by helmet, false positive on 204\n40018\tFAIL\tSQL injection\n',
  );
  assert.deepEqual(
    rules,
    new Map([
      ['10021', { action: 'IGNORE', reason: 'set by helmet, false positive on 204' }],
      ['40018', { action: 'FAIL', reason: 'SQL injection' }],
    ]),
  );
  assert.throws(() => parseRules('10021\tMAYBE\tx\n'), /IGNORE, WARN or FAIL/);
  assert.throws(() => parseRules('10021\tIGNORE\n'), /reason/);
});

test('High and Medium findings fail; Low and Informational warn (decided 2026-12-15)', () => {
  const result = evaluate(
    [report(['1', '3', 'High one'], ['2', '2', 'Medium one'], ['3', '1', 'Low one'], ['4', '0', 'Info'])],
    new Map(),
  );
  assert.deepEqual(
    result.fail.map((a) => a.name),
    ['High one', 'Medium one'],
  );
  assert.deepEqual(
    result.warn.map((a) => a.name),
    ['Low one', 'Info'],
  );
});

test('IGNORE removes a finding (with its reason shown); FAIL fails even a Low finding; WARN downgrades', () => {
  const rules = parseRules(
    '1\tIGNORE\treviewed false positive\n3\tFAIL\talways fails\n2\tWARN\taccepted, see exceptions log\n',
  );
  const result = evaluate(
    [report(['1', '3', 'Ignored high'], ['2', '2', 'Warned medium'], ['3', '1', 'Failing low'])],
    rules,
  );
  assert.deepEqual(
    result.fail.map((a) => a.name),
    ['Failing low'],
  );
  assert.deepEqual(
    result.warn.map((a) => a.name),
    ['Warned medium'],
  );
  assert.deepEqual(
    result.ignored.map((a) => `${a.name}: ${a.reason}`),
    ['Ignored high: reviewed false positive'],
  );
});

test('the same finding from both runs (with and without login) is counted once, naming both runs', () => {
  const anon = report(['5', '2', 'Same']);
  const login = report(['5', '2', 'Same']);
  const result = evaluate(
    [
      { ...anon, run: 'no login' },
      { ...login, run: 'logged in' },
    ],
    new Map(),
  );
  assert.equal(result.fail.length, 1);
  assert.deepEqual(result.fail[0]?.runs, ['no login', 'logged in']);
});

test('an IGNORE or WARN line cites a live exception for that ZAP rule; FAIL lines need none', () => {
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const ex = (id, rule, expires) => ({
    id,
    rule,
    reason: 'r',
    fix_plan: 'f',
    approved_by: ['a', 'b'],
    approved_on: day(-1),
    expires,
  });
  const register = [ex('EX-001', 'zap:10021', day(30)), ex('EX-002', 'zap:10049', day(-1))];
  const check = (id, rule) => liveException(register, id, rule);
  const rules = parseRules(
    '10021\tIGNORE\tfalse positive on 204 responses, EX-001\n10049\tWARN\taccepted, EX-002\n10055\tWARN\tno id\n40018\tFAIL\tSQL injection\n',
  );
  const problems = citationProblems(rules, check);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /10049.*EX-002 expired/);
  assert.match(problems[1], /10055.*cite a live exception/);
});
