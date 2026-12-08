# testing.md · Test format and rules

The *why* and the flow are in `guidelines/TDD.md`. This file fixes the format.

## Kinds of tests

| Kind | Where | Runs against | Purpose |
|---|---|---|---|
| Boundary tests | `src/modules/<feature>/test/<feature>.<action>.boundary.spec.ts` | The running Nest app over HTTP + PostgreSQL + fake login service | Prove every boundary in the `APPLICATION.md` entry |
| Unit tests | `src/modules/<feature>/test/*.spec.ts`, `src/core/**/test/*.spec.ts` | In-process | Business rules, core helpers, secure defaults |

## Boundary test format

```ts
describe('[notes.get] GET /v1/notes/{id}', () => {
  it('[notes.get][auth] rejects a request without a token with 401', async () => { … });
  it('[notes.get][data-owner] returns 404 for another user\'s note', async () => { … });
  it('[notes.get][db-schema] …', async () => { … });
});
```

- One file per API id. The `describe` names the id and the operation.
- Every test name starts with `[<api id>][<boundary>]`. The boundary tag is one of: `auth`, `data-owner`, `roles`, `inputs`, `limits`, `edge-cases`, `abuse`, `errors`, `response`, `db-schema`, `integrations`, `uploads`, `audit`, `pii`.
- Every boundary listed in the entry's `boundaries` has at least one test.
- Callers are the seeded users `test-user-a`, `test-user-b`, `test-admin` (tokens from the fake login service).
- Each test sets up its own data and does not depend on test order.

## Rules enforced by tooling

| Rule | Tool |
|---|---|
| Coverage ≥ 80% lines, branches, functions (whole project) | Jest `coverageThreshold` in `npm test` |
| No `.skip`, `.only`, `.todo`, `xit`, `fit` once the Red step is done | ESLint (jest plugin) |
| `db-schema` tests use PostgreSQL from docker-compose | Test setup refuses to start without `DATABASE_URL` pointing at it |
| Tests pass before push | Lefthook `pre-push` |

The generator writes pending (`it.todo`) tests on purpose; `write-boundary-tests` replaces them during the Red step. Lint fails on any that remain.

## Reports

`npm test` writes coverage to `reports/coverage/` (git-ignored). No other report format is required.
