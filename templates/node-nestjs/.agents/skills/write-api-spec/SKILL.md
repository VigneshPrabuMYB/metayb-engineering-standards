---
name: write-api-spec
description: Interview the developer and draft the APPLICATION.md entry for a new or changed API, with status draft, ready for a spec PR. Use before building any API that has no approved entry.
---

# write-api-spec · Draft the API spec

**Step:** Specify. **Output:** a new or updated entry in `APPLICATION.md` with `status: draft`.

## Do

1. Read `APPLICATION.md` (path in `.metayb.yml` → `api_spec`) and `REVIEW.md`. Check whether an entry for this API already exists.
2. Ask the developer, one short group at a time, until every field is answered with **concrete values** (numbers, role names, field names), not adjectives:
   - Method, path (`/v1/...`), one-line purpose, `id` (`<feature>.<action>`)
   - **auth:** which roles may call it; is it public? If public, why?
   - **data-owner:** who may read or change the record?
   - **roles:** which role may do which action?
   - **inputs:** every field: type, required, length/range, format; which fields are read-only
   - **limits:** rate limit, max body size, page size
   - **edge-cases:** empty, missing, duplicate, oversized, not found, not yours, repeated, concurrent
   - **abuse:** confirm "not found" = "not yours"; any brute-force risk?
   - **errors:** status codes and `code` values
   - **response:** fields returned; fields withheld
   - When relevant: **db-schema** (tables, fields read/written, constraints, transactions, migrations), **integrations**, **uploads**, **audit**, **pii**. If one does not apply, get a one-line reason.
3. Write the entry in the exact format of `APPLICATION-MD.md`:
   - YAML block with `id`, `status: draft`, `boundaries`, `spec_pr: TODO`, `tests: src/modules/<feature>/test/<id>.boundary.spec.ts`, `approved_by: TODO`, `approved_on: TODO`
   - Human-readable fields below it
4. Tell the developer:
   - Create a branch `spec/<TICKET>-<slug>` containing **only** this `APPLICATION.md` change and open a spec PR for the pod lead.
   - Coding may continue on the feature branch in **draft mode**; the code PR cannot merge until the spec PR is merged.

## Don't

- Don't invent answers. If the developer doesn't know, write `TODO(ask: <question>)` and list it at the end.
- Don't set `status: approved` or fill `approved_by`; only the pod lead's approval does that.
- Don't write code or tests in this command.

## Finish with

A list of: the entry `id`, open `TODO(ask)` items, and the next step (`new-module --draft` while the spec PR is open, or `new-module` once approved).
