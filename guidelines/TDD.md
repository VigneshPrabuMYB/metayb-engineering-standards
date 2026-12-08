# TDD.md · Test-first development

Every API is built test-first. The tests come from the approved `APPLICATION.md` entry, fail first, and define "done" before any code exists.

## The flow

```
 SPECIFY ─▶ APPROVE ─▶ GENERATE ─▶ RED ─▶ GREEN ─▶ REFACTOR
 entry      spec PR    module +    real    code     clean up,
 drafted    merged     pending     failing until    tests stay
                       tagged      tests   green    green
                       tests
```

| Step | Who / command | Result |
|---|---|---|
| Specify | Developer, `write-api-spec` | Entry with `status: draft` |
| Approve | Pod lead, on the spec PR | Entry `status: approved` |
| Generate | `new-module` (runs the generator) | Module in the standard shape + one pending test per boundary |
| Red | `write-boundary-tests` | Every pending test becomes a real test; all fail. Commit with type `test:` |
| Green | Developer + AI tool | Implement until all tests pass |
| Refactor | Developer | Clean up; tests stay green; `sync-spec` shows no drift |

Draft mode (spec PR still open) allows Generate → Green to start early; the code PR still cannot merge before the spec PR. See `APPLICATION-MD.md`.

## Test naming and tags

Every boundary test name starts with the API id and the boundary tag:

```ts
it('[notes.get][data-owner] returns 404 for another user\'s note', async () => { … });
it('[notes.get][inputs] rejects a malformed id with 400', async () => { … });
it('[notes.create][db-schema] rejects a title over 200 characters at the database', async () => { … });
```

The tags let people and the review commands see at a glance which boundaries are covered.

## What each boundary test proves

| Tag | Typical tests |
|---|---|
| `auth` | No token → 401; expired/invalid token → 401; public routes really public |
| `data-owner` | User B cannot read/change user A's record via path, query or body ID |
| `roles` | Each action allowed only for its roles; others → 403 (or 404 where "not yours" applies) |
| `inputs` | Wrong types, ranges, lengths, formats → 400; unknown/read-only fields rejected |
| `limits` | Rate limit → 429; oversized body rejected; paging capped |
| `edge-cases` | Empty, missing, duplicate, not found, repeated and concurrent requests behave as specified |
| `abuse` | "Not found" and "not yours" responses identical |
| `errors` | Status codes and generic messages; error ID present; no internals |
| `response` | Only allowed fields returned; withheld fields absent |
| `db-schema` | Constraints rejected **by the database** (not mocks): length, required, unique, foreign keys |
| `integrations` | Timeouts, retries, failure behaviour, only allowlisted URLs called |
| `uploads` | Type and size limits; download access checked |
| `audit` | Audited actions write the expected record |
| `pii` | Personal fields masked in responses and logs as specified |

## Rules

- Every boundary in the entry has at least one real test. No skipped, focused (`.only`) or todo tests remain after the Red step; lint fails otherwise.
- Tests use the seeded test users (`test-user-a`, `test-user-b`, `test-admin`) from the local fake login service, never real accounts.
- `db-schema` tests run against PostgreSQL from docker-compose, never an in-memory substitute.
- Coverage stays ≥ 80% (lines, branches, functions) for the whole project.
- Never change a test to make code pass unless the spec changed in an approved spec PR.

## Evidence that tests came first

- The first commit for a new API has type `test:` and contains failing tests.
- The pod lead checks this at sign-off (`vapt-check` reports it).
