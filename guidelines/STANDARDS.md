# STANDARDS.md · The rulebook

The core rules every new Metayb project follows, and why. Details live in the other guideline files; exact formats live in `coding-standards/`; checks live in `guardrails/`.

## Why these standards exist

Each product currently gets 25–30 findings from external VAPT. Most come from three causes: every project re-implements risky concerns (auth, headers, errors) differently; APIs are built before anyone decides who may call them and whose data they touch; and tests come late. These standards remove those causes so the external VAPT **confirms** rather than **discovers**.

## Rule 1 · Specify before you build

Every API has an `APPLICATION.md` entry that states its boundaries (who can call it, whose data, which roles, inputs, limits, edge cases, abuse, errors, response, and when relevant database, integrations, uploads, audit and personal data). The pod lead approves it in a **separate spec PR** before the code PR can merge. See `APPLICATION-MD.md`.

*Why:* most logic-class VAPT findings (IDOR, broken access control) are decisions nobody made explicitly.

## Rule 2 · Test first

Boundary tests are written from the entry and fail before any code exists. Code is done when every boundary test passes. See `TDD.md`.

*Why:* a boundary that is tested cannot silently regress.

## Rule 3 · One owner per concern

Each risky concern lives in exactly one folder under `src/core/`, and features reuse it:

| Folder | Owns | VAPT findings it prevents |
|---|---|---|
| `core/auth` | Authentication, tokens, `authorize(user, action, resource)` | Broken auth, IDOR, open endpoints |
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
- Every read or change of data goes through `authorize(user, action, resource)`.
- "Not found" and "not yours" return the same response, so IDs cannot be probed.
- Unknown and read-only input fields are rejected.

## Rule 5 · Secure defaults from day one

The template ships working starter code in `src/core/security`: security headers, cookie flags, CORS allowlist, rate and request limits, CSRF where relevant, and generic error responses. The project owns this code after creation. Changing a default needs an approved exception (`governance/exceptions.md`) and two pod-lead approvals.

*Why:* missing headers appear in about half of web VAPT reports; cookie flags in about a quarter.

## Rule 6 · Prove it locally before the PR

Before opening a PR the developer runs the local checks (Lefthook hooks, tests, `npm run scan`) and the AI review commands, and attaches the summaries. See `guardrails/README.md` and `harness/README.md`.

## Rule 7 · Same rules for every AI tool

Claude Code, Cursor and Codex all read the same `AGENTS.md`. AI-written code gets the same review as anyone's. Only approved tools, on company accounts, with the required settings (`governance/approved-tools.md`).

## Related guidelines

| File | Topic |
|---|---|
| `APPLICATION-MD.md` | Writing the spec |
| `TDD.md` | Test-first flow |
| `API-DESIGN.md` | REST conventions |
| `LOGGING-AND-PII.md` | Logging and personal data |
| `ERROR-HANDLING.md` | Errors |
| `DATA-AND-DATABASE.md` | Database and migrations |
| `GIT-AND-SECRETS.md` | Commits and secrets |
| `REVIEW.md` | What reviewers look for |
