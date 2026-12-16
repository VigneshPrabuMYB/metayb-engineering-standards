---
name: write-boundary-tests
description: Turn the generator's pending tagged boundary tests into real tests from the APPLICATION.md entry, confirm they fail before any code is written, and commit them with type test (the RED step of TDD).
---

# write-boundary-tests · The Red step

**Step:** Red. **Output:** real, failing tests in the entry's boundary test file (its `tests:` path), committed as `test:`. Works for every kind of entry: API, page, job, data change, integration.

## Do

1. Read the entry for `<id>` in `APPLICATION.md`, its kind and boundaries (`.metayb/spec-format.md`), the test file at its `tests:` path, and for an API the app-level tests in `test/app/` (so you don't repeat them). In an existing project with no generated file, create the file at the entry's `tests:` path with one test per boundary, in the project's own test framework.
2. For every pending test, write a real test that proves the boundary exactly as the entry states. Use the guide in `TDD.md` ("What each boundary test proves"):
   - Use the seeded users `test-user-a`, `test-user-b`, `test-admin` (tokens from the fake login service), never real accounts.
   - `data-owner`: user B tries user A's record via path, query **and** body IDs.
   - `roles`: each role in the entry, allowed and refused.
   - `db-schema`: hit PostgreSQL through the API or repository and assert the **database** rejects bad data.
   - `auth`, `limits`, `errors`, `abuse`: only when the entry lists them (the operation differs from the app default). Test the difference, not the app default again.
   - **page** (component tests, the API mocked at the fetch boundary): `access` a user without the right is sent away and the page never calls the API for them; `data` only the listed fields are shown, the withheld ones never reach the screen; `states` each of loading, empty, error, not found and forbidden shows its message; `storage` nothing sensitive is written to `localStorage`, `sessionStorage`, the URL or the console.
   - **job:** `trigger` it runs on its schedule or event and refuses an unauthorised manual start; `caller` it runs as its machine identity; `runs-once` running it twice changes nothing more and two runs never overlap; `failure` a failing step is retried as stated and a half-finished run resumes or is undone.
   - **data-change:** against PostgreSQL with seeded rows: `scope` only the stated rows change; `runs-once` a second run changes nothing; `rollback` the undo step restores the saved state; `timing` it works in the stated batch size.
   - **integration:** `caller` a request without a valid signature or key is refused, and our outgoing call carries the credential from config; `inputs` a payload with a wrong or missing field is refused; `outputs` only the stated fields are sent; `failure` a timeout or a partner error is handled as stated; `runs-once` a repeated event is processed once.
3. Keep the `[<id>][<boundary>]` prefix on every test name. Add more tests per boundary where the entry lists several cases.
4. Remove every `it.todo`, `.skip`, `.only`.
5. Run the tests (`npm test -- <id>`, needs `docker compose up`). **They must fail** because the feature isn't implemented. If any passes, check whether it tests the right thing.
6. Ask the developer to commit the failing tests **before any implementation**, for example: `test(<feature>): add failing boundary tests for <id>`. Note the commit SHA; `pr-description` puts it in the PR.

## Don't

- Don't write implementation code in this step.
- Don't weaken a test to match expected behaviour; the entry is the source of truth.
- Don't re-test app defaults (login required, global limits, error format, not found = not yours) per API operation.

## Finish with

A table: boundary → number of tests → status (all should be failing), the `test:` commit SHA if made, and the next step: implement until green.
