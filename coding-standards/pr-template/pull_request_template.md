<!--
Fill every section. The `pr-description` command fills most of it from the branch.
Never approve your own PR; the pod lead decides.
-->

## Ticket

<!-- e.g. ABC-123 -->

## What and why

<!-- 2-5 lines in plain language: what changes for users or the team, and why. -->

## APIs and spec

| API id | Spec PR | Spec status |
| ------ | ------- | ----------- |
|        |         |             |

<!-- Standard tier: each entry's spec PR is merged before this PR merges. Lite tier: entries are in this PR. -->

## Test-first evidence

- `test:` commit with the failing boundary tests: `<sha>` <subject>
- It comes before the implementation commits: yes / no

<!-- Kept here so the evidence survives a squash merge. -->

## Boundaries tested

| API id | Boundaries covered |
| ------ | ------------------ |
|        |                    |

App-level tests (`test/app/`) changed: no / yes (which)

## Checks run

- [ ] `npm run verify`: all checks PASS (paste the summary below)
- [ ] `pre-pr-review`: spec / standards / security / VAPT sections clean (`reports/review/pre-pr-review.md`)
- [ ] `npm run scan`: no FAIL, with and without login (lite tier: optional; say if skipped)

<details><summary>verify summary</summary>

```
paste the "verify summary" block here
```

</details>

## Sensitive changes

- [ ] None of the below
- [ ] `src/core/**`, guardrail configs, `.metayb.yml` (need a standards-group member's review)
- [ ] New or upgraded dependencies (pinned exactly; licence allowed or excepted in `.metayb/exceptions.yml`)
- [ ] A security default changed or a rule excepted (the `EX-NNN` entry in `.metayb/exceptions.yml`, approved by a pod lead and a standards-group member)

## Lead checklist (pod lead only)

- [ ] Spec entries approved and merged (standard tier), or reviewed in this PR (lite tier)
- [ ] Commit list shows the `test:` commit before the code
- [ ] Every boundary in the entries has a real test; nothing skipped or pending
- [ ] verify / pre-pr-review / scan results are present and current
- [ ] Sensitive changes reviewed by the right people
