// new-module generator (harness/commands/new-module.md):  npm run gen -- <spec id> [--draft]
// Reads the APPLICATION.md entry and writes, without overwriting anything:
//   - for a new API feature: apps/api/src/modules/<feature>/<feature>.feature.ts and .schemas.ts;
//   - the entry's boundary test file: one pending (it.todo), tagged test per boundary in the entry,
//     worded from the entry. write-boundary-tests turns them into real tests.
// Every kind of work has a spec (decided 2026-12-16): api, page, job, data-change, integration. A page's
// tests live in apps/web, every other kind's in apps/api. An entry without `kind:` is an API.
// Refuses, naming the problem, an entry that is missing a field or a boundary line, and a draft entry
// in a standard-tier project unless --draft is given (the output is then marked DRAFT).
// The code templates in generator/templates/ belong to the project: edit them if you change libraries.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export class GeneratorError extends Error {}

// The "- **Label:**" line that describes each boundary tag (guidelines/APPLICATION-MD.md).
const LABEL = {
  auth: 'Callers',
  limits: 'Limits',
  errors: 'Errors',
  abuse: 'Abuse',
  'data-owner': 'Data owner',
  roles: 'Roles',
  inputs: 'Inputs',
  'edge-cases': 'Edge cases',
  response: 'Response',
  'db-schema': 'Database',
  integrations: 'Integrations',
  uploads: 'Uploads',
  audit: 'Audit',
  pii: 'Personal data',
  access: 'Access',
  data: 'Data',
  states: 'States',
  storage: 'Storage',
  trigger: 'Trigger',
  caller: 'Caller',
  'runs-once': 'Runs once',
  failure: 'Failure',
  scope: 'Scope',
  rollback: 'Rollback',
  timing: 'Timing',
  approval: 'Approval',
  outputs: 'Outputs',
};
// Per kind: the tags it may use, and those required on each tier.
export const KINDS = {
  api: {
    tags: [
      'auth',
      'limits',
      'errors',
      'abuse',
      'data-owner',
      'roles',
      'inputs',
      'edge-cases',
      'response',
      'db-schema',
      'integrations',
      'uploads',
      'audit',
      'pii',
    ],
    standard: ['data-owner', 'roles', 'inputs', 'edge-cases', 'response'],
    lite: ['data-owner', 'inputs'],
  },
  page: {
    tags: ['access', 'data', 'inputs', 'states', 'edge-cases', 'storage', 'pii'],
    standard: ['access', 'data', 'states'],
    lite: ['access', 'data'],
  },
  job: {
    tags: ['trigger', 'caller', 'data-owner', 'runs-once', 'failure', 'limits', 'audit', 'pii'],
    standard: ['trigger', 'caller', 'data-owner', 'runs-once', 'failure'],
    lite: ['trigger', 'runs-once'],
  },
  'data-change': {
    tags: ['scope', 'runs-once', 'rollback', 'timing', 'approval', 'audit', 'pii'],
    standard: ['scope', 'runs-once', 'rollback', 'timing', 'approval'],
    lite: ['scope', 'rollback'],
  },
  integration: {
    tags: ['caller', 'inputs', 'outputs', 'failure', 'runs-once', 'limits', 'pii'],
    standard: ['caller', 'inputs', 'outputs', 'failure', 'runs-once'],
    lite: ['caller', 'inputs'],
  },
};
const SPEC_ID = /^([a-z][a-z0-9-]*)\.([a-z][a-z0-9-]*)$/;
const HEADING = /^###\s+(GET|POST|PUT|PATCH|DELETE)\s+(\/v1\/\S*)\s*$/;

