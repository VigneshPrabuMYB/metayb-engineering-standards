# ADD-A-STACK.md · What a new stack takes

A **stack** is a project template: a language and framework combination that `create` can start a project from. There is one today, **`express-react`** (Express 5 API + React 19 app, npm workspaces). This page says what a second one must provide, using `express-react` as the worked example, and what in the repository assumes there is only one.

`existing-node` is not a stack in this sense. It is an add-on kit, what `add` merges into an existing Node project. A kit for existing projects in another language is a separate piece of work (see the end of this page).

## Before starting

- **A real project needs it.** A stack is maintained for as long as any project uses it: every rule change, security fix and release is checked against it. Don't add one in case it's needed.
- **The standards group agrees, and it is recorded** as a revision in `docs/PLAN.md` §4 (as R17 did for `express-react`), with the stack's library choices. Libraries stay defaults, not requirements (R14).
- **It ships as a MINOR release**, with its own entry in `CHANGELOG.md`.
- **The outcomes don't change.** A new stack meets every rule in [`guidelines/STANDARDS.md`](../guidelines/STANDARDS.md) and [`AUTHORIZATION.md`](../guidelines/AUTHORIZATION.md) and passes the same kinds of checks. If the framework makes one impossible, that is a decision for the standards group before any code, not a quiet gap.

## What the stack must do

The template's core code has to make the secure way the only easy way, as `apps/api/src/core` does for Express:

| Outcome | How `express-react` does it |
|---|---|
| Deny by default: every endpoint needs login unless it states a public reason | The route table (`route({ action \| public })`); the app refuses to start with a route that has neither, or both |
| Every protected endpoint is authorized against a policy | `action: '<spec id>'` must have a row in the feature's `policy`; checked at start-up |
| A user only ever reaches their own records | Repositories take the caller's `Scope` first (`ScopedAccess`); "not found" and "not yours" look the same |
| Every input is validated strictly | Zod `.strict()` schemas for params, query, body and headers; unknown fields are refused with 400 |
| One error shape; no stack traces or internals | `src/core/errors` |
| Secure defaults | `src/core/security`: headers, CORS allowlist, cookies, CSRF origin check, global and per-route rate limits, body limits |
| Settings checked at start | `src/core/config` (Zod); no `process.env` outside it |
| Logging with redaction and request ids; an audit channel | `src/core/logging` (pino) |
| Outbound calls only to allowlisted hosts, with timeouts | `src/core/http` |
| Login through OIDC bearer tokens; a fake issuer for local work and tests | `src/core/auth`, `test-auth/` |
| Front end: tokens never in browser storage, API responses checked against schemas | `apps/web/src/core/auth`, `apps/web/src/core/api` |

Each outcome has tests: unit tests in core, app-level boundary tests (`test/app/`: `[app][auth|limits|errors|abuse]`), and a worked sample feature (`notes`) with approved `APPLICATION.md` entries and per-operation boundary tests, including `db-schema` against a real database.

## What each pillar provides for it

Folders named `<stack>` already exist for `express-react`. A new stack adds its own next to them.

| Pillar | Provide | For `express-react` |
|---|---|---|
| **Template** (hand-written) | The project: apps, core, tests, sample feature, `APPLICATION.md`, `README.md`, `.metayb.yml` (`stack: <stack>`, `standards_version` set at each release), `.metayb/exceptions.yml`, `docker-compose.yml`, `env.example` files | `templates/express-react/` |
| Guidelines | Stack-specific rules and paths. Today `guidelines/AGENTS.md` is written for `express-react` (route table, `src/core` paths); a second stack needs either its own `AGENTS-<stack>.md` or a stack section the build picks. **Decide this first.** The security area pages are mostly generic, with Express examples | `guidelines/AGENTS.md`, `AUTHORIZATION.md`, `security/` |
| Guardrails: lint | Banned imports by concern (database drivers, HTTP clients, `process.env`, logging outside core), the security rules, size limits, test-name rules; all locked against inline disables | `guardrails/lint/express-react/eslint.config.mjs` |
| Guardrails: architecture | Features depend on core's public entry only; no feature-to-feature imports; no cycles | `guardrails/arch/express-react/` (dependency-cruiser) |
| Guardrails: secure defaults | The core security code, copied into the template so projects get fixes by `sync` | `guardrails/secure-defaults/express-react/security/` |
| Guardrails: dependencies | Notes on the stack's packages; the policy and licence lists are shared | `guardrails/dependencies/express-react/README.md` |
| Guardrails: hooks, checks, ZAP | See "Hard-wired to one stack" below | `guardrails/hooks/`, `guardrails/checks/`, `guardrails/zap/` |
| Harness: generator | Spec entry → module files and one pending test per boundary | `harness/generator/express-react/` |
| Harness: kit entry | `templates.<stack>` in `harness/kit.json`: `copy` (pillar file → template path), `managedFolders`, `managedScripts`, `projectOwned` | `kit.json` `templates.express-react` |
| Coding standards | Formatter and test-runner configs (coverage 80%); `structure.md` and `testing.md` sections for the stack's layout | `coding-standards/format/express-react/`, `testing-config/express-react/` |
| Governance | The stack's core folders and config file names in the list of paths that need a standards-group review | `governance/sensitive-paths.md` |

