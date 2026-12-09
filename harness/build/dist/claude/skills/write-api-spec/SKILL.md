---
name: write-api-spec
description: Interview the developer and draft the APPLICATION.md entries for a feature's new or changed API operations, with status draft, ready for one spec PR per feature. Use before building any API that has no approved entry.
---

# write-api-spec · Draft the feature's API spec

**Step:** Specify. **Output:** new or updated entries in `APPLICATION.md` with `status: draft`, one per operation of the feature.

## Do

1. Read `.metayb.yml` (`tier`, `api_spec`), `APPLICATION.md` and `REVIEW.md`. Check which entries for this feature already exist.
2. Agree the list of operations for the feature (method, path `/v1/...`, one-line purpose, `id` `<feature>.<action>`). Draft them together: they go in **one spec PR**.
3. For each operation, ask the developer, one short group at a time, until every field has **concrete values** (numbers, role names, field names), not adjectives:
   - **App defaults:** does it differ from the app default for login (public route?), limits (its own rate limit or body size?), errors (its own error codes?) or abuse (e.g. brute force)? Each difference gets its tag (`auth`, `limits`, `errors`, `abuse`) and a line saying how. No difference → "No differences".
   - **data-owner:** who may read or change the record?
   - **roles:** which role may do which action?
   - **inputs:** every field: type, required, length/range, format; which fields are read-only
   - **edge-cases:** empty, missing, duplicate, oversized, not found, not yours, repeated, concurrent
   - **response:** fields returned; fields withheld
   - When relevant: **db-schema** (tables, fields read/written, constraints, transactions, migrations), **integrations**, **uploads**, **audit**, **pii**. If one does not apply, get a one-line reason.
   - **Lite tier:** only `data-owner` and `inputs` are required; offer the others as recommended.
4. Write each entry in the exact format of `APPLICATION-MD.md`:
   - YAML block with `id`, `status: draft`, `boundaries`, `spec_pr: TODO`, `tests: src/modules/<feature>/test/<id>.boundary.spec.ts`, `approved_by: TODO`, `approved_on: TODO`
   - Human-readable fields below it, starting with **App defaults**
5. Tell the developer the next step:
   - **Standard tier:** create a branch `spec/<TICKET>-<slug>` containing **only** these `APPLICATION.md` changes and open **one spec PR** for the feature. Coding may continue on the feature branch in **draft mode**; the code PR cannot merge until the spec PR is merged.
   - **Lite tier:** the entries go in the code PR; the pod lead approves them there.

## Don't

- Don't invent answers. If the developer doesn't know, write `TODO(ask: <question>)` and list it at the end.
- Don't set `status: approved` or fill `approved_by`; only the pod lead's approval does that.
- Don't write code or tests in this command.

## Finish with

A list of: the entry `id`s, open `TODO(ask)` items, and the next step (`new-module --draft` while the spec PR is open, `new-module` once approved or in a lite project).
