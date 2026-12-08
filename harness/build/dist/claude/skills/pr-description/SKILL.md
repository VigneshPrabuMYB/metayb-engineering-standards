---
name: pr-description
description: Fill the PR template from the branch diff, the APPLICATION.md entries touched, the spec PR link and the review report summaries, ready to paste into the GitHub PR.
---

# pr-description · Fill the PR template

**Step:** PR. **Output:** the completed PR description (shown to the developer; not committed).

## Do

1. Read `.github/pull_request_template.md`, the diff against the base branch, and the commits.
2. Find the `APPLICATION.md` entries touched and their `spec_pr` links.
3. Read the reports in `reports/review/` (`sync-spec`, `standards-check`, `security-review`, `vapt-check`) and `reports/zap/` if present. Note any that are missing or out of date (older than the last commit).
4. Fill every section of the template:
   - **Ticket:** from the branch name / commit footers
   - **What and why:** 2–5 lines in plain language
   - **APIs and spec:** each API id, its spec PR link and status (must be merged)
   - **Boundaries:** per API, the boundaries covered by tests
   - **Checks run:** lint, arch, tests + coverage, ZAP scan, and one line per review report with its result
   - **Lead checklist:** leave the boxes for the pod lead; tick only what the developer can truthfully claim and say which
5. Show the finished description. List anything missing (e.g. "vapt-check not run", "spec PR not merged").

## Don't

- Don't claim a check ran if there is no report for it.
- Don't tick the pod lead's sign-off boxes.
