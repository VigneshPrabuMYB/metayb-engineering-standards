# REVIEW.md · What failure looks like here

<!-- Template. Copied into every project as REVIEW.md. Pod leads and code owners fill in and grow the
     project-specific sections. The AI review command (pre-pr-review) reads it. -->

This file tells reviewers, human and AI, what a bad change looks like in this project. Keep it short and concrete. When a VAPT finding or a bug escapes review, add a line here.

## Always a blocker

- An API without an approved `APPLICATION.md` entry, or a code PR merged before its spec PR
- A boundary in the entry without a real test, or no `test:` commit before the code
- A change to an app default (login, limits, error format) without updating the app-level tests in `test/app/`
- A non-public route without an `action` and a policy row, or a query on owned data without the caller's `Scope` (`AUTHORIZATION.md`)
- "Not yours" answered differently from "not found"
- A route that works without login and isn't marked and justified as public
- Auth, env, HTTP, database or header/cookie code outside `src/core/`
- A secret, token or `.env` file in the diff
- Stack traces, exception text or internal fields in a response
- Personal data logged, or returned beyond what the entry allows
- `eslint-disable` / `@ts-ignore` on a security or architecture rule without a cited, approved exception (`-- EX-NNN`)
- A schema change without a migration, or a constraint only in code

## Usually a blocker

- Function over 60 lines, file over 300 lines, complexity over 10
- Unpaginated list endpoint
- Outbound call without a timeout, or inside a DB transaction
- Swallowed error (`catch` that hides the failure)
- New dependency without a reason, or not pinned
- Vague commit messages

## Project-specific: high-risk areas

<!-- Pod lead: list the areas where a mistake costs most, and what failure looks like in each. -->

| Area | Path | What failure looks like | Extra reviewer |
|---|---|---|---|
| Authentication | `src/core/auth/**` | <!-- e.g. token accepted without audience check --> | Standards-group member |
| Security defaults | `src/core/security/**` | <!-- e.g. CSP relaxed, CORS origin added without exception --> | Standards-group member (via exception) |
| <!-- e.g. Payments --> | <!-- src/modules/payments/** --> | <!-- e.g. amount taken from client input --> | <!-- --> |

## Project-specific: known pitfalls

<!-- One line per lesson learned, with the date and source (VAPT round, incident, review). -->

- <!-- 2026-12-08 · VAPT round 1 · e.g. export endpoint returned other tenants' rows → always filter by tenant_id in the repository -->

## How AI review commands use this file

`pre-pr-review` reads this file and reports every match as a finding with `file:line` in `reports/review/pre-pr-review.md`. It never approves a PR.
