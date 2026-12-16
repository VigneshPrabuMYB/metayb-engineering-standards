# APPLICATION-MD.md · Writing the spec

`APPLICATION.md` is the living specification of the application. It sits at the project root and grows with the app. **Every piece of work gets an entry before it is built**: an API operation, a page, a background job, a data change or an integration with another system. The entry changes in a spec PR whenever its boundaries change. AI tools read it before writing code.

In a project made from the template the file exists from day one. In an existing project (`stack: existing-node`) it is created with the first new feature; old code needs no entries.

## The approval flow: one spec PR per feature

```
1. Draft the entries          write-spec command, status: draft, every piece of work in the feature
2. Open ONE SPEC PR           spec/<TICKET>-<slug> branch, only APPLICATION.md changes
3. Pod lead reviews           on GitHub; requests changes if needed
4. Lead approves + merges     set status: approved, spec_pr, approved_by, approved_on on each entry
5. Code PR                    tests + code; merges only after step 4
```

- **One spec PR per feature.** A spec PR holds every entry of one feature (e.g. the `notes` APIs, its page and its clean-up job). Adding work later is a new spec PR.
- **The GitHub approval on the spec PR is the proof.** `approved_by` must name the person who approved `spec_pr`.
- **Draft mode:** while the spec PR is open, tests and code may continue on the feature branch, marked DRAFT. The code PR cannot merge until the spec PR is merged. If the lead changes the spec, update tests and code first.
- A change to an approved entry is a new spec PR.

### Lite tier

In a `tier: lite` project the entries may be added **in the code PR itself**. The pod lead's approval of the code PR approves them: before merge, set `status: approved`, `spec_pr` (the code PR link), `approved_by` and `approved_on`. Only the lite-required tags of each kind (table below) are required; the others are recommended.

## Kinds of entry

| Kind (`kind:`) | One entry per | Heading | Example id |
|---|---|---|---|
| `api` (the default when `kind` is left out) | API operation: each method and path | `### GET /v1/notes/{id}` | `notes.get` |
| `page` | Page or screen | `### Page: Notes list` | `notes.list-page` |
| `job` | Background job or scheduled task | `### Job: Purge deleted notes` | `notes.purge-deleted` |
| `data-change` | Migration that changes existing data, backfill or import | `### Data change: Fill empty titles` | `notes.backfill-titles` |
| `integration` | Incoming webhook or outgoing call to a partner system | `### Integration: Card payment webhook` | `payments.card-webhook` |

A migration that only adds a table or column is part of the API entry that needs it (`db-schema`). It is a `data-change` when it changes rows that already exist.

## Entry format

Group entries by feature (`## Notes`), one `###` heading per entry. Every entry has the same YAML block; `kind` is left out for an API.

````markdown
## Notes

### GET /v1/notes/{id}

