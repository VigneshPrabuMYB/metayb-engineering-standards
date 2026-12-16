# DATA-AND-DATABASE.md · Database and data

The template's defaults are **PostgreSQL** and **Prisma** (`schema.prisma` + Prisma migrations). Neither is required: a project may use any database, ORM or query builder, with no exception needed, as long as these rules still hold (`STANDARDS.md`, "Rules, not libraries").

## Rules

1. **Constraints live in the database**, not only in code: types, `NOT NULL`, lengths, `UNIQUE`, foreign keys, `CHECK`. Validation in code is the first line; the database is the last.
2. **All access through `src/core/db`** and each feature's repository. Controllers and services never call the database client directly.
3. **Parameterised queries only.** No string-built SQL. Raw SQL is allowed only inside a repository, through the parameterised helpers, with a comment explaining why.
4. **Every schema change is a migration**, committed with the code, reviewed in the PR, and named for what it does (`add_notes_title_unique_per_owner`).
5. **`db-schema` boundary tests prove the constraints** against the real PostgreSQL in docker-compose.

## Naming

| Thing | Convention | Example |
|---|---|---|
| Tables | plural, snake_case | `notes`, `order_items` |
| Columns | snake_case | `owner_id`, `created_at` |
| Primary key | `id`, UUID | `id uuid primary key` |
| Foreign key | `<table singular>_id` | `note_id` |
| Indexes | `idx_<table>_<columns>` | `idx_notes_owner_id` |
| Unique constraints | `uq_<table>_<columns>` | `uq_notes_owner_id_title` |

Where the ORM uses its own names in code, map them to the snake_case names above. Template default (Prisma): models are PascalCase and fields camelCase, mapped with `@@map` / `@map`.

## Standard columns

Every table has:

| Column | Purpose |
|---|---|
| `id` | UUID primary key |
| `created_at` | set by the database |
| `updated_at` | updated on every change |
| `deleted_at` | soft delete (null = active) |

Tables holding user-owned data also have `owner_id` (and `tenant_id` where the app is multi-tenant). Audited entities add `created_by` / `updated_by`.

## Soft delete

- `DELETE` endpoints soft-delete by default (`deleted_at = now()`).
- Every query on a soft-deletable table filters `deleted_at IS NULL` through the repository, never by hand in a service.
- Hard delete only where the entry says so (e.g. personal-data erasure), and it is audited.

## Ownership and access

- Every repository method on an owned table takes the caller's `Scope` (from `authorize`) as its first parameter and filters with `ownerFilter(scope)`: `findOwned(scope, id)`, never `findById(id)` followed by a check in the route handler. There is no unscoped query method.
- `owner_id`, `tenant_id`, `created_by` are set from `scope.actor`, never from input.
- This is what makes the `data-owner` boundary hold even if a route forgets a check. Full design: `AUTHORIZATION.md`.

## Transactions

- Use a transaction whenever one request changes more than one row or table, through the transaction helper in `src/core/db`.
- Keep transactions short; no outbound HTTP calls inside a transaction.
- Concurrent updates that matter use optimistic locking (a `version` column) and return 409 on conflict.

## Indexes

- Index every foreign key and every column used in a frequent filter or sort.
- Add the index in the same migration as the query that needs it.

## Personal data

- Store only the personal fields the entry's `pii` boundary lists.
- Restricted data (see `LOGGING-AND-PII.md`) is encrypted at rest at column level where the database supports it, or not stored.
- Retention and erasure follow the entry.

## Seed and test data

- Seed data is fake, generic and committed only for local and test use (`test-user-a`, `test-user-b`, `test-admin`).
- Never copy production data to a laptop or into tests.
