# STANDARDS.md · The rulebook

The core rules every new Metayb project follows, and why. Details live in the other guideline files; exact formats live in `coding-standards/`; checks live in `guardrails/`.

## Why these standards exist

Each product currently gets 25–30 findings from external VAPT. Most come from three causes: every project re-implements risky concerns (auth, headers, errors) differently; APIs are built before anyone decides who may call them and whose data they touch; and tests come late. These standards remove those causes so the external VAPT **confirms** rather than **discovers**.

## Rules, not libraries

The standards fix **outcomes** (where each concern lives and what it must do) and the **checks** that prove them. They never require a library.

- Every library and tool the template ships is a **template default**: the web framework (Express), the ORM (Prisma), PostgreSQL, input validation (Zod), login (jose), security headers (helmet), the logger (pino), the test runner (Vitest), Lefthook, ESLint, Prettier, commitlint and dependency-cruiser.
- A project may swap any of them. The swap needs **no exception and no approval for the choice itself**, as long as every rule below still holds and its check still runs.
- Reviews of `src/core/**` judge whether the outcomes are met, never which library was picked.
- Where a rule needs a property, it states the property, never a package: for example an algorithm allowlist for tokens, or Argon2id or scrypt for passwords.
- To swap: change the code inside the owning `src/core/` folder, list that folder under `project_owned` in `.metayb.yml` (so `npm run standards:sync` stops updating it), update the generator's templates (project-owned), and note the swap in the project README. `src/core` is otherwise managed by the standards: fixes reach projects through `sync` (decided 2026-12-15).

## Two tiers

`.metayb.yml` sets the project's `tier`, decided at project creation by the pod lead and a standards-group member.

| Tier | For | What is lighter |
|---|---|---|
| `standard` | Anything client-facing or holding personal data | Nothing: every rule below |
| `lite` | Internal tools and prototypes with no client data and no personal data | Per operation only `data-owner` and `inputs` boundaries are required; the spec entry may be in the code PR; `pre-pr-review` and the ZAP scan are optional |

Both tiers use the same `src/core`, AI edit guards and Git hooks, and both run the app-level boundary tests. A lite project moves to standard before its first client release.

## Rule 1 · Specify before you build

Every piece of work has an `APPLICATION.md` entry that states its boundaries: each API operation (whose data, which roles, inputs, edge cases, response, anything that differs from the app defaults for login, limits, errors and abuse, and when relevant database, integrations, uploads, audit and personal data), and each page, background job, data change and integration with another system, with the boundaries of its kind. The pod lead approves a feature's entries in **one spec PR per feature**, which merges before the code PR. Lite: the entries may be in the code PR. See `APPLICATION-MD.md`.

*Why:* most logic-class VAPT findings (IDOR, broken access control) are decisions nobody made explicitly.

## Rule 2 · Test first

Boundary tests are written from the entry and fail before any code exists. Behaviour that is the same for every route (login required, global limits, error format, "not found" = "not yours") is tested **once at app level**; each operation tests its own `data-owner`, `roles`, `inputs`, `edge-cases` and `response`, plus anything where it differs from the app default. Code is done when every boundary test passes. See `TDD.md`.

*Why:* a boundary that is tested cannot silently regress.

## Rule 3 · One owner per concern

Each risky concern lives in exactly one folder under `src/core/`, and features reuse it:

| Folder | Owns | VAPT findings it prevents |
|---|---|---|
| `core/auth` | Authentication, tokens, `authorize(actor, action, resource)`, policies, scoped ownership filters (`AUTHORIZATION.md`) | Broken auth, IDOR, open endpoints, privilege escalation |
| `core/security` | Headers, CORS, cookies, CSRF, rate and request limits | Missing headers, loose CORS, cookie flags, brute force |
| `core/config` | The only code that reads env; validated at startup | Leaked secrets, debug mode in production |
| `core/logging` | The one logger, automatic redaction | Sensitive data in logs |
| `core/errors` | Typed errors, the one global handler | Stack traces, verbose errors |
| `core/db` | Connections, transactions, parameterised queries | SQL injection |
| `core/http` | Outbound calls: timeouts, retries, URL allowlist | SSRF, hanging calls |
| `core/validation` | Input schemas, unknown fields rejected | Injection, mass assignment |

Features (`src/modules/<feature>/`) import core only through `src/core/index.ts`, never import another feature's internals, and never import JWT, hashing, session, env, HTTP-client or database-driver libraries directly. `src/shared/` is pure helpers only. See `coding-standards/structure.md`.

*Why:* fix a concern once and it is fixed for every endpoint.

## Rule 4 · Deny by default

- Every route requires login. A public route is marked public and its reason is written in `APPLICATION.md`.
- Every non-public route names its action; a per-feature policy grants each role `own`, `tenant` or `any`; no row, no access.
- Every query on owned data is filtered by the caller's scope inside the repository. Wider access (`any`, `tenant`) is audited. See `AUTHORIZATION.md`.
- "Not found" and "not yours" return the same response, so IDs cannot be probed.
- Unknown and read-only input fields are rejected.

## Rule 5 · Secure defaults from day one

The template ships working starter code in `src/core/security`: security headers, cookie flags, CORS allowlist, rate and request limits, CSRF where relevant, and generic error responses. It is managed by the standards like the rest of `src/core`, so fixes arrive through `sync`; most defaults are settings (allowed origins, limits), changed in the environment without touching the code. It can't be listed as `project_owned`. *Weakening* a default (a looser header, CORS, cookie or limit setting) needs an approved exception (`governance/exceptions.md`: pod lead + standards-group member), so the standards group sees every weakened default.

*Why:* missing headers appear in about half of web VAPT reports; cookie flags in about a quarter.

## Rule 6 · Prove it locally before the PR

- **On every push**, the fast `pre-push` hook (≤ 60 s): branch name, lint, architecture rules, unit tests.
- **Before opening a PR:** `npm run verify` (all tests on PostgreSQL, coverage ≥ 80%, dependency audit, licence check), the `pre-pr-review` command and `npm run scan` (local ZAP). `pr-description` puts the results, the spec PR link and the `test:` commit SHA in the PR. Lite: `pre-pr-review` and the scan are optional.

See `guardrails/README.md` and `harness/README.md`.

*Why:* a slow hook gets skipped; a fast hook plus one full local check before the PR gets run.

## Rule 7 · Same rules for every AI tool

Claude Code, Cursor and Codex all read the same `AGENTS.md`. AI-written code gets the same review as anyone's. Only approved tools, on company accounts, with the required settings (`governance/approved-tools.md`).

## Related guidelines

| File | Topic |
|---|---|
| `APPLICATION-MD.md` | Writing the spec |
| `TDD.md` | Test-first flow |
| `AUTHORIZATION.md` | Who may do what, to whose data |
| `API-DESIGN.md` | REST conventions |
| `LOGGING-AND-PII.md` | Logging and personal data |
| `ERROR-HANDLING.md` | Errors |
| `DATA-AND-DATABASE.md` | Database and migrations |
| `GIT-AND-SECRETS.md` | Commits and secrets |
| `REVIEW.md` | What reviewers look for |
