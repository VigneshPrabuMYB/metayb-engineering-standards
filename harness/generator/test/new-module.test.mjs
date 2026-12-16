// Tests for the new-module generator (npm run gen -- <id> [--draft]), run against temporary projects.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findEntry, generate, GeneratorError } from '../express-react/new-module.mjs';

const pathToFileURLString = (p) => pathToFileURL(p).href;
const findEntryFields = (spec, id) => findEntry(spec, id).fields;

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATES = join(HERE, '..', 'express-react', 'templates');

const entry = (yaml, bullets) => `## Tasks

### GET /v1/tasks/{id}

\`\`\`yaml
${yaml}
\`\`\`

Purpose: Return one task.

${bullets}
`;

const APPROVED = `id: tasks.get
status: approved
boundaries: [data-owner, roles, inputs, edge-cases, response]
spec_pr: https://example.invalid/pull/1
tests: apps/api/src/modules/tasks/test/tasks.get.boundary.spec.ts
approved_by: lead
approved_on: 2026-12-15`;

const BULLETS = `- **App defaults:** no differences.
- **Data owner:** only the task's owner may read it.
- **Roles:** \`user\`: own. \`admin\`: any.
- **Inputs:** \`id\` path parameter, UUID.
- **Edge cases:** unknown ID → 404; another user's task → 404.
- **Response:** \`id\`, \`title\`. Never \`ownerId\`.`;

function project({ tier = 'standard', spec = entry(APPROVED, BULLETS), files = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'metayb-gen-'));
  writeFileSync(join(root, '.metayb.yml'), `stack: express-react\ntier: ${tier} # standard | lite\n`);
  writeFileSync(join(root, 'APPLICATION.md'), `# APPLICATION.md\n\n${spec}`);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

const run = (root, id = 'tasks.get', draft = false) => generate({ root, id, draft, templates: TEMPLATES });
const read = (root, file) => readFileSync(join(root, file), 'utf8');
const SPEC = 'apps/api/src/modules/tasks/test/tasks.get.boundary.spec.ts';

