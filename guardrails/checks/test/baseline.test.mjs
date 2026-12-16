// Tests for the baseline (decided 2026-12-16): when the standards are added to an existing project, the
// problems its code already has are recorded in .metayb/baseline.json. They are reported as warnings;
// only new problems fail a check. The baseline can only shrink: a fixed problem is reported so the
// line is removed, and recording again is the `add` command's job, not a developer's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { splitByBaseline, recordBaseline, BASELINE, auditKey } = require('../lib/baseline.cjs');

const inTemp = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'metayb-baseline-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('without a baseline file every problem is new (new projects from the template)', () =>
  inTemp((root) => {
    const result = splitByBaseline('check-pinned', ['a', 'b'], { root });
    assert.deepEqual(result, { fresh: ['a', 'b'], known: [], fixed: [] });
  }));

test('recorded problems become known; new ones fail; fixed ones are listed for removal', () =>
  inTemp((root) => {
    recordBaseline('check-pinned', ['dependencies.x: "^1.0.0"', 'dependencies.y: "~2.0.0"'], { root });
    recordBaseline('check-tls', ['.npmrc:1  strict-ssl'], { root });
    const saved = JSON.parse(readFileSync(join(root, BASELINE), 'utf8'));
    assert.deepEqual(Object.keys(saved.checks), ['check-pinned', 'check-tls'], 'one list per check');
    const result = splitByBaseline('check-pinned', ['dependencies.x: "^1.0.0"', 'dependencies.z: "^3.0.0"'], {
      root,
    });
    assert.deepEqual(result.fresh, ['dependencies.z: "^3.0.0"']);
    assert.deepEqual(result.known, ['dependencies.x: "^1.0.0"']);
    assert.deepEqual(result.fixed, ['dependencies.y: "~2.0.0"']);
  }));

test('a key function matches problems whose wording changes (audit: fix available or not)', () =>
  inTemp((root) => {
    recordBaseline('check-audit', ['lodash (high): Prototype pollution; no fix yet'], { root, keyOf: auditKey });
    const result = splitByBaseline('check-audit', ['lodash (high): Prototype pollution; fix available'], {
      root,
      keyOf: auditKey,
    });
    assert.deepEqual(result.fresh, []);
    assert.equal(result.known.length, 1);
    assert.equal(auditKey('lodash (critical): x; fix available'), 'lodash (critical)', 'a worse severity is new');
  }));

test('a broken baseline file fails loudly instead of hiding problems', () =>
  inTemp((root) => {
    mkdirSync(join(root, '.metayb'));
    writeFileSync(join(root, BASELINE), '{ not json');
    assert.throws(() => splitByBaseline('check-pinned', ['a'], { root }), /baseline\.json/);
  }));
