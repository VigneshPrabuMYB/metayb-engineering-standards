# Jobs and machine callers

Principles: [1](../principles.md#1-deny-by-default) deny by default, [2](../principles.md#2-authorise-every-record) authorise every record, [3](../principles.md#3-authentication-meets-one-standard-however-its-built) authentication meets one standard, [5](../principles.md#5-validate-all-input-at-the-boundary) validate all input at the boundary, [6](../principles.md#6-minimal-data-out) minimal data out, [8](../principles.md#8-explicit-limits) explicit limits.

This page covers callers with no user, and work with no caller:

- scheduled jobs triggered from outside;
- webhooks the app receives and webhooks it sends;
- device agents and other services that call the app.

## Major changes from current practice

- **No job or webhook endpoint is public.** A machine caller's route is never marked `public` in the route table. A cron route with no key can be triggered by anyone.
- **Jobs go through authorization like any user.** A background job runs as an explicit system actor, `{ id: 'system:<job>', roles: ['system'] }`, with its own policy rows. Nothing bypasses `authorize` (`AUTHORIZATION.md`).
- **Each scheduled job runs once at a time,** however many instances are running.
- **Every job states whose data it touches:** one tenant, or all of them on purpose.

## Recommended setup

These are recommendations. The project team decides.

### Scheduled jobs

- **An outside scheduler, such as Azure, calls an authenticated endpoint.**
  - This survives app crashes, keeps a run history and can retry.
  - In-process timers are acceptable only in small single-instance apps. A timer inside the app runs once in every instance and stops when the app stops.
- **The scheduler authenticates with a key:**
  - a long random value, kept in a secret store on both sides;
  - one key per caller;
  - sent in a header, never in the URL, because URLs end up in logs;
  - checked in core, never in a feature, and compared in constant time;
  - rotatable: accept the old and new key while switching.
- **The endpoint is declared in the route table with an action, never `public`.** Where the infrastructure allows, it's reachable only from the internal network.
- **The job runs as its system actor.** It gets a `Scope` from `authorize` like any request, and reads and writes only through the feature's repositories. Its policy row's grant states whose data it touches. A grant of `any` is audited like any other (`AUTHORIZATION.md`, section 7). Core logs the run under the job's actor ID.
- **Jobs have limits:** batch size, run time, and a defined result when a run fails halfway.
- **Jobs respond quickly and work afterwards,** so the scheduler's call doesn't time out.

### Running once at a time

| Way | How it works | When to use |
|---|---|---|
| **Lease row** (recommended) | A row per job that one run claims in a single atomic update, such as "mine until 10:15". The claim expires on its own if the run crashes. | Any job, any number of instances. It holds no database connection while the job runs. |
| **Transaction-level advisory lock** (`pg_try_advisory_xact_lock`) | PostgreSQL releases it automatically when the transaction ends. With Prisma, call it with tagged `$queryRaw` inside a transaction from `core/db`. | Only jobs short enough to run inside one transaction. |
| **Session-level advisory lock** (`pg_try_advisory_lock`) | Held *"until released or the session ends"*, and still held after a rollback. | **Avoid with connection pools.** A pooled session outlives the request, so a forgotten unlock keeps the lock indefinitely. Flagged by lint. |
| **One designated instance** | Only one instance runs jobs. | Only where the deployment guarantees it. |

**Make jobs idempotent as well,** so that running twice does no harm. It's the safety net under every option above.

### Webhooks you receive

Following OWASP's webhook guidance:

- **Core verifies the sender's signature over the raw request body, before parsing.** The feature never sees an unverified payload. Compare signatures in constant time.
- **Reject old or replayed deliveries** using the signed timestamp.
- **Process each event once,** keyed by its event ID, for example with a unique constraint in the database.
- **Validate the payload** with the route's Zod `body` schema after the signature checks out. Core does this, as for every route.
- **Respond quickly and do the work afterwards.**

### Webhooks you send

- **Sign every payload,** with a separate secret for each receiver, and include a timestamp.
- **Send only what the receiver needs.**
- **Retry with backoff,** and give up after a limit.
- **Send through `HttpClient` in `core/http`,** so the [external-services rules](08-calling-external-services.md) apply: allow-listed hosts, timeout, no redirects. If receivers can set their own URL, block internal addresses too.

### Device agents and services

- **Each device or service gets its own key,** which can be revoked on its own.
- **Least privilege:** each caller has its own role, and policy rows grant it only the actions it needs.
- **Every machine call is logged** by core under the caller's identity, through `core/logging`.

## What the project decides

- Which jobs exist, and whose data each one touches (its policy rows).
- How each job avoids running twice.
- Which webhooks the app receives and sends, using each vendor's own signature scheme for incoming ones.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] No job, trigger or webhook endpoint is public.
- [ ] Each machine caller has its own revocable key, sent in a header and compared in constant time.
- [ ] Incoming webhooks verify signatures over the raw body, reject replays and process each event once.
- [ ] Background jobs run as an explicit system actor with their own policy rows.

**Foundation**

- [ ] Each scheduled job runs once at a time, however many instances are running.
- [ ] Every job declares its data scope and logs under a named identity.
- [ ] Outgoing webhooks are signed and carry only what the receiver needs.

## Checks and tests

- **At startup:** core refuses to start if a route was added outside `defineRoutes`, or if an action has no policy row. A job's action with no policy row fails here.
- **Lint (the template's rules):** no session-level advisory locks (`pg_advisory_lock`, `pg_try_advisory_lock`).
- **Reviewed by `pre-pr-review`** (security section): webhook signatures checked over the raw body before parsing, replay and duplicate handling, keys compared in constant time, job limits and idempotency.
- **Tests:**
  - `[app][auth]`: the route-table test holds the explicit `PUBLIC_ROUTES` list, so a job or webhook route added to it shows up in review;
  - `[<feature>.<action>][auth]` for each job and webhook endpoint (their login differs from the app default): calls without a valid key or signature are refused, and a webhook with a bad signature is refused;
  - `[<feature>.<action>][roles]`: the `system` role can run the job's action, and user roles get 403.
