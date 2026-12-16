---
name: write-spec
description: Interview the developer and draft the APPLICATION.md entries for a feature, one per piece of work (API operation, page, job, data change, integration), with status draft, ready for one spec PR per feature. Use before building anything that has no approved entry.
---

# write-spec · Draft the feature's spec

**Step:** Specify. **Output:** new or updated entries in `APPLICATION.md` with `status: draft`, one per piece of work in the feature. The format is in `.metayb/spec-format.md`.

Every kind of work gets a spec, not only APIs:

| Kind | One entry per | Example id |
|---|---|---|
| `api` | API operation (each method + path) | `notes.get` |
| `page` | Page or screen | `notes.list-page` |
| `job` | Background job or scheduled task | `notes.purge-deleted` |
| `data-change` | Migration that changes data, backfill or import | `notes.backfill-titles` |
| `integration` | Incoming webhook or outgoing partner call | `payments.card-webhook` |

## Do

1. Read `.metayb.yml` (`tier`, `spec_file`; older projects call it `api_spec`), `.metayb/spec-format.md`, `APPLICATION.md` (create it with a `# APPLICATION.md` heading if the project has none) and `REVIEW.md` if present. Check which entries for this feature already exist.
2. Agree the pieces of work in the feature with the developer, and the kind of each: its APIs, pages, jobs, data changes and integrations. For each: a one-line purpose and an `id` `<feature>.<name>`. They all go in **one spec PR**.
3. For each entry, ask the developer, one short group at a time, until every field of **that kind** has **concrete values** (numbers, role names, field names, times), not adjectives. The fields per kind, and which are required on the `standard` and `lite` tiers, are in `.metayb/spec-format.md`. In short:
   - **api:** app-default differences (`auth`, `limits`, `errors`, `abuse`, or "No differences"), `data-owner`, `roles`, `inputs`, `edge-cases`, `response`; when relevant `db-schema`, `integrations`, `uploads`, `audit`, `pii`.
   - **page:** `access` (who may open it; the API still enforces it), `data` (which API ids it calls, which fields it shows, what it never shows), `states` (loading, empty, error, not found, forbidden); when relevant `inputs` (form rules, matching the API's), `edge-cases`, `storage` (nothing sensitive in browser storage, URLs or logs), `pii`.
   - **job:** `trigger` (schedule or event; who may start it by hand), `caller` (the machine identity it runs as), `data-owner` (whose data; tenant limits), `runs-once` (safe to run twice; never overlaps), `failure` (retries, alerts, a half-finished run); when relevant `limits`, `audit`, `pii`.
   - **data-change:** `scope` (tables, which rows, how many), `runs-once`, `rollback` (reversible? what is saved first), `timing` (batches, locks, downtime), `approval` (who runs it in production); when relevant `audit`, `pii`.
   - **integration:** `caller` (how each side proves who it is; where our credential lives), `inputs` (typed schema for what comes in), `outputs` (exactly what we send), `failure` (timeouts, retries, partner down), `runs-once` (duplicates and replays); when relevant `limits`, `pii`.
   - **Lite tier:** only the lite-required tags of each kind; offer the others as recommended.
4. **Security self-check** (from the MYB Secure Development Toolkit's planner). Read `.metayb/security/README.md`, decide which areas the feature touches, and read those area pages (`.metayb/security/areas/`). Every entry must state, concretely:

   | The feature adds | The entry must state |
   |---|---|
   | A route | Public (with the reason) or the action it needs; who may call it, including machine callers (jobs, webhooks, services) |
   | A page | Who may open it, and that the API it calls enforces the same rule (hiding a button is not security) |
   | Access to a record or file | Which scope each role gets (`own`, `tenant`, `any`) for reads, updates, deletes, lists and exports |
   | An input | Every field, strict: unknown and read-only fields rejected |
   | An output (response, page, export, email, report, partner call) | Exactly which fields, and to whom |
   | A query | That it is parameterised; where user-chosen sort or filter columns come from (an allow-list) |
   | An outside call | Host, timeout, how the response is validated, where the credential lives |
   | A job, webhook or data change | How it authenticates, whose data it touches, how it runs once |
   | A file feature | Size and count limits, allowed types, storage, the download access check |
   | A business rule | That the server calculates or enforces it, including status changes and simultaneous requests |
   | A package | Needed? Run `vet-dependency` first (area 12) |
   | A setting or secret | Its name in the env example file, read through the project's config module |

   Walk the **Must** and **Foundation** checklists of each area you loaded against the draft. Anything missing becomes a question for the developer; a business decision (who may approve, whether managers see their team's records) is asked, never guessed. Note the areas you used in the entry's notes.
5. Write each entry in the exact format of `.metayb/spec-format.md`:
   - The heading: `### <METHOD> /v1/<path>` for an API; `### Page: <name>`, `### Job: <name>`, `### Data change: <name>`, `### Integration: <name>` for the others.
   - YAML block with `id`, `kind` (leave it out only for an API), `status: draft`, `boundaries`, `spec_pr: TODO`, `tests`, `approved_by: TODO`, `approved_on: TODO`.
   - `tests`: in a project made from the template, `apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx` for a page and `apps/api/src/modules/<feature>/test/<id>.boundary.spec.ts` for every other kind. In an existing project (`stack: existing-node`), a `<id>.boundary.spec` file next to the project's own tests for that code.
   - One `- **<Label>:**` line per boundary below it (an API starts with **App defaults**), and a one-line reason for each "when relevant" tag left out.
6. Tell the developer the next step:
   - **Standard tier:** create a branch `spec/<TICKET>-<slug>` containing **only** these `APPLICATION.md` changes and open **one spec PR** for the feature. Coding may continue on the feature branch in **draft mode**; the code PR cannot merge until the spec PR is merged.
   - **Lite tier:** the entries go in the code PR; the pod lead approves them there.

## Don't

- Don't invent answers. If the developer doesn't know, write `TODO(ask: <question>)` and list it at the end.
- Don't set `status: approved` or fill `approved_by`; only the pod lead's approval does that.
- Don't write code or tests in this command.
- Don't spec old code that the branch doesn't change (existing projects): only new or changed work gets entries.

## Finish with

A list of: the entry `id`s with their kinds, the security areas checked, open `TODO(ask)` items, and the next step: in a template project `new-module --draft` while the spec PR is open, `new-module` once approved or in a lite project; in an existing project `write-boundary-tests`.
