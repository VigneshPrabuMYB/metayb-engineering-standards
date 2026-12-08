---
name: standards-check
description: Self-review the current branch against the Metayb coding and structure standards and report pass or fail per rule with exact file and line. Writes reports/review/standards-check.md. Use before opening a PR and at pod-lead sign-off.
---

# standards-check · Coding standards review

**Step:** Self-review. **Output:** `reports/review/standards-check.md`.

## Do

1. Get the diff against the base branch: `git diff <base>...HEAD` (base is usually `dev` or `main`).
2. Run the project's commands from `.metayb.yml` and record the result: `lint`, `arch`, `test`.
3. Check every changed file against `AGENTS.md`, `REVIEW.md` and the standards:
   - **Structure:** module created by the generator, standard parts present; correct folder for each concern
   - **Core use:** core imported only via `src/core/index.ts`; no re-implemented auth, config, logging, errors, db, http, validation, headers/cookies
   - **No cross-feature imports**; `shared/` stays pure
   - **Limits:** functions ≤ 60 lines, files ≤ 300, complexity ≤ 10
   - **Naming** per `naming.md`
   - **Errors:** typed errors, none swallowed
   - **Logging:** core logger only, nothing sensitive
   - **Tests:** every changed API has its boundary tests; none skipped
   - **Git:** branch name and commit messages meaningful and in format
   - **Dependencies:** new ones pinned and justified
   - **No lint-disable** for security or architecture rules
4. Write the report.

## Report format

```markdown
# standards-check · <date> · <branch>

Commands: lint PASS · arch PASS · test FAIL (2 failing)

| # | Rule | Result | Where | Fix |
|---|---|---|---|---|
| 1 | Function ≤ 60 lines | FAIL | src/modules/notes/notes.service.ts:40 | split createNote into validate + persist |

Result: PASS | FAIL (<n> issues)
```

## Don't

- Don't approve or merge anything. The pod lead decides.
- Don't fix silently; report, then offer fixes.
