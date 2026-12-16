# APPLICATION.md

The living spec: one approved entry per piece of work before it is built: each API operation, page, background job, data change and integration (`guidelines/APPLICATION-MD.md` in the standards repo, `.metayb/spec-format.md` in a project). AI tools read the entry before writing code.

The `notes` feature below is the **template's worked example** (PLAN R13): five API operations and the page that uses them. Every API operation was specified here first, then its boundary tests were written and seen failing, then the code was written. The page's entry was added when specs grew beyond APIs (PLAN R23); its tests describe the page as it was built. A new project keeps it as a reference or deletes it in one change: `apps/api/src/modules/notes/` and its entry in `FEATURES` (`apps/api/src/app.ts`), `apps/web/src/features/notes/` and `NotesPage` in `apps/web/src/app.tsx`, the `Note` model in `prisma/schema.prisma`, the `*_notes` migration folder (only before the first deployment; afterwards a new migration drops the table), and this section.

## Notes

A user's private notes. Users manage their own; admins may read any note for support, but change only their own.

### GET /v1/notes

```yaml
id: notes.list
status: approved
boundaries: [data-owner, roles, inputs, edge-cases, response, db-schema]
spec_pr: template sample (PLAN R13)
tests: apps/api/src/modules/notes/test/notes.list.boundary.spec.ts
approved_by: standards group
approved_on: 2026-12-14
```

Purpose: List the caller's notes, newest first, one page at a time.