```yaml
id: notes.get
status: approved          # draft | approved
boundaries: [data-owner, roles, inputs, edge-cases, response, db-schema]
spec_pr: https://github.com/metayb/<repo>/pull/12
tests: apps/api/src/modules/notes/test/notes.get.boundary.spec.ts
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

### Where the tests go (`tests:`)

| Project | `page` | Every other kind |
|---|---|---|
| Made from the template | `apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx` | `apps/api/src/modules/<feature>/test/<id>.boundary.spec.ts` |
| Existing project | `<id>.boundary.spec.<ext>` next to the project's own tests for that code | the same |

The generator (`npm run gen -- <id>`, template projects) refuses an entry whose `tests:` doesn't match.

## Boundary tags by kind

Each tag has one `- **<Label>:**` line in the entry. **Required** tags must be in `boundaries` on that tier; the others go in when they apply, and a left-out tag gets a one-line reason.

| Kind | Required (standard) | Required (lite) | When relevant |
|---|---|---|---|
| `api` | `data-owner`, `roles`, `inputs`, `edge-cases`, `response` | `data-owner`, `inputs` | `auth`, `limits`, `errors`, `abuse` (only if they differ from the app default); `db-schema`, `integrations`, `uploads`, `audit`, `pii` |
| `page` | `access`, `data`, `states` | `access`, `data` | `inputs`, `edge-cases`, `storage`, `pii` |
| `job` | `trigger`, `caller`, `data-owner`, `runs-once`, `failure` | `trigger`, `runs-once` | `limits`, `audit`, `pii` |
| `data-change` | `scope`, `runs-once`, `rollback`, `timing`, `approval` | `scope`, `rollback` | `audit`, `pii` |
| `integration` | `caller`, `inputs`, `outputs`, `failure`, `runs-once` | `caller`, `inputs` | `limits`, `pii` |

### What each tag must say

| Label | Tag | Kinds | What it must say |
|---|---|---|---|
| App defaults | — | api | "No differences", or which of login, limits, errors, abuse differ (each difference adds its tag below) |
| Callers | `auth` | api | Only if it differs, e.g. a public route: why it is public and what it returns |
| Limits | `limits` | api, job, integration | Its own rate limit, body size or paging limit; for a job or integration, batch sizes and call rates |
| Errors | `errors` | api | Only if it differs: its own status codes or `code` values beyond the standard set |
| Abuse | `abuse` | api | Only if it differs, e.g. brute-force lockout, enumeration risk beyond "not found" = "not yours" |
| Data owner | `data-owner` | api, job | Who may read or change the record; for a job, whose data it touches and that it never crosses tenants. Changing an ID never exposes someone else's data |
| Roles | `roles` | api | Which role may do it and on whose records: `own`, `tenant` or `any` (becomes the policy row, `AUTHORIZATION.md`) |
| Inputs | `inputs` | api, page, integration | Types, ranges, lengths, formats; unknown and read-only fields rejected. For a page, the form rules (matching the API's); for an integration, the typed schema of what comes in |
| Edge cases | `edge-cases` | api, page | Empty, missing, duplicate, oversized, not found, not yours, concurrent or repeated requests |
| Response | `response` | api | Fields returned and fields withheld |
| Database | `db-schema` | api | Tables touched; fields read/written; constraints **enforced in the DB**; transactions; migrations |
| Integrations | `integrations` | api | Outbound calls this operation makes (each partner system gets its own `integration` entry) |
| Uploads | `uploads` | api | Allowed types, max size, scanning, storage location, who may download |
| Audit | `audit` | api, job, data-change | Which actions are audited, what is recorded, who can read the trail |
| Personal data | `pii` | every kind | Personal fields, masking on screen, in responses and logs, retention |
| Access | `access` | page | Who may open it, and what others see (sent to sign-in, or "not found"). The API it calls enforces the same rule: hiding a page is not security |
| Data | `data` | page | Which API ids it calls, which fields it shows, which it never shows |
| States | `states` | page | What it shows while loading, when empty, on error, when not found and when forbidden |
| Storage | `storage` | page | What it keeps in browser storage, the URL or the console: nothing sensitive (tokens stay in memory) |
| Trigger | `trigger` | job | Its schedule (with time zone) or the event that starts it; who may start it by hand |
| Caller | `caller` | job, integration | The machine identity it runs as; for an integration, how each side proves who it is (signature, key, token) and where our credential lives (config, never code) |
| Runs once | `runs-once` | job, data-change, integration | What happens if it runs twice, a run overlaps another, or a partner sends the same event again: nothing changes twice |
| Failure | `failure` | job, integration | Timeouts, retries (how many, how far apart), alerts, and what a half-finished run leaves behind |
| Scope | `scope` | data-change | Tables and exactly which rows change, and roughly how many |
| Rollback | `rollback` | data-change | Whether it can be undone, and what is saved first so it can be |
| Timing | `timing` | data-change | Batch size, locks, expected run time, whether users notice, when it runs |
| Approval | `approval` | data-change | Who runs it in each environment, and who approves the production run |
| Outputs | `outputs` | integration | Exactly which fields we send to the partner, and nothing more |

The API app defaults (login required unless public, global rate and body limits, error format, "not found" = "not yours") are tested once in `test/app/` (see `TDD.md`).

## Examples of the other kinds

````markdown
### Page: Notes list

```yaml
id: notes.list-page
kind: page
status: approved
boundaries: [access, data, states, storage]
spec_pr: https://github.com/metayb/<repo>/pull/12
tests: apps/web/src/features/notes/test/notes.list-page.boundary.spec.tsx
approved_by: <pod lead GitHub handle>
approved_on: 2026-12-16
```

Purpose: Show the signed-in user their notes and let them add one.

- **Access:** signed-in users only; a signed-out visitor sees the sign-in button and the page never calls the API. The API enforces the same rule.
- **Data:** calls `notes.list` and `notes.create`; shows each note's `title` and `body`. Never shows owner IDs.
- **States:** "Loading notes…" while loading; "No notes yet." when empty; an error message (no details) when the API fails.
- **Storage:** nothing is written to `localStorage`, `sessionStorage` or the URL; the token stays in memory.
- **Inputs / edge cases / pii:** the form's rules are the API's (`notes.create`) and are re-checked there; no personal fields.

### Job: Purge deleted notes

```yaml
id: notes.purge-deleted
kind: job
status: draft
boundaries: [trigger, caller, data-owner, runs-once, failure, audit]
spec_pr: TODO
tests: apps/api/src/modules/notes/test/notes.purge-deleted.boundary.spec.ts
approved_by: TODO
approved_on: TODO
```

Purpose: Remove notes deleted more than 30 days ago.

- **Trigger:** daily at 02:00 UTC; no manual start.
- **Caller:** the `scheduler` machine caller; it has no user rights.
- **Data owner:** every tenant, one tenant per batch; a batch never mixes tenants.
- **Runs once:** only rows with `deleted_at` older than 30 days; a second run the same day finds nothing; a run that starts while one is going exits.
- **Failure:** a failed batch is retried 3 times, 1 minute apart, then an alert; the other batches continue.
- **Audit:** one audit line per run: tenant count and rows removed, no note content.

### Data change: Fill empty titles

```yaml
id: notes.backfill-titles
kind: data-change
status: draft
boundaries: [scope, runs-once, rollback, timing, approval]
spec_pr: TODO
tests: apps/api/src/modules/notes/test/notes.backfill-titles.boundary.spec.ts
approved_by: TODO
approved_on: TODO
```

Purpose: Give notes created before titles were required the title "Untitled".

- **Scope:** `notes` rows with an empty `title`; about 2,000 rows.
- **Runs once:** only rows whose title is still empty change; a second run changes nothing.
- **Rollback:** the changed IDs are saved to a table first; a down step sets their titles back to empty.
- **Timing:** batches of 500, each under 1 s; runs with the release, no downtime.
- **Approval:** the developer runs it in test; the pod lead runs it in production after the release is approved.

### Integration: Card payment webhook

```yaml
id: payments.card-webhook
kind: integration
status: draft
boundaries: [caller, inputs, outputs, failure, runs-once]
spec_pr: TODO
tests: apps/api/src/modules/payments/test/payments.card-webhook.boundary.spec.ts
approved_by: TODO
approved_on: TODO
```

Purpose: Receive payment results from the card provider.

- **Caller:** the provider signs each request (HMAC-SHA256 over the body); the secret is `CARD_WEBHOOK_SECRET` in config; an unsigned or wrongly signed request gets 401.
- **Inputs:** typed schema for `eventId`, `paymentId`, `status` (`paid` | `failed`), `amount`; other fields are dropped.
- **Outputs:** we reply 200 with no body; we send nothing back to the provider.
- **Failure:** our handler answers within 5 s; on our error we return 500 so the provider retries (their policy: 5 times over 24 h).
- **Runs once:** `eventId` is stored; a repeated event returns 200 and changes nothing.
````

## Rules for a good entry

- Write numbers, not adjectives: "max 200 characters", not "reasonable length".
- Name the roles exactly as they exist in `src/core/auth`.
- One entry per API operation (`GET`, `POST`, `PATCH`, `DELETE` are separate), per page, per job, per data change and per integration; one spec PR for the feature.
- Keep it short; the tests carry the detail.
- `id` is `<feature>.<name>` and never changes once approved; tests are tagged with it.

## Who uses it

| Who | How |
|---|---|
| Developer | Drafts the feature's entries (with `write-spec`), opens the spec PR |
| Pod lead | Approves the spec PR; checks code against it at sign-off (`pre-pr-review` report) |
| Generator | Creates one pending tagged test per boundary in `boundaries`, for every kind (template projects) |
| AI tools | Read the entry before writing code; `pre-pr-review spec` reports drift |
