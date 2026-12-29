// Tests for the shared reader of .metayb.yml and the other small YAML files the checks use.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseYaml, ticketRegex } = require('../lib/project.cjs');

test('parseYaml reads scalars, nested maps, lists and comments', () => {
  const doc = parseYaml(`
# comment
standards_version: 0.1.0
tier: standard              # standard | lite
ticket_pattern: '[A-Z]+-[0-9]+'
quoted: "a # not a comment"
commands:
  lint: npm run lint
  test_unit: npm run test:unit
allowed:
  - MIT
  - Apache-2.0   # why
exceptions:
  - package: some-lib
    licence: EPL-2.0
    reason: "dev only: used by the CLI"
  - package: other
    licence: MPL-2.0
    reason: reviewed
empty: []
`);
  assert.deepEqual(doc, {
    standards_version: '0.1.0',
    tier: 'standard',
    ticket_pattern: '[A-Z]+-[0-9]+',
    quoted: 'a # not a comment',
    commands: { lint: 'npm run lint', test_unit: 'npm run test:unit' },
    allowed: ['MIT', 'Apache-2.0'],
    exceptions: [
      { package: 'some-lib', licence: 'EPL-2.0', reason: 'dev only: used by the CLI' },
      { package: 'other', licence: 'MPL-2.0', reason: 'reviewed' },
    ],
    empty: [],
  });
});

test('parseYaml refuses what it does not understand instead of guessing', () => {
  assert.throws(() => parseYaml('a: [1, 2]'), /line 1/);
  assert.throws(() => parseYaml('a: |\n  text'), /line 1/);
  assert.throws(() => parseYaml('a:\n   - x\n  - y'), /line 3/);
  assert.throws(() => parseYaml('just text'), /line 1/);
});

test('ticketRegex: each project must set ticket_pattern (decided 2026-12-09)', () => {
  assert.match(ticketRegex({ ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+' }).error ?? '', /^$/);
  assert.ok(ticketRegex({ ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+' }).regex.test('ABC-12'));
  assert.ok(!ticketRegex({ ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+' }).regex.test('xABC-12'), 'anchored');
  for (const meta of [{}, { ticket_pattern: 'TODO' }, { ticket_pattern: '' }]) {
    assert.match(ticketRegex(meta).error, /ticket_pattern.*\.metayb\.yml/);
  }
  assert.match(ticketRegex({ ticket_pattern: '[A-Z' }).error, /not a valid regular expression/);
  // The example is shown quoted: pasted unquoted, a value starting with [ does not parse (v0.1.2).
  assert.match(ticketRegex({}).error, /ticket_pattern: '\[A-Z\]\[A-Z0-9\]\+-\[0-9\]\+'/);
});
