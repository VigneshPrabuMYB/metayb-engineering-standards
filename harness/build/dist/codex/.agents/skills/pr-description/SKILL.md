---
name: pr-description
description: Fill the PR template from the branch diff, the APPLICATION.md entries touched, the spec PR link, the test commit SHA, the verify result and the pre-pr-review report, ready to paste into the GitHub PR.
---

# pr-description · Fill the PR template

**Step:** PR. **Output:** the completed PR description (shown to the developer; not committed).

## Do

1. Read `.metayb.yml` (`tier`), `.github/pull_request_template.md`, the diff against the base branch, and the commits (`git log <base>..HEAD --oneline`).
2. Find the `APPLICATION.md` entries touched and their `spec_pr` links.
3. Find the `test:` commit that added the failing boundary tests and check it comes **before** the implementation commits. Record its SHA.
4. Read `reports/review/pre-pr-review.md`, `reports/coverage/` (from `npm run verify`) and `reports/zap/` if present. Note any that are missing, partial (`Result: PARTIAL`) or older than the last commit.
5. Fill every section of the template:
   - **Ticket:** from the branch name / commit footers
   - **What and why:** 2–5 lines in plain language
   - **Spec:** each spec id (APIs, pages, jobs, data changes, integrations), its spec PR link and status (standard tier: must be merged; lite tier: entries are in this PR)
   - **Test-first evidence:** the `test:` commit SHA and subject. It stays in the PR body so the evidence survives a squash merge
   - **Boundaries:** per spec id, the boundaries covered by tests; app-level tests changed, if any
   - **Checks run:** `npm run verify` (tests, coverage %, audit, licence), `pre-pr-review` result per section, ZAP scan (lite: say if skipped)
   - **Lead checklist:** leave the boxes for the pod lead; tick only what the developer can truthfully claim and say which
6. Show the finished description. List anything missing (e.g. "verify not run", "pre-pr-review partial", "spec PR not merged", "no test: commit before the code").

## Don't

- Don't claim a check ran if there is no report for it.
- Don't tick the pod lead's sign-off boxes.
