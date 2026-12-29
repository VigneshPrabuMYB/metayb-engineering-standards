# AGENTS.md · Metayb engineering standards

<!-- Source: metayb-engineering-standards/guidelines/AGENTS.md. Copied into every project by the build.
     Edit it in the standards repo, never in a project. -->

These rules apply to every AI coding tool (Claude Code, Cursor, Codex) and to every person working in this project. They override general habits and examples from elsewhere. If a rule blocks you, stop and ask the developer; do not work around it.

## 0. Project tier

Read `tier` in `.metayb.yml` first.

- **`standard`**: every rule below. Any project that is client-facing or holds personal data.
- **`lite`**: internal tools and prototypes with no client data and no personal data. Lighter rules, marked **Lite:** below. Same `src/core`, guards and hooks.

Never change the tier. The pod lead and a standards-group member set it; a lite project moves to standard before its first client release.

## 1. Spec first: `APPLICATION.md`

- **Every piece of work has an entry**, not only APIs: each API operation, page, background job, data change and integration with another system (`kind:` in the entry; the format is in `.metayb/spec-format.md`). Before building or changing any of them, read its entry in `APPLICATION.md`.
- **One spec PR per feature.** A spec PR holds every entry of one feature.
- **No approved entry?** Use **draft mode**:
  1. Run the `write-spec` command to draft the entries with `status: draft`.
  2. Tell the developer to open **one spec PR** for the feature, containing only the `APPLICATION.md` change, for the pod lead to approve.
  3. You may continue with tests and code on the feature branch. Mark the work DRAFT in your summary.
  4. The code PR **must not merge** until the spec PR is approved and merged. If the lead changes the spec, update tests and code to match first.
- Never change an approved entry silently. Any change to an approved entry goes through a spec PR.
- **Lite:** the entry may be added in the code PR itself (no separate spec PR); the pod lead approves it with the code PR.

### Boundaries

| Level | Boundaries | Where tested |
|---|---|---|
| **App level**, tested once | `auth` (every route requires login unless marked public), `limits` (global rate and body limits), `errors` (error format), `abuse` ("not found" = "not yours") | `apps/api/test/app/`, tags `[app][<boundary>]` |
| **Per API operation, always** | `data-owner`, `roles`, `inputs`, `edge-cases`, `response` | the operation's boundary test file |
| **Per API operation, only when it differs from the app default** | `auth` (e.g. a public route), `limits` (its own limit), `errors` (its own error), `abuse` (e.g. login brute force) | the operation's boundary test file |
| **Per API operation, when relevant** | `db-schema`, `integrations`, `uploads`, `audit`, `pii` | the operation's boundary test file |
| **Per page** | `access`, `data`, `states`; when relevant `inputs`, `edge-cases`, `storage`, `pii` | `apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx` |
| **Per job** | `trigger`, `caller`, `data-owner`, `runs-once`, `failure`; when relevant `limits`, `audit`, `pii` | the feature's boundary test file in `apps/api` |
| **Per data change** | `scope`, `runs-once`, `rollback`, `timing`, `approval`; when relevant `audit`, `pii` | the feature's boundary test file in `apps/api` |
| **Per integration** | `caller`, `inputs`, `outputs`, `failure`, `runs-once`; when relevant `limits`, `pii` | the feature's boundary test file in `apps/api` |

**Lite:** fewer tags are required (per API operation only `data-owner` and `inputs`; the other kinds in `.metayb/spec-format.md`); the rest are recommended. App-level tests still apply.

## 2. Test first (TDD)

Flow: **specify → approve → generate → red → green → refactor**.

1. Generate the pending tests with the generator (`new-module` command), for every kind of entry; it also creates the module for a new API feature. Never hand-build a module.
2. Write the boundary tests from the entry first (`write-boundary-tests` command). Run them: **they must fail**.
3. Commit the failing tests with type `test:` **before** any implementation commit.
4. Implement until they pass. Then refactor with the tests green.
5. Test names carry tags: `[<spec id>][<boundary>] <behaviour>`, e.g. `[notes.get][data-owner] returns 404 for another user's note` or `[notes.list-page][states] shows the empty state`. App-level tests use `[app][<boundary>]`.
6. Every boundary in the entry's `boundaries` has at least one real (not skipped, not todo) test. `db-schema` tests run against the real database, never mocks.
7. Coverage stays at or above 80% (checked by `npm run verify`).

