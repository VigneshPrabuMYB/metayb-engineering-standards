# APPLICATION-MD.md · Writing the API spec

`APPLICATION.md` is the living specification of the application. It sits at the project root and grows with the app: every API operation gets an entry **before** it is built, and the entry changes in a spec PR whenever the operation's boundaries change. AI tools read it before writing code.

## The approval flow: one spec PR per feature

```
1. Draft the entries          write-api-spec command, status: draft, every operation of the feature
2. Open ONE SPEC PR           spec/<TICKET>-<slug> branch, only APPLICATION.md changes
3. Pod lead reviews           on GitHub; requests changes if needed
4. Lead approves + merges     set status: approved, spec_pr, approved_by, approved_on on each entry
5. Code PR                    tests + code; merges only after step 4
```

- **One spec PR per feature.** A spec PR may hold every operation of one feature (e.g. all of `notes`). Adding an operation later is a new spec PR.
- **The GitHub approval on the spec PR is the proof.** `approved_by` must name the person who approved `spec_pr`.
- **Draft mode:** while the spec PR is open, tests and code may continue on the feature branch, marked DRAFT. The code PR cannot merge until the spec PR is merged. If the lead changes the spec, update tests and code first.
- A change to an approved entry is a new spec PR.

### Lite tier

In a `tier: lite` project the entries may be added **in the code PR itself**. The pod lead's approval of the code PR approves them: before merge, set `status: approved`, `spec_pr` (the code PR link), `approved_by` and `approved_on`. Per operation only `data-owner` and `inputs` are required; the other per-operation boundaries are recommended.

## Entry format

Group entries by feature (`## Notes`), one `###` heading per operation.

````markdown
## Notes

### GET /v1/notes/{id}

```yaml
id: notes.get
status: approved          # draft | approved
boundaries: [data-owner, roles, inputs, edge-cases, response, db-schema]
spec_pr: https://github.com/metayb/<repo>/pull/12
tests: src/modules/notes/test/notes.get.boundary.spec.ts
approved_by: <pod lead GitHub handle>
approved_on: 2026-12-08
```

Purpose: Return one note owned by the caller.

- **App defaults:** login required, global rate and body limits, standard errors, "not found" = "not yours". No differences.
- **Data owner:** only the note's owner may read it.
- **Roles:** `user` may read own notes; `admin` may read any note for support.
- **Inputs:** `id` path param, UUID v4. No body. Unknown query params rejected.
- **Edge cases:** unknown ID → 404; malformed ID → 400; deleted note → 404; another user's note → 404.
- **Response:** `id`, `title`, `body`, `createdAt`, `updatedAt`. Never `ownerId`, internal flags.
- **Database (db-schema):** reads `notes` (`id`, `owner_id`, `title`, `body`, `deleted_at`). No writes.
- **Integrations / uploads / audit / pii:** not used (no outbound calls, no files, read is not audited, no personal fields).
````

## Fields and boundary tags

| Field | Tag | When | What it must say |
|---|---|---|---|
| App defaults | — | always | "No differences", or which of login, limits, errors, abuse differ (each difference adds its tag below) |
| Callers | `auth` | only if it differs | E.g. public route: why it is public and what it returns |
| Limits | `limits` | only if it differs | Its own rate limit or body size (e.g. login 5/min per IP); paging limits for lists |
| Errors | `errors` | only if it differs | Its own status codes or `code` values beyond the standard set |
| Abuse | `abuse` | only if it differs | E.g. brute-force lockout, enumeration risk beyond "not found" = "not yours" |
| Data owner | `data-owner` | always | Who may read or change the record. Changing an ID in path, query or body never exposes someone else's data |
| Roles | `roles` | always (lite: recommended) | Which role may do it and on whose records: `own`, `tenant` or `any` (becomes the policy row, `AUTHORIZATION.md`) |
| Inputs | `inputs` | always | Types, ranges, lengths, formats; unknown and read-only fields rejected |
| Edge cases | `edge-cases` | always (lite: recommended) | Empty, missing, duplicate, oversized, not found, not yours, concurrent or repeated requests |
| Response | `response` | always (lite: recommended) | Fields returned and fields withheld |
| Database | `db-schema` | when relevant | Tables touched; fields read/written; constraints (types, required, lengths, unique, foreign keys) **enforced in the DB**; transactions; migrations |
| Integrations | `integrations` | when relevant | Outbound services, timeouts, retries, allowlisted URLs, behaviour when the service fails |
| Uploads | `uploads` | when relevant | Allowed types, max size, scanning, storage location, who may download |
| Audit | `audit` | when relevant | Which actions are audited, what is recorded, who can read the trail |
| Personal data | `pii` | when relevant | Personal fields, masking in responses and logs, retention |

The app defaults (login required unless public, global rate and body limits, error format, "not found" = "not yours") are tested once in `test/app/` (see `TDD.md`). A "when relevant" boundary that does not apply is left out of `boundaries` and gets a one-line reason (as in the example).

## Rules for a good entry

- Write numbers, not adjectives: "max 200 characters", not "reasonable length".
- Name the roles exactly as they exist in `src/core/auth`.
- One entry per operation (`GET`, `POST`, `PATCH`, `DELETE` are separate); one spec PR for the feature.
- Keep it short; the tests carry the detail.
- `id` is `<feature>.<action>` and never changes once approved; tests are tagged with it.

## Who uses it

| Who | How |
|---|---|
| Developer | Drafts the feature's entries (with `write-api-spec`), opens the spec PR |
| Pod lead | Approves the spec PR; checks code against it at sign-off (`pre-pr-review` report) |
| Generator | Creates one pending tagged test per boundary in `boundaries` |
| AI tools | Read the entry before writing code; `pre-pr-review spec` reports drift |
