# APPLICATION-MD.md · Writing the API spec

`APPLICATION.md` is the living specification of the application. It sits at the project root and grows with the app: every API gets an entry **before** it is built, and the entry changes in a spec PR whenever the API's boundaries change. AI tools read it before writing code.

## The approval flow: separate spec PR

```
1. Draft the entry            write-api-spec command, status: draft
2. Open a SPEC PR             only APPLICATION.md changes
3. Pod lead reviews           on GitHub; requests changes if needed
4. Lead approves + merges     set status: approved, spec_pr, approved_by, approved_on
5. Code PR                    tests + code; merges only after step 4
```

- **The GitHub approval on the spec PR is the proof.** `approved_by` must name the person who approved `spec_pr`.
- **Draft mode:** while the spec PR is open, tests and code may continue on the feature branch, marked DRAFT. The code PR cannot merge until the spec PR is merged. If the lead changes the spec, update tests and code first.
- A change to an approved entry is a new spec PR.

## Entry format

Group entries by feature (`## Notes`), one `###` heading per operation.

````markdown
## Notes

### GET /v1/notes/{id}

```yaml
id: notes.get
status: approved          # draft | approved
boundaries: [auth, data-owner, roles, inputs, limits, edge-cases, abuse, errors, response, db-schema]
spec_pr: https://github.com/metayb/<repo>/pull/12
tests: src/modules/notes/test/notes.get.boundary.spec.ts
approved_by: <pod lead GitHub handle>
approved_on: 2026-12-08
```

Purpose: Return one note owned by the caller.

- **Callers (auth):** any logged-in user. Public: no.
- **Data owner:** only the note's owner may read it.
- **Roles:** `user` may read own notes; `admin` may read any note for support.
- **Inputs:** `id` path param, UUID v4. No body. Unknown query params rejected.
- **Limits:** 120 requests/min per user. Response ≤ 16 KB.
- **Edge cases:** unknown ID → 404; malformed ID → 400; deleted note → 404; another user's note → 404.
- **Abuse:** "not found" and "not yours" are identical (status, body, timing within reason).
- **Errors:** 400 `invalid_request`, 401 `unauthenticated`, 404 `not_found`, 429 `rate_limited`; generic messages + error ID.
- **Response:** `id`, `title`, `body`, `createdAt`, `updatedAt`. Never `ownerId`, internal flags.
- **Database (db-schema):** reads `notes` (`id`, `owner_id`, `title`, `body`, `deleted_at`). No writes.
- **Integrations / uploads / audit / pii:** not used (no outbound calls, no files, read is not audited, no personal fields).
````

## Fields and boundary tags

| Field | Tag | Always? | What it must say |
|---|---|---|---|
| Callers | `auth` | yes | Roles allowed; public or not, and why if public |
| Data owner | `data-owner` | yes | Who may read or change the record. Changing an ID in path, query or body never exposes someone else's data |
| Roles | `roles` | yes | Which role may do which action |
| Inputs | `inputs` | yes | Types, ranges, lengths, formats; unknown and read-only fields rejected |
| Limits | `limits` | yes | Rate limit, max request size, paging limits |
| Edge cases | `edge-cases` | yes | Empty, missing, duplicate, oversized, not found, not yours, concurrent or repeated requests |
| Abuse | `abuse` | yes | No enumeration; "not found" = "not yours"; brute-force protection where relevant |
| Errors | `errors` | yes | Status codes and generic messages; no internals |
| Response | `response` | yes | Fields returned and fields withheld |
| Database | `db-schema` | when relevant | Tables touched; fields read/written; constraints (types, required, lengths, unique, foreign keys) **enforced in the DB**; transactions; migrations |
| Integrations | `integrations` | when relevant | Outbound services, timeouts, retries, allowlisted URLs, behaviour when the service fails |
| Uploads | `uploads` | when relevant | Allowed types, max size, scanning, storage location, who may download |
| Audit | `audit` | when relevant | Which actions are audited, what is recorded, who can read the trail |
| Personal data | `pii` | when relevant | Personal fields, masking in responses and logs, retention |

A "when relevant" boundary that does not apply is left out of `boundaries` and gets a one-line reason (as in the example).

## Rules for a good entry

- Write numbers, not adjectives: "max 200 characters", not "reasonable length".
- Name the roles exactly as they exist in `src/core/auth`.
- One entry per operation (`GET`, `POST`, `PATCH`, `DELETE` are separate).
- Keep it short; the tests carry the detail.
- `id` is `<feature>.<action>` and never changes once approved; tests are tagged with it.

## Who uses it

| Who | How |
|---|---|
| Developer | Drafts the entry (with `write-api-spec`), opens the spec PR |
| Pod lead | Approves the spec PR; checks code against it at sign-off (`vapt-check`) |
| Generator | Creates one pending tagged test per boundary from `boundaries` |
| AI tools | Read the entry before writing code; `sync-spec` reports drift |
