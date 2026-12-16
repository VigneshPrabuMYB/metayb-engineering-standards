# Who may call an endpoint

Principles: [1](../principles.md#1-deny-by-default) deny by default, [10](../principles.md#10-the-server-is-the-authority) the server is the authority.

This page is for anyone adding an endpoint, changing who may use one, or managing roles and permissions. Which records a caller may see inside an endpoint is covered in the [records area](04-reading-and-writing-records.md). The full design is in `AUTHORIZATION.md`.

Paths below are inside `apps/api/`.

## Major changes from current practice

- **The back end enforces every permission.** Access rules that exist only in the front end leave the API underneath open: anyone with a valid login can call it directly, for example from Burp Suite. Front-end checks only decide what to display; the server decides what is allowed.
- **Routes are declared, not hand-wired.** Every route is a row in a feature's route table. A route added any other way stops the app at startup.
- **Permission changes take effect without waiting for a timer refresh:** on the next deploy for the policy, on the next token for roles in the token, and on the next request for roles or grants loaded from data.

## Recommended setup

- **Every feature declares its routes in a table** with `defineRoutes`, in `src/modules/<feature>/`:

  ```ts
  export const notesRoutes = defineRoutes([
    { method: 'GET', path: '/v1/notes/:id', action: 'notes.get', params: NoteIdParams, handler: getNote },
    { method: 'GET', path: '/v1/health', public: 'load balancer health check', handler: health },
  ]);
  ```

  Each row names either an `action` or a `public` reason, plus Zod schemas for `params`, `query` and `body`, and the handler.
- **Core mounts every table** (`src/core/routing/`) and runs the same steps, in this order, for every route:
  1. the global rate limit (429);
  2. login (401), skipped only for a route marked `public`;
  3. the policy check for the route's action (403);
  4. Zod validation of `params`, `query` and `body` (400);
  5. the handler.

  This makes routes closed by default. A feature can't change the order or skip a step.
- **The app refuses to start** if a route was added any other way, or if a route's action has no policy row.
- **The permission is the action, and the action is the API id** from `APPLICATION.md` (`notes.get`, `notes.create`). Each feature's `<feature>.policy.ts` (`definePolicy`) grants each role `own`, `tenant` or `any` for each action. No row, no access. Being logged in isn't enough on its own.
- **Code never compares role names or user IDs by hand.** It names the action; `src/core/auth` decides. For example, a route declares `action: 'orders.approve'`, and nothing checks `role === 'manager'`.
- **Our default keeps the policy table in code,** so changing what a role can do is a reviewed code change. A project that needs runtime role management may load grants from data instead, keeping the same rules: the action is the API id, a role without a grant is denied, grants are only `own`, `tenant` or `any`, and an action with no grant for any role is refused.
- **Public routes are few, explicit and justified.** A public route states its reason in the route table, is justified in its `APPLICATION.md` entry, and is listed in `PUBLIC_ROUTES` in the app-level route test. Review every addition to that list: a public route is open to the world.
- **Responses are consistent:** 401 when not signed in, 403 when signed in but the role isn't granted the action, 404 for a record outside the caller's scope (identical to "not found"). Unknown routes answer 401 without a valid login and 404 with one, so anonymous callers can't map the API.
- **Callers that aren't people** (schedulers, webhooks, services) are never on the public list. Jobs run as an explicit system actor with their own policy rows. See the [jobs and machine callers area](09-jobs-and-machine-callers.md).
- **Realtime connections** (websockets) check the login when the connection opens.
- **Projects that replace the route table** (for example with tRPC or oRPC procedures) apply the same rules through their procedure builders: public, signed-in, and permission-checked procedures, with the same startup refusal.

## Role and permission management

Who manages roles depends on the project: in the identity provider (for example Entra ID app roles), or in the app's own database. These rules hold in every project:

- **Nobody can raise their own role** or grant permissions they don't hold.
- **The last admin can't be removed.**
- **Every role or permission change is recorded** through the security-event function, such as `securityEvent()`.
- **Changes take effect quickly.** Roles and grants loaded from data take effect on the next request, and cached values are cleared when they change. Roles carried in the token take effect with the next token, so access tokens are short-lived.

## Company defaults

- Closed by default; open only through the reviewed public list, with a reason on each public route.
- The policy table in code, one row per action.
- 401, 403 and 404 used as above.

## What the project decides

- **Your roles,** from the one role list in `src/core/auth`, and **which grant each role gets** for each action. The actions themselves are the API ids, so the spec fixes them.
- **Which endpoints are genuinely public,** and why.
- **Who manages roles,** and whether grants stay in code or are loaded from data.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly audit.

**Must**

- [ ] Every route is behind the login check, except a short, reviewed public list.
- [ ] Every non-public route names an action, and that action has a policy row.
- [ ] No access rule exists only in the front end.
- [ ] Code checks actions, never role names or user IDs.
- [ ] Scheduler, webhook and service endpoints aren't public.
- [ ] Realtime connections check the login when they open.
- [ ] Unknown routes answer 401 without a valid login.
- [ ] Role changes follow the management rules above.

**Foundation**

- [ ] Every route is declared in a feature's route table, and the app refuses to start otherwise.
- [ ] Unauthenticated calls get 401; calls whose role isn't granted the action get 403.

## Checks and tests

- **At startup:** the app refuses to start with a route added outside a route table, a route with neither an action nor a public reason, or an action with no policy row.
- **App-level tests** in `apps/api/test/app/`, `[app][auth]` (run by `npm run verify`):
  - only the routes on `PUBLIC_ROUTES` skip login;
  - every non-public route answers 401 without a token;
  - every non-public route has an action with a policy row;
  - unknown routes answer 401 without a valid login and 404 with one;
  - the app refuses to start with an undeclared route or an action without a policy row.
- **Per-operation tests,** `[<feature>.<action>][roles]`: each role in the policy row is allowed, and every other seeded role gets 403. A public operation also has `[<feature>.<action>][auth]` tests.
- **The template's lint rules:** boundary test names carry their tags (`[app][auth]`, `[<feature>.<action>][roles]`).
- **Reviewed by `pre-pr-review`** (security section): role-name or user-ID comparisons in a feature, additions to the public list, and new `any` grants checked against the entry's **Roles**.
