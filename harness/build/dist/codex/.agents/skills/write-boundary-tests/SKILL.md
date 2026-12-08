---
name: write-boundary-tests
description: Turn the generator's pending tagged boundary tests into real tests from the APPLICATION.md entry, and confirm they fail before any code is written (the RED step of TDD).
---

# write-boundary-tests · The Red step

**Step:** Red. **Output:** real, failing tests in `<id>.boundary.spec.ts`.

## Do

1. Read the entry for `<id>` in `APPLICATION.md` and the generated test file.
2. For every pending test, write a real test that proves the boundary exactly as the entry states. Use the guide in `TDD.md` ("What each boundary test proves"):
   - Use the seeded users `test-user-a`, `test-user-b`, `test-admin` (tokens from the fake login service), never real accounts.
   - `data-owner`: user B tries user A's record via path, query **and** body IDs.
   - `abuse`: assert "not yours" and "not found" responses are identical.
   - `db-schema`: hit PostgreSQL through the API or repository and assert the **database** rejects bad data.
   - `errors`: assert status, `code`, generic message, `errorId`, and no internal detail.
3. Keep the `[<id>][<boundary>]` prefix on every test name. Add more tests per boundary where the entry lists several cases.
4. Remove every `it.todo`, `.skip`, `.only`.
5. Run the tests (`npm test -- <id>`). **They must fail** because the feature isn't implemented. If any passes, check whether it tests the right thing.
6. Suggest a commit: `test(<feature>): add failing boundary tests for <METHOD> <path>`.

## Don't

- Don't write implementation code in this step.
- Don't weaken a test to match expected behaviour; the entry is the source of truth.

## Finish with

A table: boundary → number of tests → status (all should be failing), and the next step: implement until green.
