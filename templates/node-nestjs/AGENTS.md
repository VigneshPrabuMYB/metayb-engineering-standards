# AGENTS.md · Metayb engineering standards

<!-- Source: metayb-engineering-standards/guidelines/AGENTS.md. Copied into every project by the build.
     Edit it in the standards repo, never in a project. -->

These rules apply to every AI coding tool (Claude Code, Cursor, Codex) and to every person working in this project. They override general habits and examples from elsewhere. If a rule blocks you, stop and ask the developer; do not work around it.

## 1. Spec first: `APPLICATION.md`

- Before building or changing any API, read its entry in `APPLICATION.md`.
- **No approved entry?** Use **draft mode**:
  1. Run the `write-api-spec` command to draft the entry with `status: draft`.
  2. Tell the developer to open a **spec PR** containing only the `APPLICATION.md` change, for the pod lead to approve.
  3. You may continue with tests and code on the feature branch. Mark the work DRAFT in your summary.
  4. The code PR **must not merge** until the spec PR is approved and merged. If the lead changes the spec, update tests and code to match first.
- Never change an approved entry silently. Any change to an entry goes through a spec PR.
- Every entry covers these boundaries: `auth`, `data-owner`, `roles`, `inputs`, `limits`, `edge-cases`, `abuse`, `errors`, `response`; and when relevant `db-schema`, `integrations`, `uploads`, `audit`, `pii`.

## 2. Test first (TDD)

Flow: **specify → approve → generate → red → green → refactor**.

1. Create modules only with the generator (`new-module` command). Never hand-build a module.
2. Write the boundary tests from the entry first (`write-boundary-tests` command). Run them: **they must fail**.
3. Implement until they pass. Then refactor with the tests green.
4. Test names carry tags: `[<api id>][<boundary>] <behaviour>`, e.g. `[notes.get][data-owner] returns 404 for another user's note`.
5. Every boundary in the entry has at least one real (not skipped, not todo) test. `db-schema` tests run against the real database, never mocks.
6. Coverage stays at or above 80%.

## 3. Structure: one owner per concern

| Concern | Only in | Never |
|---|---|---|
| Authentication, tokens, `authorize()` | `src/core/auth` | JWT, hashing or session libraries anywhere else; comparing user IDs by hand |
| Headers, CORS, cookies, CSRF, rate limits | `src/core/security` | Setting headers, CORS or cookies in a feature |
| Environment and settings | `src/core/config` | `process.env` anywhere else |
| Logging | `src/core/logging` | `console.log` or a second logger |
| Errors | `src/core/errors` | Returning exception text or stack traces; swallowing errors |
| Database | `src/core/db` + the feature's repository | String-built SQL; using the DB client directly in a controller or service |
| Outbound HTTP | `src/core/http` | `fetch`, `axios` or other HTTP clients in a feature |
| Input validation | `src/core/validation` | Reading raw request input; accepting unknown fields |

- Features import core only from `src/core/index.ts` (the public entry).
- A feature never imports another feature's internals.
- `src/shared/` holds pure helpers only: no I/O, config, logging, or imports from core or modules.

## 4. Security rules

- Every route requires login. Public routes are marked public **and** justified in `APPLICATION.md`.
- Call `authorize(user, action, resource)` before reading or changing data. "Not found" and "not yours" return the same response.
- Validate every body, query and path parameter. Reject unknown and read-only fields.
- Never log or return passwords, tokens, keys or personal data beyond what the entry allows.
- Never add `eslint-disable` or `@ts-ignore` for security or architecture rules.
- Never weaken `src/core/security` defaults inside a feature. Changes go in `src/core/security` and need an approved exception.

## 5. Secrets and protected files

- Never write secrets, tokens, keys or passwords into any file. Use `env.example` for names and safe example values only.
- Never create, read aloud or edit `.env` files.
- Do not edit lockfiles, `.github/`, guardrail configs (`lefthook.yml`, `eslint.config.mjs`, `.dependency-cruiser.js`, `zap/`, `.metayb.yml`), AI-tool settings (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.metayb/`), `AGENTS.md`, `CLAUDE.md`, `REVIEW.md` or `CODEOWNERS` unless the developer explicitly asks and confirms.
- Edit guards check every change before it is written. If one blocks you, do not try another way round it; tell the developer what was blocked and why.

## 6. Coding standards

- Functions ≤ 60 lines, files ≤ 300 lines, cyclomatic complexity ≤ 10.
- Follow the API design, logging, error-handling and database guidelines (see `docs/` links in the project README).
- Exact, pinned dependency versions. Ask before adding a dependency.

## 7. Git

- Branch: `feature/<TICKET>-<slug>`, `fix/<TICKET>-<slug>`, `chore/<slug>`.
- Commit messages follow Conventional Commits and **describe the actual work**: what changed and why. Never "fix", "update", "changes" or "wip".
- The first commit for a new API uses the `test:` type (failing tests before code).

## 8. Before a PR

Run, in order: `sync-spec`, `standards-check`, `security-review`, `vapt-check`, then `npm run scan` (local ZAP). Each check writes `reports/review/<command>.md`. Then run `pr-description` to fill the PR template, including the spec PR link. Never approve a PR yourself; the pod lead decides.

## Commands

The commands live in `.metayb/ai-kit/commands/`. They are also installed as skills: Cursor and Codex read them from `.agents/skills/<command>/`, and Claude Code users get them from the Metayb plugin as `/metayb:<command>`. In any tool you can say: "Follow `.metayb/ai-kit/commands/<command>.md`".

| Command | Use it to |
|---|---|
| `write-api-spec` | Draft the `APPLICATION.md` entry |
| `new-module` | Generate a module + pending tagged tests |
| `write-boundary-tests` | Turn pending tests into real failing tests |
| `sync-spec` | Find where code and spec disagree |
| `standards-check` | Self-review against these standards |
| `security-review` | Deeper security review of the diff |
| `vapt-check` | Check each API against its entry and common VAPT findings |
| `pr-description` | Fill the PR template |
