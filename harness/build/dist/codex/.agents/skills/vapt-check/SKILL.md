---
name: vapt-check
description: Check every new or changed API against its APPLICATION.md entry and the findings external VAPT testers usually report, and say READY or NOT READY. Writes reports/review/vapt-check.md. Used by developers before a PR and by the pod lead at sign-off.
---

# vapt-check · VAPT readiness

**Step:** Self-review / pod-lead sign-off. **Output:** `reports/review/vapt-check.md`.

## Do

1. Find the APIs this branch adds or changes, and their entries in `APPLICATION.md`. Read `REVIEW.md`.
2. Confirm the process:
   - Entry exists, `status: approved`, `spec_pr` merged (if not: NOT READY)
   - Boundary tests exist for every boundary in the entry, none skipped
   - The first commit for a new API is a `test:` commit with failing tests (tests came first)
3. For every API, check against its entry:
   1. **Login:** required? If public, does the entry say why?
   2. **Access:** `authorize()` before data is read or changed; ownership filtered in the repository
   3. **Not yours = not found:** identical responses
   4. **Inputs:** validated by a schema; unknown and read-only fields rejected
   5. **Limits:** rate limit present where needed (login, OTP, reset, search, export); body size and paging capped
   6. **Errors:** typed errors only; no stack traces, exception text or internals
   7. **Response:** only the fields the entry allows
   8. **Logging:** nothing sensitive logged
   9. **Core use:** no auth, env, SQL, HTTP, header or cookie code outside `src/core`
   10. **db-schema / integrations / uploads / audit / pii:** as the entry states
4. Read the local ZAP report (`reports/zap/`) if present: any FAIL makes it NOT READY. If missing, say "ZAP scan not run".
5. Write the report.

## Report format

```markdown
# vapt-check · <date> · <branch>

Process: spec PR merged ✔ · boundary tests complete ✔ · tests first ✔ · ZAP: no FAIL ✔

| API | Check | Result | Where | Fix |
|---|---|---|---|---|
| GET /v1/notes/{id} | Access | FAIL | src/modules/notes/notes.service.ts:31 | call authorize(user, 'read', note) before returning |

Result: READY | NOT READY
Top 3 fixes:
1. …
```

## Don't

- Never approve or merge. The pod lead decides; this report is input to that decision.