Shared by every stack, unchanged: the AI commands (they read `.metayb.yml` `commands.*`), the edit guards, commitlint, the PR template, `.gitleaks.toml`, the exceptions register and its check, `test-auth/` (if the stack uses OIDC).

## Hard-wired to one stack today

Each needs a code change, with tests, before a second stack works:

| Where | What assumes `express-react` | Change |
|---|---|---|
| `harness/cli/metayb.mjs` | `create` always copies `templates/express-react` (`TEMPLATE`); `sync` sends every non-`existing-node` project to it (`kitOf`) | `create --stack <stack>`, defaulting to `express-react`; `kitOf` maps `stack:` in `.metayb.yml` to `templates/<stack>` |
| `guardrails/hooks/lefthook.yml` | `pre-commit` runs Prettier and ESLint; `pre-push` runs `npm run lint`, `npm run arch` and `check-unit-changed.mjs` | A per-stack hooks file in `kit.json` `copy`, or a stack-neutral one that runs `.metayb.yml` `commands.*` |
| `guardrails/checks/check-unit-changed.mjs` | npm workspaces and Vitest's `--changed` | Per-stack, or driven by `commands.test_unit` |
| `guardrails/checks/` dependency checks | npm: `package-lock.json`, `npm audit`, `node_modules` licences | Reusable as they are for any npm stack; another package manager or language needs its own versions of pinned, audit, licences and policy (still written in Node) |
| `guardrails/checks/check-todo-tests.mjs` | Test file names (`*.spec.ts`, `*.spec.tsx`) and `it.todo` | Patterns for the stack's test framework |
| `guardrails/zap/scan.mjs` | `apps/api`, `src/openapi.ts` from the route table, `npm run db:deploy -w apps/api` | Per-stack, or the stack provides the same entry points |
| `harness/commands/new-module.md` | `npm run gen` | Works as long as the stack's generator answers to `npm run gen` |
| `harness/build/test/assemble.test.mjs` | Checks copies, hooks and `managed.json` for `express-react` | The same checks for every stack in `kit.json` |
| `docs/SUPPORT.md` §7 | Message sources point at `express-react` folders | Add the stack's |

## Done when

1. `npm test` and `npm run check` pass, with the build tests covering the new kit.
2. In `templates/<stack>`: `npm run verify` is all PASS and `npm run scan` has no FAIL.
3. `create --stack <stack>` in a scratch folder gives a project that installs its hooks and passes `verify`; `sync` to a later build works.
4. The acceptance fixtures (one bad change per guardrail, `tests/fixtures/bad-changes`, M4) are caught on the new stack too.
5. Docs: the README's start table and `START-A-PROJECT.md` mention the stack; `SUPPORT.md` covers its messages; `CHANGELOG.md` has the entry.
6. Released as a MINOR version.

## Existing projects in another language

`add` handles Node projects with npm only. An add-on kit for another language (or for pnpm and Yarn) is an entry like `templates.existing-node` (`"addon": true`): its own `AGENTS-existing` rules, hooks file and dependency checks, plus `add` learning to recognise the project. The baseline approach stays the same: record what is there, and fail only on new problems.
