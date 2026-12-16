# TDD.md · Test-first development

Every piece of work is built test-first: each API operation, page, job, data change and integration. The tests come from the approved `APPLICATION.md` entry, fail first, and define "done" before any code exists.

## The flow

```
 SPECIFY ─▶ APPROVE ─▶ GENERATE ─▶ RED ─▶ GREEN ─▶ REFACTOR
 entries    one spec   module +    real    code     clean up,
 drafted    PR per     pending     failing until    tests stay
            feature    tagged      tests,  green    green
                       tests       test:
                                   commit
```

| Step | Who / command | Result |
|---|---|---|
| Specify | Developer, `write-spec` | The feature's entries with `status: draft`, one per piece of work |
| Approve | Pod lead, on the feature's spec PR | Entries `status: approved` |
| Generate | `new-module` (runs the generator) | One pending test per boundary in the entry, plus the module for a new API feature |
| Red | `write-boundary-tests` | Every pending test becomes a real test; all fail. Committed with type `test:` before any code |
| Green | Developer + AI tool | Implement until all tests pass |
| Refactor | Developer | Clean up; tests stay green; `pre-pr-review spec` shows no drift |

Draft mode (spec PR still open) allows Generate → Green to start early; the code PR still cannot merge before the spec PR. **Lite tier:** the entries may be in the code PR, so there is no separate Approve step. See `APPLICATION-MD.md`.

## Two levels of boundary tests

Some behaviour is the same for every route. It is proved **once, at app level**, not again in every operation.

| Level | Where | Tags | Proves |
|---|---|---|---|
| App | `test/app/*.spec.ts` | `[app][auth]`, `[app][limits]`, `[app][errors]`, `[app][abuse]` | Every route requires login unless marked public (a route-table test lists every route); global rate and body limits; the error format; "not found" and "not yours" give identical responses |
| Entry | `apps/api/src/modules/<feature>/test/<id>.boundary.spec.ts`; a page's in `apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx` | `[<id>][<boundary>]` | What is specific to this entry (below) |

Per API operation:

- **Always:** `data-owner`, `roles`, `inputs`, `edge-cases`, `response`.
- **Only when the operation differs from the app default:** `auth` (e.g. a public route), `limits` (its own limit, e.g. login), `errors` (its own error), `abuse` (e.g. login brute force).
- **When relevant:** `db-schema`, `integrations`, `uploads`, `audit`, `pii`.
- **Lite tier:** only `data-owner` and `inputs` are required; the rest are recommended. App-level tests are required in both tiers.

The app-level tests ship with the template and grow only when an app default changes.

Pages, jobs, data changes and integrations have their own tags (required ones per kind in `APPLICATION-MD.md`):

- **Page:** `access`, `data`, `states`; when relevant `inputs`, `edge-cases`, `storage`, `pii`. Component tests with the API mocked at the fetch boundary.
- **Job:** `trigger`, `caller`, `data-owner`, `runs-once`, `failure`; when relevant `limits`, `audit`, `pii`.
- **Data change:** `scope`, `runs-once`, `rollback`, `timing`, `approval`; when relevant `audit`, `pii`. Run against PostgreSQL with seeded rows.
- **Integration:** `caller`, `inputs`, `outputs`, `failure`, `runs-once`; when relevant `limits`, `pii`. The partner is faked at the HTTP boundary.

## Test naming and tags

Every boundary test name starts with the spec id (or `app`) and the boundary tag:

```ts
it('[app][auth] rejects every non-public route without a token with 401', async () => { … });
it('[notes.get][data-owner] returns 404 for another user\'s note', async () => { … });
it('[notes.get][inputs] rejects a malformed id with 400', async () => { … });
it('[notes.create][db-schema] rejects a title over 200 characters at the database', async () => { … });
it('[notes.list-page][states] shows "No notes yet." when the list is empty', async () => { … });
it('[notes.purge-deleted][runs-once] a second run the same day removes nothing', async () => { … });
```

The tags let people and `pre-pr-review` see at a glance which boundaries are covered.

## What each boundary test proves

| Tag | Typical tests |
|---|---|
| `auth` | App: no token → 401 on every non-public route; expired/invalid token → 401. Operation: only for a public route (really public, returns only public data) |
| `data-owner` | User B cannot read/change user A's record via path, query or body ID |
| `roles` | Each action allowed only for its roles; others → 403 (or 404 where "not yours" applies) |
| `inputs` | Wrong types, ranges, lengths, formats → 400; unknown/read-only fields rejected |
| `limits` | App: global rate limit → 429; oversized body rejected. Operation: its own limit; paging capped |
| `edge-cases` | Empty, missing, duplicate, not found, repeated and concurrent requests behave as specified |
| `abuse` | App: "not found" and "not yours" identical. Operation: e.g. brute-force lockout on login |
| `errors` | App: status codes, generic messages, error ID present, no internals. Operation: its own error codes |
| `response` | Only allowed fields returned; withheld fields absent |
| `db-schema` | Constraints rejected **by the database** (not mocks): length, required, unique, foreign keys |
| `integrations` | Timeouts, retries, failure behaviour, only allowlisted URLs called |
| `uploads` | Type and size limits; download access checked |
| `audit` | Audited actions write the expected record |
| `pii` | Personal fields masked on screen, in responses and logs as specified |
| `access` | Page: a user without the right is sent away and the page never calls the API for them |
| `data` | Page: only the listed fields are shown; withheld fields never reach the screen |
| `states` | Page: loading, empty, error, not found and forbidden each show their message |
| `storage` | Page: nothing sensitive in `localStorage`, `sessionStorage`, the URL or the console |
| `trigger` | Job: runs on its schedule or event; an unauthorised manual start is refused |
| `caller` | Job: runs as its machine identity. Integration: a request without a valid signature or key is refused; our call carries the credential from config |
| `runs-once` | Running twice, overlapping runs or a repeated event change nothing more |
| `failure` | Timeouts and errors are retried or reported as stated; a half-finished run resumes or is undone |
| `scope` | Data change: only the stated rows change |
| `rollback` | Data change: the undo step restores the saved state |
| `timing` | Data change: works in the stated batch size |
| `approval` | Data change: refuses to run in production without the stated confirmation |
| `outputs` | Integration: only the stated fields are sent |

## Rules

- Every boundary in the entry's `boundaries` has at least one real test. No skipped, focused (`.only`) or todo tests remain after the Red step: lint fails on skipped and focused tests, `npm run verify` on todo tests.
- Tests use the seeded test users (`test-user-a`, `test-user-b`, `test-admin`) from the local fake login service, never real accounts.
- `db-schema` tests run against PostgreSQL from docker-compose, never an in-memory substitute.
- Coverage stays ≥ 80% (lines, branches, functions) for the whole project, checked by `npm run verify`.
- Never change a test to make code pass unless the spec changed in an approved spec PR.

## Evidence that tests came first

- The failing tests for a new API are committed with type `test:` before any implementation commit.
- `pr-description` writes the spec PR link and that `test:` commit's SHA into the PR body, so the evidence survives a squash merge.
- Before merging, the pod lead checks the PR's commit list: the `test:` commit comes before the code. `pre-pr-review` (VAPT section) also reports it.
