# testing.md · Test format and rules

The *why* and the flow are in `guidelines/TDD.md`. This file fixes the format.

## Kinds of tests

| Kind | Where | Runs against | Runs in | Purpose |
|---|---|---|---|---|
| App-level boundary tests | `test/app/*.spec.ts` | The running app over HTTP + PostgreSQL + fake login service | `npm test`, `npm run verify` | Prove the app defaults once: login required unless public, global limits, error format, "not found" = "not yours" |
| Entry boundary tests | `apps/api/src/modules/<feature>/test/<id>.boundary.spec.ts` (APIs, jobs, data changes, integrations) | Same as above | `npm test`, `npm run verify` | Prove the boundaries in its `APPLICATION.md` entry |
| Page boundary tests | `apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx` | jsdom, the API mocked at the fetch boundary | `npm test`, `npm run verify` | Prove the boundaries in the page's entry |
| Smoke tests | `test/smoke/*.spec.ts` | The running app | `npm test`, `npm run verify` | The whole request chain works end to end (no tags) |
| Unit tests | `src/modules/<feature>/test/*.spec.ts` (not `*.boundary.spec.ts`), `src/core/**/test/*.spec.ts` | In-process, no Docker | `npm run test:unit`, `pre-push`, `npm test`, `npm run verify` | Business rules, core helpers, secure defaults |

## Boundary test format

```ts
// test/app/auth.spec.ts
describe('[app] login required', () => {
  it('[app][auth] rejects every non-public route without a token with 401', async () => { … });
});

// src/modules/notes/test/notes.get.boundary.spec.ts
describe('[notes.get] GET /v1/notes/{id}', () => {
  it('[notes.get][data-owner] returns 404 for another user\'s note', async () => { … });
  it('[notes.get][inputs] rejects a malformed id with 400', async () => { … });
  it('[notes.get][db-schema] …', async () => { … });
});
```

- One file per spec id. The `describe` names the id and the operation, page, job, data change or integration.
- Every test name starts with `[<spec id>][<boundary>]`, or `[app][<boundary>]` in `apps/api/test/app/`. The boundary tag is one of the entry kind's tags (`guidelines/APPLICATION-MD.md`). In `apps/api`: `auth`, `data-owner`, `roles`, `inputs`, `limits`, `edge-cases`, `abuse`, `errors`, `response`, `db-schema`, `integrations`, `uploads`, `audit`, `pii`, and for jobs, data changes and integrations `trigger`, `caller`, `runs-once`, `failure`, `scope`, `rollback`, `timing`, `approval`, `outputs`. In `apps/web` (pages): `access`, `data`, `inputs`, `states`, `edge-cases`, `storage`, `pii`.
- App-level tags are `auth`, `limits`, `errors`, `abuse`. An operation uses these tags only where it differs from the app default.
- **Lint enforces the names** (decided 2026-12-09): in `apps/api/test/app/**/*.spec.ts` every `it`/`test` starts with `[app][auth|limits|errors|abuse] `; in `apps/api/**/*.boundary.spec.ts` with `[<feature>.<name>][<api tag>] ` and in `apps/web/**/*.boundary.spec.tsx` with `[<feature>.<name>][<page tag>] ` (pages, decided 2026-12-16). Unit and smoke tests are free-form. A helper whose name starts with `expect` counts as an assertion.
- Every boundary listed in the entry's `boundaries` has at least one test.
- The app-level route-table test (`apps/api/test/app/auth.spec.ts`) lists every route from the running app and calls each non-public one without a token (401 expected). It also holds `PUBLIC_ROUTES`, the explicit list of public routes (`public: '<reason>'`): adding one fails the test until it is listed, so every new public route is a visible change in the PR (decided 2026-12-09).
- Test-only features that stand in for real ones (`probeFeature`, `thingsFeature`, `billingFeature` with a signed webhook) live in `apps/api/test/setup/probe.ts`; they are never imported by `src/`.
- Callers are the seeded users `test-user-a`, `test-user-b`, `test-admin` (tokens from the fake login service).
- Each test sets up its own data and does not depend on test order.

## Commands

| Command | Runs | Needs Docker | When |
|---|---|---|---|
| `npm run test:unit` | Unit tests only | no | Every push (`pre-push`), and while coding |
| `npm test` | All tests | yes (`docker compose up`) | While coding |
| `npm run verify` | All tests with coverage ≥ 80%, dependency audit, licence check | yes | Before opening a PR |

## Rules enforced by tooling

| Rule | Tool |
|---|---|
| Coverage ≥ 80% lines, branches, functions (whole project, all tests) | The test runner's coverage threshold in `npm run verify` (template default: Vitest `coverage.thresholds`) |
| No `.skip`, `.only`, `xit`, `fit`, `xdescribe`, `fdescribe` | ESLint plugin for the test runner (template default: `@vitest/eslint-plugin`), in `pre-commit` and `pre-push` |
| No `it.todo` / `test.todo` left | `check:todo` in `npm run verify` (lint allows them while the Red step is in progress) |
| `db-schema` tests use PostgreSQL from docker-compose | Test setup refuses to start without `DATABASE_URL` pointing at it |
| Unit tests pass before push | Lefthook `pre-push` (target ≤ 60 s) |
| All tests pass before the PR | `npm run verify`; result in the PR description |

The generator writes pending (`it.todo`) tests on purpose; `write-boundary-tests` replaces them during the Red step. `npm run verify` fails on any that remain.

## Reports

`npm run verify` writes coverage to `reports/coverage/` (git-ignored). No other report format is required.
