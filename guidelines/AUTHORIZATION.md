# AUTHORIZATION.md · Who may do what, to whose data

Status: **approved 2026-12-09** (PLAN R9; decisions A1–A6 in section 10). Mechanism updated for the Express template (PLAN R17, 2026-12-14): routes are declared in a route table instead of with decorators; the rules and decisions are unchanged. `src/core/auth` and `src/core/routing` are built to this design. Paths are inside the API workspace (`apps/api/`).

Broken access control is the most common logic-class VAPT finding: a user changes an ID and reads someone else's record (IDOR), calls an admin action as a normal user, or sets an owner field in a request body. These are decided here once, built once in `src/core/auth`, and every feature reuses them.

## 1. Rules

1. **Deny by default.** A request is refused unless a policy row explicitly grants the caller's role the action. No row, no access.
2. **One decision point.** Only `src/core/auth` decides access. Features declare *what* is allowed (a policy); they never compare user IDs or check roles by hand.
3. **Two layers, always both.** The action check (may this role do this at all?) runs before the handler. The ownership filter (which records?) runs inside the database query. A missing check in one layer is still caught by the other.
4. **"Not yours" = "not found".** A record outside the caller's scope gets the same 404 as a record that does not exist.
5. **Identity comes from the verified token only.** User ID, roles and tenant are never read from the body, query, headers or cookies.
6. **The server sets ownership fields.** `owner_id`, `tenant_id`, `created_by`, `updated_by` come from the caller, never from input; input containing them is rejected (`inputs` boundary).
7. **Access beyond your own data is audited.** Every use of an `any` or `tenant` grant on a record the caller does not own writes an audit record.

## 2. Concepts

