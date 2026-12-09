---
name: write-boundary-tests
description: Turn the generator's pending tagged boundary tests into real tests from the APPLICATION.md entry, confirm they fail before any code is written, and commit them with type test (the RED step of TDD).
---

# write-boundary-tests · The Red step

**Step:** Red. **Output:** real, failing tests in `<id>.boundary.spec.ts`, committed as `test:`.

## Do

1. Read the entry for `<id>` in `APPLICATION.md`, the generated test file, and the app-level tests in `test/app/` (so you don't repeat them).
2. For every pending test, write a real test that proves the boundary exactly as the entry states. Use the guide in `TDD.md` ("What each boundary test proves"):
   - Use the seeded users `test-user-a`, `test-user-b`, `test-admin` (tokens from the fake login service), never real accounts.
   - `data-owner`: user B tries user A's record via path, query **and** body IDs.
   - `roles`: each role in the entry, allowed and refused.
   - `db-schema`: hit PostgreSQL through the API or repository and assert the **database** rejects bad data.
   - `auth`, `limits`, `errors`, `abuse`: only when the entry lists them (the operation differs from the app default). Test the difference, not the app default again.
3. Keep the `[<id>][<boundary>]` prefix on every test name. Add more tests per boundary where the entry lists several cases.
4. Remove every `it.todo`, `.skip`, `.only`.
5. Run the tests (`npm test -- <id>`, needs `docker compose up`). **They must fail** because the feature isn't implemented. If any passes, check whether it tests the right thing.
6. Ask the developer to commit the failing tests **before any implementation**, for example: `test(<feature>): add failing boundary tests for <METHOD> <path>`. Note the commit SHA; `pr-description` puts it in the PR.

## Don't

- Don't write implementation code in this step.
- Don't weaken a test to match expected behaviour; the entry is the source of truth.
- Don't re-test app defaults (login required, global limits, error format, not found = not yours) per operation.

## Finish with

A table: boundary → number of tests → status (all should be failing), the `test:` commit SHA if made, and the next step: implement until green.