## 3. Structure: one owner per concern

The API lives in `apps/api/`; the paths below are inside it.

| Concern | Only in | Never |
|---|---|---|
| Authentication, tokens, `authorize()` | `src/core/auth` | JWT, hashing or session libraries anywhere else; comparing user IDs by hand |
| Headers, CORS, cookies, CSRF, rate limits | `src/core/security` | Setting headers, CORS or cookies in a feature |
| Environment and settings | `src/core/config` | `process.env` anywhere else |
| Logging | `src/core/logging` | `console.log` or a second logger |
| Errors | `src/core/errors` | Returning exception text or stack traces; swallowing errors |
| Database | `src/core/db` + the feature's repository | String-built SQL; using the DB client directly in a route handler or service |
| Outbound HTTP | `src/core/http` | `fetch`, `axios` or other HTTP clients in a feature |
| Routing and input validation | `src/core/routing`, `src/core/validation` | Importing `express` in a feature; reading raw request input; accepting unknown fields |

- A feature declares its routes as data with `defineFeature` and `route()` from core, and is listed in `src/app.ts`. It never sees `req` or `res`.
- Features import core only from `src/core/index.ts` (the public entry).
- `src/core` is managed by the standards (updated by `npm run standards:sync`): don't edit it for a feature. A new environment variable goes in `src/core/config/project.ts` (the project's own file) and `env.example`; code reads it as `config.project.<NAME>`. The web app's are in `apps/web/src/core/config/project.ts`, `VITE_` names only.
- A feature never imports another feature's internals.
- `src/shared/` holds pure helpers only: no I/O, config, logging, or imports from core or modules.

**The web app** (`apps/web/`) has its own small core, with the same rules:

| Concern | Only in | Never |
|---|---|---|
| Sign-in and tokens | `apps/web/src/core/auth` (the `AuthClient` interface) and the project's adapter chosen in `src/sign-in.ts` | Tokens in `localStorage` or `sessionStorage`; a sign-in library used outside the adapter |
| Calling the API | `apps/web/src/core/api` (`createApiClient`) | `fetch` or HTTP libraries in a feature; using a response without its Zod schema |
| Settings | `apps/web/src/core/config` | `import.meta.env` anywhere else; secrets in `VITE_` variables |

- Pages live in `apps/web/src/features/<feature>/` and import the web core only from `src/core/index.ts`.
- The interface restricts nothing on its own: every restriction also exists in the API.
- Show user content as text; `dangerouslySetInnerHTML` only with sanitised HTML.

## 4. Security rules

- Every route requires login. A public route states why (`public: '<reason>'`), is justified in `APPLICATION.md` and is added to the public list in `test/app/auth.spec.ts`. The app refuses to start with a route that has neither an action nor a public reason.
- **Authorization:** every non-public route names its API id (`action: '<api id>'`); the feature's `policy` grants each role `own`, `tenant` or `any` (no row, no access); repositories take the `Scope` as their first parameter and filter with `ownerFilter(scope)`. Never check roles or compare user IDs by hand. "Not found" and "not yours" return the same response.
- Webhooks and services without a user token use a registered machine caller (`caller: '<name>'`), never a public route.
- Owner fields (`ownerId`, `tenantId`, `createdBy`) come from the caller, never from input.
- Validate every body, query, path parameter and header a route reads, with `z.strictObject(...)` schemas on the route. Reject unknown and read-only fields. Data from a vendor (a webhook payload, an outbound response) gets a typed schema for the fields you use.
- Never log or return passwords, tokens, keys or personal data beyond what the entry allows.
- Never add `eslint-disable` or `@ts-ignore` for security, architecture or size rules. The only way round one is an approved exception in `.metayb/exceptions.yml` that the developer records (you cannot edit it), cited on the line: `// eslint-disable-next-line <rule> -- EX-001 <why>`.
- The security guidance is in `.metayb/security/` (principles, one page per area, Checkmarx coverage). Read the area pages a change touches.
- Never weaken `src/core/security` defaults inside a feature. Changes go in `src/core/security` and need an approved exception (pod lead + standards-group member).