- **App defaults:** login required, global rate and body limits, standard errors. No differences.
- **Data owner:** a user sees only their own notes; changing a query parameter never adds anyone else's.
- **Roles:** `user`: own. `admin`: any (support; every page that includes other users' notes is audited as `wider_access`).
- **Inputs:** query only. `limit` integer 1–100, default 20. `cursor` opaque string from a previous page, max 200 characters. `sort` `createdAt` or `-createdAt`, default `-createdAt`. Unknown query parameters → 400. No body.
- **Edge cases:** no notes → `data: []`, `nextCursor: null`; last page → `nextCursor: null`; malformed or tampered cursor → 400; deleted notes never listed; notes with the same `createdAt` are ordered by `id`, so paging never repeats or skips one.
- **Response:** `{ data: [note], page: { limit, nextCursor } }`; each note has `id`, `title`, `body`, `version`, `createdAt`, `updatedAt`. Never `ownerId`, `deletedAt`.
- **Database (db-schema):** reads `notes` (`id`, `owner_id`, `title`, `body`, `version`, `created_at`, `updated_at`, `deleted_at`) through the index on `(owner_id, created_at, id)`. No writes.
- **Integrations / uploads / audit / pii:** no outbound calls, no files; audit only for admin reads of other users' notes (above); no personal fields beyond what the user writes.

### GET /v1/notes/{id}

```yaml
id: notes.get
status: approved
boundaries: [data-owner, roles, inputs, edge-cases, response]
spec_pr: template sample (PLAN R13)
tests: apps/api/src/modules/notes/test/notes.get.boundary.spec.ts
approved_by: standards group
approved_on: 2026-12-14
```

Purpose: Return one note.

- **App defaults:** login required, global limits, standard errors, "not found" = "not yours". No differences.
- **Data owner:** only the note's owner may read it.
- **Roles:** `user`: own. `admin`: any (audited as `wider_access` when the note is not theirs).
- **Inputs:** `id` path parameter, UUID. No body. Unknown query parameters → 400.
- **Edge cases:** unknown ID → 404; malformed ID → 400; deleted note → 404; another user's note → 404, the same response as unknown.
- **Response:** `id`, `title`, `body`, `version`, `createdAt`, `updatedAt`. Never `ownerId`, `deletedAt`.
- **Database / integrations / uploads / audit / pii:** reads `notes` as in `notes.list`; no outbound calls or files; audit as in Roles; no personal fields beyond the note text.

### POST /v1/notes

```yaml
id: notes.create
status: approved
boundaries: [data-owner, roles, inputs, edge-cases, response, db-schema]
spec_pr: template sample (PLAN R13)
tests: apps/api/src/modules/notes/test/notes.create.boundary.spec.ts
approved_by: standards group
approved_on: 2026-12-14
```

Purpose: Create a note owned by the caller.

- **App defaults:** login required, global limits (body 100 kB), standard errors. No differences.
- **Data owner:** the owner is always the caller; an `ownerId` in the body is rejected, never used.
- **Roles:** `user`: own. `admin`: own.
- **Inputs:** body `{ title, body? }`. `title` string, 1–200 characters after trimming, required. `body` string, 0–10,000 characters, default `""`. Unknown fields and read-only fields (`id`, `ownerId`, `version`, `createdAt`, `updatedAt`, `deletedAt`) → 400.
- **Edge cases:** blank title (spaces only) → 400; title of 201 characters → 400; body of 10,001 characters → 400; two identical requests create two notes (no idempotency key needed: duplicates are harmless).
- **Response:** 201 with the note (fields as in `notes.get`), `version` 1.
- **Database (db-schema):** inserts into `notes`. The database enforces `title` length 1–200 and `body` length ≤ 10,000 (check constraints), `owner_id` not null, `version` default 1, `created_at`/`updated_at` default now.
- **Integrations / uploads / audit / pii:** none.

### PATCH /v1/notes/{id}

```yaml
id: notes.update
status: approved
boundaries: [data-owner, roles, inputs, edge-cases, response, db-schema]
spec_pr: template sample (PLAN R13)
tests: apps/api/src/modules/notes/test/notes.update.boundary.spec.ts
approved_by: standards group
approved_on: 2026-12-14
```

Purpose: Change a note's title or body, refusing to overwrite someone else's newer change.

- **App defaults:** login required, global limits, standard errors, "not found" = "not yours". Adds 409 for a stale version.
- **Data owner:** only the owner may change it.
- **Roles:** `user`: own. `admin`: own (support access is read-only).
- **Inputs:** `id` path parameter, UUID. Body `{ version, title?, body? }`: `version` integer ≥ 1, required (the version the client read); at least one of `title`, `body`, with the same limits as `notes.create`. Unknown and read-only fields → 400.
- **Edge cases:** `version` older than the stored one → 409 `version_conflict`, nothing changed; only `version` sent → 400; unknown, deleted or another user's note → 404; an admin changing another user's note → 404.
- **Response:** 200 with the updated note; `version` is one higher.
- **Database (db-schema):** one conditional update on `notes` (`where id, owner, version, not deleted`), setting `version = version + 1` and `updated_at = now()`. The same limits as create, enforced by the database.
- **Integrations / uploads / audit / pii:** none.

### DELETE /v1/notes/{id}

```yaml
id: notes.delete
status: approved
boundaries: [data-owner, roles, inputs, edge-cases, response, db-schema]
spec_pr: template sample (PLAN R13)
tests: apps/api/src/modules/notes/test/notes.delete.boundary.spec.ts
approved_by: standards group
approved_on: 2026-12-14
```

Purpose: Delete a note (soft delete).

- **App defaults:** login required, global limits, standard errors, "not found" = "not yours". No differences.
- **Data owner:** only the owner may delete it.
- **Roles:** `user`: own. `admin`: own.
- **Inputs:** `id` path parameter, UUID. No body; unknown query parameters → 400.
- **Edge cases:** deleting twice → 404 the second time; unknown or another user's note → 404; after deletion the note is gone from `notes.get` and `notes.list`.
- **Response:** 204, no body.
- **Database (db-schema):** sets `deleted_at = now()`; the row stays. Hard delete is not offered.
- **Integrations / uploads / audit / pii:** none.

### Page: Notes list

```yaml
id: notes.list-page
kind: page
status: approved
boundaries: [access, data, inputs, states, edge-cases, storage]
spec_pr: template sample (PLAN R23)
tests: apps/web/src/features/notes/test/notes.list-page.boundary.spec.tsx
approved_by: standards group
approved_on: 2026-12-16
```

Purpose: Show the signed-in user their notes, and let them add, rename and delete them.

- **Access:** signed-in users only; a signed-out visitor sees "Sign in to see your notes." and the page calls no API. The API enforces the same rule (`notes.*` need login).
- **Data:** calls `notes.list` (with the cursor the API gives, for "Load more"), `notes.create`, `notes.update` and `notes.delete`; shows each note's `title` and `body` as text. A response that breaks its schema is refused, not shown; owner IDs are never shown.
- **Inputs:** title up to 200 characters, body up to 10,000 (the API's limits, re-checked there); the API's field errors are shown next to the form.
- **States:** "Loading notes…" while loading; "No notes yet." when empty; "Your notes could not be loaded." when the API fails, with no error details.
- **Edge cases:** a rename sends the `version` the page read; a 409 conflict shows "This note was changed somewhere else. Reload to see the latest version." instead of overwriting.
- **Storage:** nothing is written to `localStorage`, `sessionStorage` or the URL; the token stays in memory (`apps/web/src/core/auth`).
- **Personal data (pii):** none; notes hold no personal fields by design.
