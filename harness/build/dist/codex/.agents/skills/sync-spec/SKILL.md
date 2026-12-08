---
name: sync-spec
description: Compare the code, tests and OpenAPI routes with APPLICATION.md and list every place they disagree (missing entries, untested boundaries, fields, roles, limits, errors). Writes reports/review/sync-spec.md.
---

# sync-spec · Code vs spec

**Step:** Check, before self-review. **Output:** `reports/review/sync-spec.md`.

## Do

1. List every route in the app (controllers / generated OpenAPI spec).
2. For each route, find its `APPLICATION.md` entry. Report:
   - Route with **no entry**
   - Entry with **no route** (stale spec)
   - Entry still `status: draft` (code PR must not merge)
3. For each entry, read its boundary test file and report:
   - A boundary in `boundaries` with **no test** tagged `[<id>][<boundary>]`
   - Any `it.todo`, `.skip`, `.only` left
4. Compare code with the entry and report every mismatch:
   - Inputs: fields, types, lengths, read-only fields, unknown-field rejection
   - Roles and public/private status vs guards and `authorize()` calls
   - Limits: rate limit, body size, paging
   - Errors: status codes and `code` values
   - Response: returned and withheld fields vs the response DTO
   - db-schema: constraints in `schema.prisma` vs the entry
5. Write the report.

## Report format

```markdown
# sync-spec · <date> · <branch>

| # | API id | Area | Spec says | Code does | Where | Fix |
|---|---|---|---|---|---|---|
| 1 | notes.get | response | withholds ownerId | returns ownerId | src/modules/notes/dto/note.response.ts:12 | remove ownerId from NoteResponse |

Result: IN SYNC | OUT OF SYNC (<n> issues)
```

## Don't

- Don't change code or the spec. Report only; the developer decides, and spec changes go through a spec PR.
