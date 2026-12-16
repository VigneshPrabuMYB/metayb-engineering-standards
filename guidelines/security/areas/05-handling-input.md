# Handling input

Principle: [5](../principles.md#5-validate-all-input-at-the-boundary) validate all input at the boundary.

This page is for anyone writing code that accepts data from outside: request bodies, query strings, route parameters and headers. Other areas cover the rest: [files](07-files.md), [responses from other systems](08-calling-external-services.md), [webhooks](09-jobs-and-machine-callers.md), and [showing user content in pages](06-front-end-work.md).

## Major changes from current practice

- **Every entry point validates,** including query strings and route parameters, not just request bodies. In the template, core does this from the route table; a feature cannot skip it.
- **Unknown and read-only fields are rejected with a 400,** not silently dropped.
- **No SQL is built by pasting request data into query text.**

## Recommended setup

These are recommendations. The project team decides. The template already follows them.

**Validate with Zod, in core, from the route table**
- Each route in `defineRoutes([...])` declares Zod schemas for `params`, `query` and `body`. Core validates them after login and the policy check, and before the handler runs (`apps/api/src/core/validation`).
- Handlers never see Express's `req`. They get only the parsed values core passes them.
- Invalid input gets a 400 `invalid_request`. Its `details` list field names and issue codes, never the rejected value (`API-DESIGN.md`).
- Text with a NUL character or a lone UTF-16 surrogate is refused in core with the issue `invalid_character`. PostgreSQL cannot store the first (it was a 500, found by the ZAP scan) and would silently change the second.
- A route that needs a request header (for example `Idempotency-Key`) declares a `headers` schema over those header names only (lower case). Core validates it (400) and passes the parsed values; every other header stays invisible to features (decided 2026-12-14).

```ts
// apps/api/src/modules/notes/notes.schemas.ts
export const createNoteBody = z.strictObject({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(10_000),
});

export const listNotesQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
  sort: z.enum(['createdAt', '-createdAt']).default('-createdAt'),
});
```

**Strict schemas**
- **Use `z.strictObject` for request input** (body, query, params, headers schema). Unknown fields are rejected with a 400. This blocks mass assignment, such as a sneaked-in `"role": "admin"`, and tells the caller about the mistake instead of hiding it.
- **Data from vendors is typed, not strict** (outbound-call responses, incoming webhook payloads; decided 2026-12-14): a Zod schema with exact types for the fields the app uses; unknown fields are dropped and never passed on. Strict would break the day a vendor adds a field.
- **Read-only and owner fields are rejected too:** `id`, `createdAt`, `ownerId`, `tenantId`, `createdBy`. The server sets them from the caller (`AUTHORIZATION.md`, rule 6).
- **Prefer Zod's own primitives over custom validation.** Zod covers types, formats, lengths, ranges, enums and URLs well. Write custom code only where Zod has nothing.
- **Business rules can stay inside Zod too.** Use `.refine()` for a single condition, or `.superRefine()` for several issues, rather than validating separately afterwards.
- **Query strings arrive as text.**
  - Use `z.coerce.number()` for numbers.
  - Use `z.stringbool()` for true/false flags. By default it accepts `true/1/yes/on/y/enabled` and `false/0/no/off/n/disabled`, and both lists can be customised.
  - Avoid `z.coerce.boolean()`: it turns any non-empty text, including `"false"`, into `true`.

**Strict contracts, at every boundary**
- **Every API has a Zod contract,** not only third-party ones. Whatever `apps/web` sends to `apps/api` passes through Zod. Whatever `apps/web` receives from the API, or from any outside API, is validated with Zod too. Front end and back end each check what they receive, as if they were separate teams.
- **Contracts are strict.** A field is optional or nullable only when it genuinely can be missing or null. A schema that makes every field optional or nullable passes almost anything, so it validates nothing.
- **Use precise types** where they exist (enums, formats, ranges), not plain strings.

**Queries**
- **Use the ORM's query builder.** The template default is Prisma, used only in the feature's repository through `apps/api/src/core/db` (`DATA-AND-DATABASE.md`).
- **Raw SQL uses Prisma's tagged `$queryRaw` or `$executeRaw`.** The template literal sends values as parameters. Raw SQL lives only in a repository, with a comment explaining why.
- **`$queryRawUnsafe`, `$executeRawUnsafe` and `Prisma.raw` are banned by lint.** They insert text without escaping.
- **If the project swaps the ORM** (allowed, see `STANDARDS.md`), the same rule holds:
  - In Drizzle, the `sql` template sends values as parameters. `sql.raw()` takes constants only and is flagged by lint; `pre-pr-review` checks each use.
  - In Sequelize, use `bind`, not `replacements`.
  - In Mongoose, turn on `sanitizeFilter`, which is off by default.
- **Sort and column names chosen by the user** can't be parameters: parameters are values, not names. Validate them with `z.enum([...])` and map them to the ORM's fields (in Prisma, an `orderBy` object), so the user only ever picks from your list. Unknown sort or filter names get a 400.

**Redirects**
- **A "where to go next" URL from the request** (such as `?next=` or a return address after sign-in) is limited to a path on your own site: it starts with `/`, not `//`. Otherwise it must match a fixed list of allowed domains.
- This stops attackers sending links on your real domain that redirect users to a fake login page.

**Code from input**
- **No regular expression is built from user input.**
- Fixed patterns are checked for slow cases (ReDoS) by lint.
- No `eval`, `new Function`, or shell commands built from input.

## What the project decides

- Its schemas and business rules.
- Which redirect destinations are allowed.
- Any raw SQL, written with the parameterised helpers only.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] Every body, query string, route parameter and used header is validated against a schema.
- [ ] The back end validates every request against a strict contract.
- [ ] No contract makes fields optional or nullable unless they genuinely are.
- [ ] Unknown and read-only fields are rejected with a 400.
- [ ] No query text is built by pasting in input; raw-SQL helpers never receive input.
- [ ] User-chosen sort and column names come from an allow-list.
- [ ] Redirect destinations are checked.
- [ ] No regular expression is built from input.

**Foundation**

- [ ] The front end validates every response from the back end or an outside API against its contract.

## Checks and tests

- **At startup:** core refuses to start if a route was added outside `defineRoutes`, so no route escapes validation.
- **Lint (the template's rules):**
  - `$queryRawUnsafe`, `$executeRawUnsafe` and `Prisma.raw` are banned;
  - string-built queries, and `sql.raw()` with anything but a constant, are flagged;
  - ReDoS: `eslint-plugin-regexp` (`no-super-linear-backtracking`, `no-super-linear-move`);
  - regular expressions from input: `eslint-plugin-security` (`detect-non-literal-regexp`);
  - `eval`, `new Function` and shell commands from input: `no-eval`, `no-implied-eval`, `no-new-func`, `detect-child-process`.
- **Reviewed by `pre-pr-review`** (security section): schemas that make everything optional, sort and column allow-lists, redirect checks, Sequelize `bind` where a project uses Sequelize.
- **Tests:**
  - `[<feature>.<action>][inputs]` per operation: unknown fields, read-only and owner fields, wrong types and injection strings each get a 400 or a safe result. Never a 500, and never a database error in the response.
  - `[app][errors]` proves the error format once for the whole app.
