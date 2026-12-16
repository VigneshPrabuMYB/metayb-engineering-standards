// Tests for the exceptions register (governance/exceptions.md, decided 2026-12-15): one register per
// project, .metayb/exceptions.yml; ids EX-NNN; at most 90 days; lint, licences and ZAP cite the ids.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { registerProblems, liveException, parseRegister, citedIds, liveEntries } = require('../lib/exceptions.cjs');

const TODAY = '2026-12-15';
const entry = (over = {}) => ({
  id: 'EX-001',
  rule: 'eslint:security/detect-object-injection',
  files: ['apps/api/src/modules/notes/notes.cursor.ts'],
  reason: 'keys come from a fixed list, checked above',
  fix_plan: 'replace the lookup with a Map in the next sprint',
  approved_by: ['pod-lead-handle', 'standards-group-handle'],
  approved_on: '2026-12-10',
  expires: '2027-03-01',
  ...over,
});

test('the register file: block YAML, an empty register is fine', () => {
  assert.deepEqual(parseRegister('# none yet\nexceptions:\n'), []);
  const parsed = parseRegister(
    'exceptions:\n  - id: EX-001\n    rule: zap:10021\n    reason: r\n    fix_plan: f\n    approved_by:\n      - a\n      - b\n    approved_on: 2026-12-10\n    expires: 2027-01-10\n',
  );
  assert.equal(parsed[0].id, 'EX-001');
  assert.deepEqual(parsed[0].approved_by, ['a', 'b']);
});

test('a valid entry has no problems', () => {
  assert.deepEqual(registerProblems([entry()], TODAY), { problems: [], notes: [] });
});

test('every field is required; ids are EX-NNN and unique; two approvers', () => {
  const { problems } = registerProblems(
    [
      entry({ id: 'X-1' }),
      entry({ reason: '' }),
      entry({ id: 'EX-002', approved_by: ['only-one'] }),
      entry({ id: 'EX-002' }),
    ],
    TODAY,
  );
  assert.ok(problems.some((p) => p.includes('X-1') && p.includes('EX-NNN')));
  assert.ok(problems.some((p) => p.includes('reason')));
  assert.ok(problems.some((p) => p.includes('EX-002') && p.includes('pod lead and a standards-group member')));
  assert.ok(problems.some((p) => p.includes('EX-002') && p.includes('more than once')));
  for (const field of ['rule', 'fix_plan', 'approved_on', 'expires']) {
    const broken = entry();
    delete broken[field];
    assert.ok(
      registerProblems([broken], TODAY).problems.some((p) => p.includes(field)),
      field,
    );
  }
});

test('at most 90 days; an expired exception fails; one ending within 14 days is a note', () => {
  assert.ok(
    registerProblems([entry({ approved_on: '2026-12-01', expires: '2027-03-15' })], TODAY).problems[0].includes(
      '90 days',
    ),
  );
  assert.ok(registerProblems([entry({ expires: '2026-12-14' })], TODAY).problems[0].includes('expired on 2026-12-14'));
  const soon = registerProblems([entry({ expires: '2026-12-20' })], TODAY);
  assert.deepEqual(soon.problems, []);
  assert.ok(soon.notes[0].includes('EX-001') && soon.notes[0].includes('2026-12-20'));
  assert.ok(registerProblems([entry({ expires: 'soon' })], TODAY).problems[0].includes('YYYY-MM-DD'));
});

test('rule kinds: eslint needs files, licence needs the licence; unknown kinds are refused', () => {
  assert.ok(registerProblems([entry({ files: undefined })], TODAY).problems[0].includes('files'));
  assert.ok(
    registerProblems([entry({ rule: 'licence:some-package', files: undefined })], TODAY).problems[0].includes(
      'licence',
    ),
  );
  assert.deepEqual(
    registerProblems([entry({ rule: 'licence:some-package', licence: 'MPL-2.0', files: undefined })], TODAY).problems,
    [],
  );
  assert.deepEqual(registerProblems([entry({ rule: 'zap:10021', files: undefined })], TODAY).problems, []);
  assert.deepEqual(
    registerProblems([entry({ rule: 'standard:src/core/security CORS default', files: undefined })], TODAY).problems,
    [],
  );
  assert.deepEqual(registerProblems([entry({ rule: 'package:xlsx', files: undefined })], TODAY).problems, []);
  assert.ok(
    registerProblems([entry({ rule: 'whatever' })], TODAY).problems[0].includes(
      'eslint:, licence:, package:, zap: or standard:',
    ),
  );
});

test('liveException: the cited id must exist, cover the rule and the file, and not be expired', () => {
  const register = [entry(), entry({ id: 'EX-002', expires: '2026-12-01', approved_on: '2026-11-01' })];
  const file = 'apps/api/src/modules/notes/notes.cursor.ts';
  const rule = 'eslint:security/detect-object-injection';
  assert.equal(liveException(register, 'EX-001', rule, file, TODAY).ok, true);
  assert.match(liveException(register, 'EX-009', rule, file, TODAY).why, /not in .metayb\/exceptions.yml/);
  assert.match(liveException(register, 'EX-002', rule, file, TODAY).why, /expired on 2026-12-01/);
  assert.match(
    liveException(register, 'EX-001', 'eslint:no-console', file, TODAY).why,
    /covers eslint:security\/detect-object-injection/,
  );
  assert.match(
    liveException(register, 'EX-001', rule, 'apps/api/src/app.ts', TODAY).why,
    /does not list apps\/api\/src\/app.ts/,
  );
  const folder = [entry({ files: ['apps/api/src/modules/notes/'] })];
  assert.equal(liveException(folder, 'EX-001', rule, file, TODAY).ok, true, 'a folder ending in / covers its files');
});

test('citedIds finds EX ids in a comment or reason', () => {
  assert.deepEqual(citedIds('keys are fixed -- EX-004, see EX-12'), ['EX-004', 'EX-12']);
  assert.deepEqual(citedIds('no id here'), []);
});

test('liveEntries: the valid, unexpired entries of one kind, with the target after the colon', () => {
  const register = [
    entry({ id: 'EX-001', rule: 'licence:some-package', licence: 'MPL-2.0', files: undefined }),
    entry({
      id: 'EX-002',
      rule: 'licence:old-package',
      licence: 'EPL-2.0',
      files: undefined,
      approved_on: '2026-09-01',
      expires: '2026-11-01',
    }),
    entry({ id: 'EX-003', rule: 'package:xlsx', files: undefined }),
  ];
  assert.deepEqual(
    liveEntries(register, 'licence', TODAY).map((e) => [e.id, e.target, e.licence]),
    [['EX-001', 'some-package', 'MPL-2.0']],
  );
  assert.deepEqual(
    liveEntries(register, 'package', TODAY).map((e) => e.target),
    ['xlsx'],
  );
});