| Term | Meaning |
|---|---|
| **Actor** | The verified caller: `{ id, roles, tenantId? }`. Built by `core/auth` from the token (the ID from `AUTH_USER_ID_CLAIM`, default `oid`, never email) or by a machine-caller verifier; there is no other way to get one. Public routes have no actor |
| **Role** | A name from the one role list in `src/core/auth/types.ts` (template: `user`, `admin`, and `system` for machine callers). Mapped from a token claim; unknown roles are ignored |
| **Action** | What is being done. **The action is the API id** from `APPLICATION.md` (`notes.get`, `notes.create`), so each entry maps to exactly one policy row |
| **Grant** | What a role gets for an action: `own` (records the actor owns), `tenant` (records in the actor's tenant; multi-tenant projects only), `any` (all records; audited) |
| **Policy** | Per feature: action × role → grant. The `policy` of the feature's `defineFeature(...)` in `src/modules/<feature>/<feature>.feature.ts` (a long one may sit in `<feature>.policy.ts`) |
| **Scope** | The result of a successful check: which records this actor may touch for this action. Passed to the repository, which turns it into a `WHERE` clause |

## 3. The policy

```ts
// src/modules/notes/notes.policy.ts (or inline in defineFeature)
import type { PolicyRows } from '../../core/index.js';

export const notesPolicy: PolicyRows = {
  'notes.get':    { user: 'own', admin: 'any' },
  'notes.list':   { user: 'own', admin: 'any' },
  'notes.create': { user: 'own' },
  'notes.update': { user: 'own' },
  'notes.delete': { user: 'own', admin: 'any' },
};
```

- One row per API id; the row matches the entry's **Roles** field. A role not in the row is denied.
- The app rejects unknown roles, unknown grants, an action that is not an API id of the feature, and the same action twice, when it starts.
- Policy files are small and reviewed like code. Giving a role `any` is a security change: the pod lead checks it against the entry.

## 4. The contract (`src/core/auth`)

```ts
type Grant = 'own' | 'tenant' | 'any';
interface Actor { id: string; roles: string[]; tenantId?: string }
interface Scope { actor: Actor; action: string; grant: Grant }   // opaque to features
interface OwnedResource { ownerId: string; tenantId?: string }

authorize(actor: Actor, action: string): Scope;                            // action check
authorize(actor: Actor, action: string, resource: OwnedResource): Scope;   // action + this record
```

| Call | Returns | Throws |
|---|---|---|
| `authorize(actor, action)` | The widest grant among the actor's roles, as a `Scope` | `ForbiddenError` (403) if no role is granted the action; an unexpected error (500 `internal_error`) if the action has no policy row (a bug, logged) |
| `authorize(actor, action, resource)` | The `Scope`, after checking the record is inside it | as above, plus `NotFoundError` (404) if the record is outside the scope ("not yours") |

The second form is for records loaded some other way (e.g. a child record reached through its parent). Normal reads and writes don't need it: the repository applies the scope in the query.

## 5. Where each check happens

```
request
  │
  ├─ middleware (src/core/security) global rate limit per client IP → 429; body size → 413
  ├─ no route matches              no valid login → 401, valid login → 404 (error handler)
  │  (core runs the next four for every route in the table, src/core/routing)
  ├─ route rate limit              the route's own rateLimit, if any → 429
  ├─ login                         route not public and no valid token (or machine signature) → 401
  │                                builds the Actor from the verified token
  ├─ policy                        authorize(actor, route.action) → Scope, or 403
  ├─ validation                    params, query, body, declared headers (strict Zod) → 400
  ├─ Handler                       route({ action: 'notes.get', handler(input, { scope }) })
  ├─ Service                       business rules; passes Scope on; never checks roles or IDs by hand
  └─ Repository                    every method takes Scope first; adds owner_id / tenant_id filter
                                   record outside scope → no row → NotFoundError (404)
                                   'any'/'tenant' grant on a record not owned → audit record
```

At startup the app refuses a route that has neither an `action` nor a `public` reason (or both), an action without a policy row, a request schema that is not strict, and any route added to Express outside the table (A6).

```ts
// src/modules/notes/notes.feature.ts
export const notesFeature = defineFeature({
  name: 'notes',
  policy: notesPolicy,
  routes: ({ access }) => {
    const notes = new NotesService(new NotesRepository(access /* , db */));
    return [
      route({
        method: 'GET',
        path: '/notes/:id',
        action: 'notes.get',
        params: z.strictObject({ id: z.uuid() }),
        handler: ({ params }, { scope }) => notes.get(scope, params.id),
      }),
    ];
  },
});

// repository
findOwned(scope: Scope, id: string) {
  return this.db.note.findFirst({ where: { id, deletedAt: null, ...ownerFilter(scope) } });
}
```

- `ownerFilter(scope)` (from core) returns `{ ownerId: actor.id }` for `own`, `{ tenantId: actor.tenantId }` for `tenant`, `{}` for `any`. Features never build that filter themselves.
- **Every repository method on an owned table takes a `Scope` as its first parameter.** There is no unscoped `findById`. Creates set `ownerId` (and `tenantId`) from `scope.actor`.
- Lists use the same filter, so a list never contains other users' rows.
- Auditing of `any` / `tenant` access is done by the core helper that applies the scope, so a feature cannot forget it.
- **Public routes** (`public: '<reason>'`) have no actor and no scope. They are listed and justified in `APPLICATION.md`, listed in the `[app][auth]` test's public list, and return only data that is public by design.
- **Machine callers and background jobs** run as an explicit system actor (`{ id: 'system:<name>', roles: ['system'] }`) with their own policy rows. A webhook or service route names its verifier (`caller: '<name>'`: an HMAC signature over the raw body, or a service key, registered in `src/app.ts`) and still has an `action`. Nothing bypasses `authorize` (decided 2026-12-14).

## 6. Errors

| Situation | Status | Error |
|---|---|---|
| No token, invalid or expired token | 401 | `UnauthenticatedError` |
| Unknown route (any path or method), without a valid login | 401 | `UnauthenticatedError`: anonymous callers cannot map which routes exist (decided 2026-12-09) |
| Unknown route, with a valid login | 404 | `NotFoundError` |
| Role not granted the action | 403 | `ForbiddenError` (reveals nothing about any record) |
| Record does not exist, or exists outside the scope | 404 | `NotFoundError`, identical in both cases |
| Action has no policy row | 500 | `internal_error` with `errorId`; a bug, caught by the route-table test before merge |

## 7. Audit of wider access

When an `any` or `tenant` grant returns or changes a record the actor does not own, `core/auth` writes one audit record per request: actor ID, role used, action, resource type, record IDs (or count for lists), time, request ID. It goes to the audit channel of `src/core/logging` (`LOGGING-AND-PII.md`), never contains record contents, and cannot be turned off by a feature.

## 8. How the boundary tests use it

| Tag | Level | What the test proves |
|---|---|---|
| `[app][auth]` | App, once | Route-table test: only the routes on the explicit public list skip login; every other route answers 401 without a token; a route without an action or public reason, or an action without a policy row, stops the app; the app holds only table routes |
| `[app][abuse]` | App, once | For a sample owned resource, "not found" and "not yours" responses are identical |
| `[<id>][roles]` | Per operation | Each role in the policy row is allowed; each other seeded role gets 403. A role with `any` can reach another user's record **and** an audit record is written |
| `[<id>][data-owner]` | Per operation | `test-user-b` cannot read or change `test-user-a`'s record through path, query **or** body IDs (404); lists never include it; a body containing `ownerId` is rejected |

Seeded users: `test-user-a` and `test-user-b` have role `user`; `test-admin` has role `admin`. `src/core/auth` has its own unit tests for `authorize`, `ownerFilter`, `definePolicy` and the audit hook.

## 9. What reviewers and `pre-pr-review` look for

- A route without an `action` that is not `public`, an action without a policy row, or a new public route not justified in `APPLICATION.md`
- A role check (`roles.includes(...)`), user-ID comparison or `ownerId` filter written in a feature
- A repository method on an owned table without `Scope` as its first parameter, or a raw query that skips `ownerFilter`
- `ownerId`, `tenantId` or `createdBy` taken from request input
- A new `any` grant without a matching **Roles** line in the entry
- A 403 where the entry says "not yours" must look like "not found"

## 10. Decisions (approved 2026-12-09)

| # | Decision | Rejected alternative, and why |
|---|---|---|
| A1 | The action name is the API id: one policy row per `APPLICATION.md` entry | Coarser shared actions (`notes.read`): rows no longer map to entries, harder to review and generate |
| A2 | Role not granted → **403**; record outside scope → **404**. An entry may require 404 for a hidden endpoint | 404 for both: hides little (403 reveals no record) and makes role problems hard to debug |
| A3 | Every `any` / `tenant` access to a record not owned is audited, **reads included**; one audit record per request | Audit writes only: an admin browsing personal data would leave no trace |
| A4 | Audit records go to the audit channel of `src/core/logging` in v0.1 | An `audit_events` table from day one: more to build and retain now; a project can add it later without changing the rule |
| A5 | The `tenant` grant is defined now and used only by multi-tenant projects; the template is single-tenant | Leave tenancy out: cross-client leaks are the worst case to improvise later |
| A6 | A route without an action or a public reason **stops the app at startup** (originally `@Action()` / `@Public()`; a route-table entry since R17); the `[app][auth]` route-table test also checks it | Test only: an open endpoint runs until someone runs the test |