function parseYaml(lines) {
  const fields = {};
  for (const line of lines) {
    const match = /^([a-z_]+):\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    fields[key] = raw.startsWith('[')
      ? raw
          .replace(/^\[|\]$/g, '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : raw;
  }
  return fields;
}

/** The entry with this id: its yaml fields, its ### heading and its "- **Label:** text" lines. */
export function findEntry(markdown, id) {
  const lines = markdown.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() !== '```yaml') continue;
    const end = lines.indexOf('```', i + 1);
    const fields = parseYaml(lines.slice(i + 1, end));
    if (fields.id !== id) continue;
    const heading = lines
      .slice(0, i)
      .reverse()
      .find((l) => l.startsWith('#'));
    const after = lines.slice(end + 1);
    const stop = after.findIndex((l) => l.startsWith('#'));
    const bullets = {};
    for (const line of stop === -1 ? after : after.slice(0, stop)) {
      const b = /^- \*\*([^*]+?):\*\*\s*(.*)$/.exec(line);
      if (b) bullets[b[1].trim()] = b[2].trim();
    }
    return { fields, heading, bullets };
  }
  throw new GeneratorError(`No APPLICATION.md entry has id: ${id}. Draft it first with write-spec.`);
}

function bulletFor(bullets, tag) {
  const label = LABEL[tag].toLowerCase();
  const key = Object.keys(bullets).find((k) =>
    k
      .toLowerCase()
      .split('/')
      .some((part) => part.trim().startsWith(label)),
  );
  return key === undefined ? undefined : bullets[key];
}

/** Where an entry's boundary tests live: a page's in the web app, every other kind's in the API. */
export const testsPath = (kind, feature, id) =>
  kind === 'page'
    ? `apps/web/src/features/${feature}/test/${id}.boundary.spec.tsx`
    : `apps/api/src/modules/${feature}/test/${id}.boundary.spec.ts`;

/** The heading: "<METHOD> /v1/<path>" for an API, "<Kind>: <name>" for the other kinds. */
function checkHeading(kind, heading, problems) {
  if (kind === 'api') {
    const route = HEADING.exec(heading ?? '');
    if (!route) problems.push('the ### heading must be "<METHOD> /v1/<path>"');
    return route ? `${route[1]} ${route[2].replace(/\{([^}]+)\}/g, ':$1')}` : '';
  }
  const title = /^###\s+(.+?)\s*$/.exec(heading ?? '')?.[1];
  if (!title) problems.push('the ### heading must name the work, e.g. "Page: Task list"');
  return title ?? '';
}

function checkBoundaries(kind, boundaries, { tier, bullets }, problems) {
  const rules = KINDS[kind];
  for (const tag of boundaries)
    if (!rules.tags.includes(tag))
      problems.push(`unknown boundary "${tag}" for a${kind === 'api' || kind === 'integration' ? 'n' : ''} ${kind}`);
  for (const tag of rules[tier] ?? rules.standard) {
    if (!boundaries.includes(tag)) problems.push(`boundaries: must include ${tag} (tier ${tier})`);
  }
  for (const tag of boundaries.filter((t) => rules.tags.includes(t))) {
    if (!bulletFor(bullets, tag)) problems.push(`boundary ${tag} needs a "- **${LABEL[tag]}:**" line`);
  }
}

function checkEntry({ fields, heading, bullets }, { id, tier, draft }) {
  const problems = [];
  const [, feature] = SPEC_ID.exec(id) ?? [];
  if (!feature) problems.push(`id: "${id}" is not a spec id like notes.get`);
  const kind = fields.kind ?? 'api';
  if (!KINDS[kind]) {
    problems.push(`kind: must be one of ${Object.keys(KINDS).join(', ')}, not "${kind}"`);
    throw new GeneratorError(`APPLICATION.md entry ${id} cannot be generated:\n  - ${problems.join('\n  - ')}`);
  }
  const title = checkHeading(kind, heading, problems);
  for (const key of ['status', 'boundaries', 'tests']) if (!fields[key]) problems.push(`${key}: is missing`);
  const boundaries = Array.isArray(fields.boundaries) ? fields.boundaries : [];
  checkBoundaries(kind, boundaries, { tier, bullets }, problems);
  const expected = testsPath(kind, feature, id);
  if (fields.tests && fields.tests !== expected) problems.push(`tests: must be ${expected}`);
  if (fields.status === 'approved') {
    for (const key of ['spec_pr', 'approved_by', 'approved_on']) if (!fields[key]) problems.push(`${key}: is missing`);
  } else if (fields.status === 'draft') {
    if (tier !== 'lite' && !draft) problems.push('status is draft: open the spec PR, then run with --draft');
  } else if (fields.status) problems.push(`status: must be draft or approved, not "${fields.status}"`);
  if (problems.length > 0)
    throw new GeneratorError(`APPLICATION.md entry ${id} cannot be generated:\n  - ${problems.join('\n  - ')}`);
  return {
    feature,
    kind,
    title,
    testsPath: expected,
    boundaries,
    isDraft: fields.status === 'draft' && tier !== 'lite',
  };
}