test('an approved entry: the module skeleton plus one pending, tagged test per boundary', () => {
  const root = project();
  try {
    const result = run(root);
    assert.deepEqual(result.created.sort(), [
      'apps/api/src/modules/tasks/tasks.feature.ts',
      'apps/api/src/modules/tasks/tasks.schemas.ts',
      SPEC,
    ]);
    const spec = read(root, SPEC);
    assert.match(spec, /describe\('GET \/v1\/tasks\/:id \(tasks\.get\)'/);
    for (const tag of ['data-owner', 'roles', 'inputs', 'edge-cases', 'response']) {
      assert.match(spec, new RegExp(`it\\.todo\\(['"]\\[tasks\\.get\\]\\[${tag}\\] `), tag);
    }
    assert.match(spec, /it\.todo\("\[tasks\.get\]\[data-owner\] only the task's owner may read it\."\);/);
    assert.doesNotMatch(spec, /DRAFT/);
    const feature = read(root, 'apps/api/src/modules/tasks/tasks.feature.ts');
    assert.match(feature, /export const tasksFeature = defineFeature\(\{\n  name: 'tasks',/);
    assert.match(result.next.join('\n'), /src\/app\.ts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a second operation of an existing feature adds only its test file; nothing is overwritten', () => {
  const root = project({ files: { 'apps/api/src/modules/tasks/tasks.feature.ts': '// hand-written\n' } });
  try {
    assert.deepEqual(run(root).created, [SPEC]);
    assert.equal(read(root, 'apps/api/src/modules/tasks/tasks.feature.ts'), '// hand-written\n');
    assert.throws(
      () => run(root),
      (e) => e instanceof GeneratorError && /already exists/.test(e.message),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('draft entries: refused on the standard tier without --draft; marked DRAFT with it; fine on lite', () => {
  const draft = entry(APPROVED.replace('status: approved', 'status: draft'), BULLETS);
  const standard = project({ spec: draft });
  const lite = project({ spec: draft, tier: 'lite' });
  try {
    assert.throws(() => run(standard), /draft.*--draft/s);
    run(standard, 'tasks.get', true);
    assert.match(read(standard, SPEC), /DRAFT/);
    run(lite);
    assert.doesNotMatch(read(lite, SPEC), /DRAFT/);
  } finally {
    rmSync(standard, { recursive: true, force: true });
    rmSync(lite, { recursive: true, force: true });
  }
});

test('refuses an incomplete entry, naming what is missing', () => {
  const cases = [
    [entry(APPROVED, BULLETS), 'tasks.list', /No APPLICATION\.md entry has id: tasks\.list.*write-spec/],
    [entry(APPROVED.replace('tests: apps', 'x: apps'), BULLETS), 'tasks.get', /tests/],
    [entry(APPROVED.replace(', response]', ']'), BULLETS), 'tasks.get', /response/],
    [entry(APPROVED.replace('edge-cases', 'edge-case'), BULLETS), 'tasks.get', /unknown boundary "edge-case"/],
    [entry(APPROVED, BULLETS.replace(/- \*\*Roles:\*\*.*\n/, '')), 'tasks.get', /Roles/],
    [entry(APPROVED.replace('approved_by: lead\n', ''), BULLETS), 'tasks.get', /approved_by/],
    [entry(APPROVED.replace('tasks.get.boundary', 'other.boundary'), BULLETS), 'tasks.get', /tests: must be/],
    [entry(APPROVED, BULLETS).replace('### GET /v1/tasks/{id}', '### Get a task'), 'tasks.get', /heading/],
  ];
  for (const [spec, id, message] of cases) {
    const root = project({ spec });
    try {
      assert.throws(
        () => run(root, id),
        (e) => e instanceof GeneratorError && message.test(e.message),
        String(message),
      );
      assert.equal(existsSync(join(root, 'apps')), false, 'nothing written');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test('lite tier: only data-owner and inputs are required', () => {
  const lite = APPROVED.replace('[data-owner, roles, inputs, edge-cases, response]', '[data-owner, inputs]');
  const root = project({ tier: 'lite', spec: entry(lite, BULLETS) });
  const standard = project({ spec: entry(lite, BULLETS) });
  try {
    run(root);
    assert.equal((read(root, SPEC).match(/it\.todo/g) ?? []).length, 2);
    assert.throws(() => run(standard), /roles/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(standard, { recursive: true, force: true });
  }
});

// ---- every kind of work gets a spec, not only APIs (decided 2026-12-16) ----

const kindEntry = ({ heading, id, kind, boundaries, tests, bullets }) => `## Tasks

### ${heading}

\`\`\`yaml
id: ${id}
kind: ${kind}
status: approved
boundaries: [${boundaries.join(', ')}]
spec_pr: https://example.invalid/pull/2
tests: ${tests}
approved_by: lead
approved_on: 2026-12-16
\`\`\`

Purpose: ${heading}.

${bullets.map(([label, text]) => `- **${label}:** ${text}`).join('\n')}
`;

const KINDS = [
  {
    heading: 'Page: Task list',
    id: 'tasks.list-page',
    kind: 'page',
    boundaries: ['access', 'data', 'states'],
    tests: 'apps/web/src/features/tasks/test/tasks.list-page.boundary.spec.tsx',
    bullets: [
      ['Access', 'signed-in users; others go to sign-in.'],
      ['Data', 'calls tasks.list; shows title and due date.'],
      ['States', 'loading, empty, error and forbidden each have a message.'],
    ],
  },
  {
    heading: 'Job: Close overdue tasks',
    id: 'tasks.close-overdue',
    kind: 'job',
    boundaries: ['trigger', 'caller', 'data-owner', 'runs-once', 'failure'],
    tests: 'apps/api/src/modules/tasks/test/tasks.close-overdue.boundary.spec.ts',
    bullets: [
      ['Trigger', 'every night at 02:00 UTC.'],
      ['Caller', 'the scheduler machine caller.'],
      ['Data owner', 'every tenant, one tenant per batch.'],
      ['Runs once', 'a closed task is skipped; two runs never overlap.'],
      ['Failure', 'retried 3 times, then an alert.'],
    ],
  },
  {
    heading: 'Data change: Fill empty task titles',
    id: 'tasks.fill-titles',
    kind: 'data-change',
    boundaries: ['scope', 'runs-once', 'rollback', 'timing', 'approval'],
    tests: 'apps/api/src/modules/tasks/test/tasks.fill-titles.boundary.spec.ts',
    bullets: [
      ['Scope', 'tasks with an empty title, about 2,000 rows.'],
      ['Runs once', 'only rows still empty are changed.'],
      ['Rollback', 'changed ids are saved first; a script restores them.'],
      ['Timing', 'batches of 500, no lock over 1 s.'],
      ['Approval', 'the pod lead runs it in production.'],
    ],
  },
  {
    heading: 'Integration: Calendar sync',
    id: 'tasks.calendar-sync',
    kind: 'integration',
    boundaries: ['caller', 'inputs', 'outputs', 'failure', 'runs-once'],
    tests: 'apps/api/src/modules/tasks/test/tasks.calendar-sync.boundary.spec.ts',
    bullets: [
      ['Caller', 'signed webhook in; our key from config out.'],
      ['Inputs', 'typed schema for the event fields we use.'],
      ['Outputs', 'title and due date only.'],
      ['Failure', '5 s timeout, 3 retries, then queued.'],
      ['Runs once', 'events are deduplicated by event id.'],
    ],
  },
];

test('every kind generates its pending, tagged tests in the right app; only a new API feature gets a skeleton', () => {
  for (const k of KINDS) {
    const root = project({ spec: kindEntry(k) });
    try {
      const result = run(root, k.id);
      assert.deepEqual(result.created, [k.tests], k.kind);
      const text = read(root, k.tests);
      for (const tag of k.boundaries) assert.match(text, new RegExp(`it\\.todo\\(['"]\\[${k.id}\\]\\[${tag}\\] `), tag);
      assert.match(text, new RegExp(`describe\\('${k.heading} \\(${k.id}\\)'`));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test('each kind has its own required boundaries and tags; an entry without kind is an API', () => {
  const job = KINDS[1];
  const cases = [
    [{ ...job, boundaries: job.boundaries.filter((t) => t !== 'runs-once') }, 'standard', /must include runs-once/],
    [{ ...job, boundaries: [...job.boundaries, 'response'] }, 'standard', /unknown boundary "response" for a job/],
    [{ ...job, kind: 'report' }, 'standard', /kind: must be one of api, page, job, data-change, integration/],
    [
      { ...KINDS[0], tests: 'apps/api/src/modules/tasks/test/tasks.list-page.boundary.spec.ts' },
      'standard',
      /tests: must be apps\/web/,
    ],
  ];
  for (const [k, tier, message] of cases) {
    const root = project({ tier, spec: kindEntry(k) });
    try {
      assert.throws(
        () => run(root, k.id),
        (e) => e instanceof GeneratorError && message.test(e.message),
        String(message),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  const lite = project({ tier: 'lite', spec: kindEntry({ ...job, boundaries: ['trigger', 'runs-once'] }) });
  try {
    run(lite, job.id);
    assert.equal((read(lite, job.tests).match(/it\.todo/g) ?? []).length, 2);
  } finally {
    rmSync(lite, { recursive: true, force: true });
  }
});

// ---- against the real template: generated code passes its lint and formatting; notes matches ----

const TEMPLATE = join(HERE, '..', '..', '..', 'templates', 'express-react');
const noInstall =
  !existsSync(join(TEMPLATE, 'node_modules', 'eslint')) && 'run `npm ci` in templates/express-react first';

test('generated files pass the template lint rules and Prettier', { skip: noInstall }, async () => {
  const { createRequire } = await import('node:module');
  const req = createRequire(join(TEMPLATE, 'package.json'));
  const { ESLint } = req('eslint');
  const loaded = await import(pathToFileURLString(req.resolve('prettier')));
  const prettier = loaded.check ? loaded : loaded.default;
  const options = JSON.parse(readFileSync(join(TEMPLATE, '.prettierrc'), 'utf8'));
  const root = project({ spec: entry(APPROVED, BULLETS) });
  try {
    const eslint = new ESLint({ cwd: TEMPLATE });
    for (const file of run(root).created) {
      const text = read(root, file);
      const [result] = await eslint.lintText(text, { filePath: join(TEMPLATE, file) });
      assert.deepEqual(
        result.messages.map((m) => `${m.ruleId}: ${m.message}`),
        [],
        file,
      );
      assert.ok(
        await prettier.check(text, { ...options, filepath: join(TEMPLATE, file) }),
        `${file} is not Prettier-formatted`,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the template notes entries generate one pending test per boundary, in the hand-built module shape', () => {
  const spec = readFileSync(join(TEMPLATE, 'APPLICATION.md'), 'utf8');
  for (const id of ['notes.list', 'notes.get', 'notes.create', 'notes.update', 'notes.delete', 'notes.list-page']) {
    const root = project({ spec });
    try {
      const result = run(root, id);
      const boundaries = findEntryFields(spec, id).boundaries;
      assert.equal(
        (
          read(
            root,
            result.created.find((f) => f.includes('/test/')),
          ).match(/it\.todo/g) ?? []
        ).length,
        boundaries.length,
        id,
      );
      for (const file of result.created.filter((f) => !f.includes('/test/'))) {
        assert.ok(existsSync(join(TEMPLATE, file)), `${file} exists in the hand-built notes module`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
