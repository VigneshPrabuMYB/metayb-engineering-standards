# Business rules

Principles: [10](../principles.md#10-the-server-is-the-authority) the server is the authority, [2](../principles.md#2-authorise-every-record) authorise every record, [8](../principles.md#8-explicit-limits) explicit limits.

This page is for anyone implementing rules about money, quantities, approvals, workflow steps or limits: the logic that makes each project worth building. Who may call an action at all is in the [endpoint area](03-who-may-call-an-endpoint.md) and `AUTHORIZATION.md`.

Paths below are inside `apps/api/`.

## Major changes from current practice

- **Rules are enforced on the server,** in the feature's service. The interface may mirror them for a better experience, but the server decides. Testers bypass the interface and call the API directly.
- **The server never accepts a value the client calculated:** totals, prices, discounts, eligibility, status. The route's strict Zod schema doesn't list those fields, so a request that sends them is rejected with 400.

## Recommended setup

- **The server calculates.** The client sends what the user chose, such as an item and a quantity. The server works out the price, totals and discounts. Whether it computes them when reading or stores them when writing is the project's choice. Storing suits heavy or time-sensitive calculations; computing suits the rest.
- **Status changes are checked.** When a request changes a record's status, the server checks that the move is allowed from the current status, and that the caller may make it. Without this, an API that saves whatever status it's sent lets a requester approve their own request, jump straight to "paid", or reopen a closed record.

  ```
  draft ──► submitted ──► approved ──► paid
                └───────► rejected
  ```
- **Approvals check who is approving.** The approver's role must be granted the approve action in the feature's policy (`definePolicy`). Where the business allows it, recommend that the approver is not the person who made the request (separation of duties). Many apps have a single approver who also creates requests, so this is a recommendation, not a default.
- **Single-use and valuable actions are enforced on the server.** Coupons, payments, rewards, approvals and limits must hold even when the same request arrives many times at once. Testers don't click the button: they replay requests and send simultaneous copies with tools such as Burp Suite. Disabling a button is user experience, not protection. Reading and then writing in two separate steps doesn't protect you, and neither does a plain `SELECT` inside a transaction. Two approaches work, both inside the feature's repository, with the caller's scope applied:

  | | Conditional update | `SELECT … FOR UPDATE` |
  |---|---|---|
  | **Example** | `UPDATE coupons SET used = true WHERE id = ? AND used = false` | Transaction: lock row on read, decide, write, commit |
  | **Why it works** | A second update waits, then re-checks `WHERE` on the current row | The lock makes the second reader wait for the first commit |
  | **Suits** | Simple "check and change one thing" | Decisions needing several reads or logic first |
  | **Watch out for** | Check rows changed: 1 = apply, 0 = already used | Keep it short, no outside calls; lock rows in a consistent order |

  With Prisma (the template default), a conditional update is an `updateMany` with the condition in `where`; it returns the number of rows changed. A unique constraint, such as one use per coupon and order, also works: the database refuses the second row.
- **Decide how creating actions avoid harmless duplicates.** This one is about reliability, not security. A request can arrive twice: a double-click, a retry after the network drops, or a resubmit after a page refresh. The server can't tell a retry from a genuine second request by looking at it. Common approaches, each with trade-offs:

  | Approach | How it works | Pros | Cons |
  |---|---|---|---|
  | **Disable button** | UI blocks repeat clicks | Trivial | UX only: no help with retries, refreshes or replayed requests |
  | **Unique natural key** | E.g. one timesheet per person per week | Simple; database enforces it | Only where something exists once |
  | **Server-issued draft ID** | Server creates draft; submit does `draft → submitted` conditionally | Survives refresh; allows real repeats | Adds a draft step |
  | **Client key per form** | Form makes one key on open; server stores key → result | No draft step; used by Stripe | Lost on refresh unless saved; needs a key table |
  | **Derived key** | Hash of user + content within a time window | Survives refresh | Blocks real repeats in the window; guesses intent |
- **Put rules in one place on the server,** in the feature's service (`src/modules/<feature>/`), not spread across route handlers. Services receive the caller's scope and never check roles or compare user IDs by hand. In the template's workspaces, one shared Zod schema can serve both `apps/api` and `apps/web` for shape. Rules that depend on data stay on the server.
- **Limit actions that can be abused:** coupon attempts, redemption counts, repeated submissions. The global rate limit in `src/core/security` applies to every request; an action that needs a stricter limit sets its own, and its `APPLICATION.md` entry says so.
- **Admin actions** need a policy row granting the action, are recorded on the audit channel of `src/core/logging` (the entry's `audit` boundary), and capture a reason where the action affects others. Use of an `any` or `tenant` grant on a record the caller doesn't own is audited automatically by `src/core/auth`.

## What the project decides

- Its rules, workflows and states. This is the project's own business.
- Which actions need separation of duties, and how creating actions avoid duplicates.
- Which actions are limited, and how.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] Every rule the interface applies is also enforced on the server.
- [ ] The server calculates prices, totals, discounts and statuses, never trusting client-calculated values.
- [ ] Status changes are checked against the current status and the caller's permission.
- [ ] Approvals check the approver's permission.
- [ ] Single-use and valuable actions are enforced on the server, and hold under simultaneous requests.
- [ ] Admin actions are recorded.

**Foundation**

- [ ] Creating actions have a deliberate way of avoiding duplicates.

## Checks and tests

- **Per-operation boundary tests** (run by `npm run verify`): the project lists its sensitive flows in their `APPLICATION.md` entries, and tests check that:
  - `[<feature>.<action>][inputs]`: a request that sends a price, total, discount or status the client may not set is rejected with 400;
  - `[<feature>.<action>][edge-cases]`: a skipped or disallowed status step is refused;
  - `[<feature>.<action>][abuse]`: two simultaneous redemptions succeed only once;
  - `[<feature>.<action>][roles]`: only the roles in the policy row can approve.
- **App-level tests** in `apps/api/test/app/`: `[app][limits]` for the global rate limit.
- **`write-api-spec`** (its security self-check, while the entry is drafted) and **`pre-pr-review`** (security section, before the PR) review new rules against this page, because business logic can't be checked mechanically.