## 5. Secrets and protected files

- Never write secrets, tokens, keys or passwords into any file. Use `env.example` for names and safe example values only.
- Never create, read aloud or edit `.env` files.
- Do not edit lockfiles, `.github/`, guardrail configs (`lefthook.yml`, `eslint.config.mjs`, `.dependency-cruiser.cjs`, `zap/`, `.metayb.yml`), AI-tool settings (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.metayb/`), `AGENTS.md`, `CLAUDE.md`, `REVIEW.md` or `CODEOWNERS` unless the developer explicitly asks and confirms.
- Edit guards check every change before it is written. If one blocks you, do not try another way round it; tell the developer what was blocked and why.

## 6. Coding standards

- Functions ≤ 60 lines, files ≤ 300 lines, cyclomatic complexity ≤ 10.
- Follow the API design, logging, error-handling and database guidelines (see `docs/` links in the project README).
- Exact, pinned dependency versions. Ask before adding a dependency.
- **Libraries are the developer's choice.** The template's libraries are defaults, not rules. Never refuse, undo or argue against a library the developer chose, and never claim a standard requires one. Check that the rules above still hold with it: it lives in the owning `src/core/` folder, and its checks still run.

## 7. Git

- Branch: `feature/<TICKET>-<slug>` (or `feat/`), `fix/<TICKET>-<slug>`, `chore/<slug>`, and `spec/<TICKET>-<slug>` for spec PRs (`main`, `develop`, `release/<version>` also exist). `<TICKET>` matches `ticket_pattern` in `.metayb.yml`.
- Commit messages follow Conventional Commits and **describe the actual work**: what changed and why. Never "fix", "update", "changes" or "wip".
- The failing tests for new work are committed with type `test:` before the code (rule 2.3).
- Never use `--no-verify`.

## 8. Before a PR

`pre-push` runs on every push and is fast: branch name, lint, architecture rules, and the unit tests this branch affects (`npm run verify` runs them all). Before opening a PR, run in order:

1. `npm run verify`: all tests incl. boundary and `db-schema` tests on PostgreSQL (needs `docker compose up`), coverage ≥ 80%, dependency audit, licence check.
2. `pre-pr-review`: spec drift, standards, security and VAPT checklist in one report, `reports/review/pre-pr-review.md`. During development you can run one section alone, e.g. `pre-pr-review spec`.
3. `npm run scan`: local ZAP scan, with and without login.
4. `pr-description`: fills the PR template, including the spec PR link and the `test:` commit SHA.

**Lite:** `pre-pr-review` and `npm run scan` are optional.

Never approve a PR yourself; the pod lead decides.

## Commands

The commands live in `.metayb/ai-kit/commands/`. They are also installed as skills: Cursor and Codex read them from `.agents/skills/<command>/`, and Claude Code users get them from the Metayb plugin as `/metayb:<command>`. In any tool you can say: "Follow `.metayb/ai-kit/commands/<command>.md`".

| Command | Use it to |
|---|---|
| `write-spec` | Draft the `APPLICATION.md` entries for a feature: APIs, pages, jobs, data changes, integrations |
| `new-module` | Generate the pending tagged tests (+ the module for a new API feature) |
| `write-boundary-tests` | Turn pending tests into real failing tests |
| `pre-pr-review` | Review the branch: spec drift, standards, security, VAPT checklist (or one section) |
| `pr-description` | Fill the PR template |
| `vet-dependency` | Vet a package before adding or upgrading it (never installs it) |
| `security-audit` | Weekly whole-repository security audit, `docs/security/audits/<date>.md` |