/** A TypeScript string literal Prettier leaves alone: single quotes unless the text has one. */
function literal(text) {
  const clean = text.replace(/\\/g, '\\\\');
  return clean.includes("'") && !clean.includes('"') ? `"${clean}"` : `'${clean.replace(/'/g, "\\'")}'`;
}

function testFile(id, op, bullets) {
  const banner = op.isDraft
    ? '// DRAFT: the APPLICATION.md entry is not approved yet; this code must not merge before it is.\n'
    : '';
  const todos = op.boundaries.map((tag) => `  it.todo(${literal(`[${id}][${tag}] ${bulletFor(bullets, tag)}`)});`);
  return `${banner}// Boundary tests for ${id} (${op.title}), generated from its APPLICATION.md entry.
// write-boundary-tests turns each pending test into a real test that fails first (TDD.md).

import { describe, it } from 'vitest';

describe(${literal(`${op.title} (${id})`)}, () => {
${todos.join('\n')}
});
`;
}

const camel = (name) => name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const pascal = (name) => camel(name).replace(/^./, (c) => c.toUpperCase());

function fromTemplate(templates, name, feature) {
  return readFileSync(join(templates, name), 'utf8')
    .replace(/__featureCamel__/g, camel(feature))
    .replace(/__FeaturePascal__/g, pascal(feature))
    .replace(/__feature__/g, feature);
}

export function generate({ root, id, draft = false, templates = join(root, 'generator', 'templates') }) {
  const tier = /^tier:\s*([a-z]+)/m.exec(readFileSync(join(root, '.metayb.yml'), 'utf8'))?.[1] ?? 'standard';
  const entry = findEntry(readFileSync(join(root, 'APPLICATION.md'), 'utf8'), id);
  const op = checkEntry(entry, { id, tier, draft });
  const moduleDir = `apps/api/src/modules/${op.feature}`;
  const specPath = op.testsPath;
  if (existsSync(join(root, specPath))) throw new GeneratorError(`${specPath} already exists; nothing was changed.`);
  const files = { [specPath]: testFile(id, op, entry.bullets) };
  const isNew = op.kind === 'api' && !existsSync(join(root, moduleDir, `${op.feature}.feature.ts`));
  if (isNew) {
    files[`${moduleDir}/${op.feature}.feature.ts`] = fromTemplate(templates, 'feature.ts.tmpl', op.feature);
    files[`${moduleDir}/${op.feature}.schemas.ts`] = fromTemplate(templates, 'schemas.ts.tmpl', op.feature);
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const next = [`write-boundary-tests ${id}: turn the ${op.boundaries.length} pending tests into failing tests.`];
  if (isNew) next.unshift(`Add ${camel(op.feature)}Feature to FEATURES in apps/api/src/app.ts.`);
  return { created: Object.keys(files), next, draft: op.isDraft };
}

function main() {
  const args = process.argv.slice(2);
  const id = args.find((a) => !a.startsWith('--'));
  if (!id) {
    console.error('Usage: npm run gen -- <spec id> [--draft]   e.g. npm run gen -- notes.get');
    process.exit(2);
  }
  try {
    const result = generate({ root: process.cwd(), id, draft: args.includes('--draft') });
    console.log(
      `new-module: ${result.draft ? 'DRAFT ' : ''}${id}\n  created:\n    ${result.created.join('\n    ')}\n  next:\n    ${result.next.join('\n    ')}`,
    );
  } catch (error) {
    if (!(error instanceof GeneratorError)) throw error;
    console.error(`new-module: ${error.message}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
