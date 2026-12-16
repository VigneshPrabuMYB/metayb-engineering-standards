# Reading and writing records

Principles: [2](../principles.md#2-authorise-every-record) authorise every record, [6](../principles.md#6-minimal-data-out) minimal data out.

This page is for anyone writing code that reads, lists, changes or deletes records. Which endpoints a caller may use at all is covered in the [endpoint area](03-who-may-call-an-endpoint.md). The full design is in `AUTHORIZATION.md`; database conventions are in `DATA-AND-DATABASE.md`.

Paths below are inside `apps/api/`.

## Major changes from current practice

- **Every request for a record is checked against who may see it.** Being allowed on an endpoint must never mean any record can be fetched by changing the ID in the URL. That gap is the most common VAPT finding.
- **One data layer is required.** Every query on an owned table goes through the feature's repository, which applies the caller's scope. There is no unscoped `findById`.
- **Responses name their fields.** Whole database rows don't go back to the client.

## Recommended setup

- **One data layer.** Route handlers and services don't call the database client directly. They call the feature's repository (`src/modules/<feature>/<feature>.repository.ts`). Every repository method on an owned table takes the caller's `Scope` as its first parameter, such as `get(scope, noteId)`, and goes through `ScopedAccess` in `src/core/db`, which adds the filter from `ownerFilter(scope)`. That gives one place to write, check and review the rule, instead of every route.
- **The scope comes from the policy.** The route's action and the caller's role give a grant: `own` (records the caller owns), `tenant` (records in the caller's tenant) or `any` (all records). Features never build the owner or tenant filter themselves.
- **Writes are checked too,** not just reads. A common miss is checking `GET` but not `PUT`, `PATCH` or `DELETE` for the same ID. Updates and deletes use the same scoped query.
- **Lists, search, counts and exports apply the same rule,** so totals and pages don't leak records the user can't see.
- **The owner and tenant come from the verified caller,** never from the request. Creates set `ownerId` (and `tenantId`) from the scope. A request containing an owner field, such as `ownerId`, `tenantId` or `createdBy`, is rejected with 400 by the strict schema.
- **Wider access is a deliberate decision.** If some roles may see all records (for example, a portal where certain staff may view every project), give that role the `any` grant for that action in the policy, so it is checked like any other. Every use of an `any` or `tenant` grant on a record the caller doesn't own is written to the audit channel automatically, reads included.
- **Someone else's record returns 404,** identical to a record that doesn't exist, so the response doesn't confirm that the record exists.
- **Responses are shaped explicitly,** by selecting named columns or mapping to a response object, so password hashes, internal flags and other users' details never leave by accident. The fields are the ones listed in the entry's **Response** in `APPLICATION.md`.
- **Transactions contain database work only.** Outside calls, file work and slow calculations happen before the transaction opens. The transaction exists to write several things at once, so keep it short. Every open transaction holds a database connection until it ends, so long transactions exhaust the pool.
- **IDs in URLs are UUIDs** (`API-DESIGN.md`). That makes probing harder, but it isn't the protection: guessable IDs are only a problem when the access check is missing, and the check is the fix.

The template's database default is Prisma. A project using another ORM or query builder, such as Drizzle or Sequelize, keeps the same shape: one repository per feature, the scope first in every method, the filter from `ownerFilter(scope)`, and parameterised queries.

### Why not database row-level security

Node apps share a pool of database connections between requests. If the tenant is set on a connection for its whole session, the next request that borrows that connection inherits it. Published measurements show a large share of requests seeing another tenant's data that way. Setting the tenant inside each transaction avoids this, but each request then holds a connection for longer, and the setup is easy to get wrong. So we use the app-level rule in the data layer instead.

## Company defaults

- One repository per feature; every method on an owned table takes `Scope` first.
- Record outside the scope → 404, identical to not found.
- Owner fields set by the server, rejected in input.
- Wider access (`any`, `tenant`) audited, reads included.
- UUIDs in URLs.

## What the project decides

- **Its ownership model:** per user, per team, per organisation, or a hierarchy, such as a manager seeing their reports' records. The template is single-tenant; multi-tenant projects use the `tenant` grant.
- **Which roles get wider access,** in each feature's policy.
- **Which fields each screen needs,** in each entry's **Response**.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly audit.

**Must**

- [ ] Every request that names a record by ID is checked against who may access it.
- [ ] Updates and deletes are checked the same way as reads.
- [ ] Lists, searches, counts and exports apply the same rule.
- [ ] The owner and tenant come from the verified caller; owner fields in a request are rejected.
- [ ] A record outside the caller's scope returns the same 404 as a missing record.
- [ ] Wider access is a deliberate grant in the policy.
- [ ] Responses return named fields only.

**Foundation**

- [ ] The database client is used only in `src/core/db` and the features' repositories.
- [ ] Every repository method on an owned table takes `Scope` first and filters with `ownerFilter(scope)`.
- [ ] Every use of an `any` or `tenant` grant on a record the caller doesn't own is audited.

## Checks and tests

- **Per-operation tests** (run by `npm run verify`):
  - `[<feature>.<action>][data-owner]`: `test-user-b` can't read or change `test-user-a`'s record through path, query or body IDs (404); lists never include it; a body containing `ownerId` is rejected;
  - `[<feature>.<action>][roles]`: a role with `any` can reach another user's record, and an audit record is written;
  - `[<feature>.<action>][response]`: only the entry's **Response** fields come back.
- **App-level test** in `apps/api/test/app/`, `[app][abuse]`: "not found" and "not yours" responses are identical.
- **Unit tests** in `src/core/db` and `src/core/auth` for `ScopedAccess`, `ownerFilter` and the audit hook.
- **The template's lint rules:** database clients, drivers and ORMs (all common ones, Drizzle and Sequelize included) are imported only in `src/core/db` and `*.repository.ts` files.
- **Reviewed by `pre-pr-review`** (security section): a repository method on an owned table without `Scope` first, a raw query that skips `ownerFilter`, an owner field taken from input, a new `any` grant, and a 403 where the entry needs "not yours" to look like "not found".
