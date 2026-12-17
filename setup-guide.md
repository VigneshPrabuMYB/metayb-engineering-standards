# Setup guide · metayb-engineering-standards

What this repository holds today, how to set it up and try it, and what is still to be built according to the plan.

- **State (2026-12-14):** version 0.1, in progress. Milestone **M1 done**. Milestone **M2 (the project template)**: steps 1–5 were built on NestJS and proved the design; revision **R17** then merged in the MYB Secure Development Toolkit and moved the template to **Express + React**. R17 phases **A (merge the toolkit)** and **B (Express API template)** are done; **C (React app)** and **D (the rest)** remain.
- **Source of truth:** [`docs/PLAN.md`](docs/PLAN.md). Section 3 lists the milestones ("M2 re-planned by R17" for the phases); section 4 lists revisions R1–R18, which override anything older. [`docs/HANDOFF.md`](docs/HANDOFF.md) is the reviewer's summary.
- **Scope:** standards for **new** projects only. CI, GitHub settings, CODEOWNERS and Docker images belong to **DevOps**; this repo makes no CI decisions and ships no CI workflow.

---

## 1. What this repository is

A set of engineering standards in five **pillars**, plus a ready-to-copy project **template** assembled from them.

| Pillar | Folder | Answers | Used by |
|---|---|---|---|
| 1. Guidelines | `guidelines/` | *How we work:* spec first, test first, structure, authorization, errors, logging, data, Git, and the **security guidance** (`guidelines/security/`: principles, 13 area pages, Checkmarx coverage map) | People and AI tools |
| 2. Guardrails | `guardrails/` | *What stops mistakes:* Git hooks, lint and architecture rules, dependency and TLS checks, secure-default code, AI edit guards, fake login service | The developer's laptop and AI tools |
| 3. Harness | `harness/` | *How the AI tools are set up:* the 7 commands (skills), guards and per-tool builds (Claude Code, Cursor, Codex) | AI tools |
| 4. Coding standards | `coding-standards/` | *Format:* layout, test layout, commit messages, branches, PR template, Prettier, Vitest, commitlint | Everyone |
| 5. Governance | `governance/` | *Who decides:* ownership, approvals, exceptions, versioning, approved tools | Standards group, pod leads, DevOps |

`templates/express-react/` is **partly generated**: `npm run build` (`harness/build/assemble.mjs`) copies the pillar files into it as listed in `harness/kit.json` (AGENTS.md, lint and architecture configs, the security defaults, the check scripts, the AI kit…). Edit the pillar file, never the template copy. `npm run check` fails if any copy is out of date. The rest of the template (`apps/api/src/core` except `security/`, the tests, the app files) is edited in place.

The template is **one repository with npm workspaces**: the Express 5 API in `apps/api` (PostgreSQL through Prisma) and a Vite + React app in `apps/web`. Libraries are **defaults, not requirements** (R14): a project may swap any library, as long as it lives in the owning `src/core/` folder and its checks still run.

---

## 2. Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | 24.9 or later (the template's `engines`) | Everything: app, scripts, hooks, build |
| npm | **11.10 or later** | Workspaces, the 15-day package wait (`min-release-age`) and the install-script allow-list (`allowScripts`) |
| Docker (Desktop or Engine) | current | PostgreSQL and the fake login service for `npm run verify` and local runs |
| Git | current | Hooks run on commit and push |
| **Gitleaks** | **8.20 or later** (8.19.x finds nothing in staged changes) | Secret scan in `pre-commit`; **commits fail without it** (decided 2026-12-09) |

Install Gitleaks once per machine:

```
winget install Gitleaks.Gitleaks      # Windows
brew install gitleaks                 # macOS
```

All scripts are Node.js/TypeScript, never bash, so everything runs the same on Windows and macOS.

---

## 3. Set up and check this repository

```
git clone https://github.com/VigneshPrabuMYB/metayb-engineering-standards.git
cd metayb-engineering-standards
npm test          # 93 tests: guards, checks, fake login service, build, lint/arch/commitlint configs
npm run build     # regenerate templates/express-react and the per-tool AI-kit builds
npm run check     # fails if a generated file is out of date
```

The lint, architecture and commitlint config tests use the template's installed packages and are skipped until they exist:

```
cd templates/express-react
CI=true LEFTHOOK=0 npm ci                    # macOS/Git Bash
$env:CI='true'; $env:LEFTHOOK='0'; npm ci    # PowerShell
```

> **Why `CI=true LEFTHOOK=0`:** Lefthook installs Git hooks into the surrounding repository on `npm install`. Inside this standards repo that would put hooks and a sample `lefthook.yml` here. Its install script skips only when **both** are set (`LEFTHOOK=0` alone is not enough). A real project is its own repository, so there the hooks install normally. `guardrails/checks/test/repo-safety.test.mjs` fails if it happens.

---

## 4. Try the template

A new project starts with the `create` command (R18). It copies `templates/express-react/` into a new folder, names the project, runs `git init` and `npm ci` (which installs the Git hooks):

```
npx github:VigneshPrabuMYB/metayb-engineering-standards#<tag> create billing-portal
# or, from a clone of this repository:
node harness/cli/metayb.mjs create billing-portal      # --no-install / --no-git to skip those steps
```

Then, inside the new project:

```
cp apps/api/env.example apps/api/.env     # local values only; never commit .env
docker compose up -d                      # PostgreSQL + fake OIDC issuer, localhost only
                                          # if 5432 is taken: DB_PORT=5434 docker compose up -d (and match DATABASE_URL)
npm run dev:api                           # http://localhost:3000/v1/health
cp apps/web/env.example apps/web/.env.local
npm run dev:web                           # http://localhost:5173: API status + sign in as a test user
npm run verify                            # everything, before every PR
```

**Sign-in is the project's choice.** The web app talks to sign-in through one interface, `AuthClient`. The template only ships `localDevAuth` (seeded test users from the fake issuer, local and tests only, refused in a production build). A project writes one adapter for its method (single sign-on, mobile or email OTP, password) in `apps/web/src/sign-in.ts`, following security area 02. Until it does, a production build of the web app stops at start with "No sign-in adapter".

**Before the first push**, the pod lead sets in `.metayb.yml`:

- `ticket_pattern`, the regex for the ticket key, e.g. `'[A-Z][A-Z0-9]+-[0-9]+'`. **`pre-push` fails for every branch until it is set.**
- `tier`: `standard` (client-facing or personal data) or `lite` (internal tools, no client or personal data). Set by the pod lead and a standards-group member.

Get a token for a seeded test user (`test-user-a`, `test-user-b`, `test-admin`):

```
curl -s -X POST localhost:4010/token -H 'content-type: application/json' -d '{"username":"test-user-a"}'
```

### Template commands (run from the repository root)

| Command | Does | Docker |
|---|---|---|
| `npm run test:unit` | Unit tests (also in `pre-push`) | no |
| `npm test` | All tests: unit, app-level, boundary (`db-schema` on PostgreSQL), smoke | yes |
| `npm run lint` | ESLint (cached) with the Metayb rules, every workspace | no |
| `npm run arch` | Architecture rules (dependency-cruiser) | no |
| `npm run format` / `format:check` | Prettier | no |
| `npm run verify` | All 12 checks with a PASS/FAIL summary to paste into the PR | yes |
| `npm run db:migrate -w apps/api` / `db:deploy` | Prisma migrations | yes |
| `npm run auth:dev` | Fake OIDC issuer without Docker | no |
| `npm run gen -- <api id> [--draft]` | Module + pending boundary tests from an `APPLICATION.md` entry | no |
| `npm run scan` | Local ZAP scan, without and with login; High/Medium fail | yes (+ about 2 GB free memory) |
| `npm run standards:sync -- <version> [--apply]` | Update the standards-managed files to a release; shows the plan first | no |

`npm run verify` runs: type check → lint → architecture → formatting → all tests with coverage ≥ 80% → no pending (`it.todo`) tests → exact pinned versions + lockfile (root and every workspace) → `npm audit` (high/critical fail) → licences (production dependencies) → dependency policy (banned packages, version floors) → TLS checking never switched off → exceptions register valid, none expired. It runs every step even after a failure and prints one summary.

### Git hooks (Lefthook, local only)

| Hook | Checks | Target |
|---|---|---|
| `pre-commit` | Gitleaks secret scan; blocked files (`.env`, build output, generated code, `node_modules`, files over 5 MB); Prettier on staged files (re-staged); ESLint on staged files | seconds |
| `commit-msg` | commitlint: Conventional Commit, subject 10–72 chars and not vague ("fix stuff" fails), optional `Refs: <TICKET>` matching `ticket_pattern` | instant |
| `pre-push` | Branch name; full lint; architecture; the unit tests affected since the base branch (`develop`, else `main`), only in the workspaces the branch touched; in parallel | ≤ 60 s: 37 s measured on Express (2026-12-15, a core change, 2.7 GB free); every unit test took 87 s |

Allowed branches: `feature/<TICKET>-<slug>`, `fix/<TICKET>-<slug>`, `spec/<TICKET>-<slug>`, `chore/<slug>`, `main`, `develop`, `release/<version>`.

Hooks can be skipped with `--no-verify`; that is why the PR template asks for the `verify` summary and the pod lead checks it.

---

## 4b. Add the standards to an existing project

For a Node project (npm, a Git repository) that was started before the standards. Run it on a clean working tree, on a `chore/` branch:

```sh
cd my-project
git switch -c chore/add-metayb-standards
npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.1 add
```

What it does:

- **Adds** `.metayb/AGENTS.md` (the rules for existing projects), the security guidance (`.metayb/security/`), the AI commands that fit (`write-spec`, `write-boundary-tests`, `pre-pr-review`, `pr-description`, `vet-dependency`, `security-audit`), the spec format (`.metayb/spec-format.md`) and the edit guards for Cursor and Codex, `lefthook.yml` (secrets, banned files, commit message, branch name), `commitlint.config.cjs`, the checks behind `npm run verify`, `.metayb.yml` (`stack: existing-node`) and `.metayb/exceptions.yml`.
- **Keeps the project's own:** structure, formatting, lint, scripts and dependencies. `AGENTS.md` and `CLAUDE.md` get a pointer to `.metayb/AGENTS.md` at the top; a PR template or AI hook file the project already has is kept and never synced. `.npmrc` gets the 15-day wait and exact versions only for keys it doesn't set.
- **Records the baseline:** problems the project already has (loose versions, vulnerable or banned packages, licences, TLS settings, pending tests) go into `.metayb/baseline.json`. They show as warnings; only new ones fail. The file can only shrink.
- **Stops, changing nothing,** when the project isn't a Git repository, uses Yarn or pnpm, has Husky or Lefthook hooks, already has the standards, or has a script named like one the standards need (`verify`, `check:*`, `standards:sync`).
- `npm run verify` runs the project's own `typecheck`, `lint` and `test` scripts where they exist (`SKIP` where not), then the dependency checks.
- Updates come with `npm run standards:sync -- <version>`, like template projects.

## 5. What is in place (done)

### M1 · Foundation ✅

| Area | What exists |
|---|---|
| Guidelines | `AGENTS.md` (rules for every AI tool and person, with `lite` tier), `STANDARDS.md`, `TDD.md`, `APPLICATION-MD.md`, `API-DESIGN.md`, `ERROR-HANDLING.md`, `LOGGING-AND-PII.md`, `DATA-AND-DATABASE.md`, `GIT-AND-SECRETS.md`, `REVIEW.md` |
| AI edit guards | `block-secrets` (refuses edits that add secrets or touch `.env`) and `protect-files` (lockfiles, `.github/`, guardrail configs, AI settings, `AGENTS.md`…), wired into each tool's pre-edit hook |
| Coding-standards docs | `testing.md`, `git.md`, `metayb-yml.md`, `structure.md`, `naming.md` |

### M2 steps 1–5 (on NestJS) ✅

Docs aligned to the revisions (commands 8 → 5, tiers); `guidelines/AUTHORIZATION.md` approved (decisions A1–A6); `src/core`, secure defaults, fake issuer; hooks, lint, architecture, format, commitlint, `npm run verify`; app-level boundary tests. All of it was carried over to Express in phase B. The NestJS template is in Git history at commit `6f3effe`.

### R17 phase A · the toolkit merged in ✅

| Area | What exists |
|---|---|
| Security guidance | `guidelines/security/`: README index, 11 principles, 13 area pages (app setup and logging, login and sessions, who may call an endpoint, reading and writing records, input, files, outbound calls, jobs and machine callers, links, configuration, dependencies, front end…), Checkmarx coverage map. Copied to `.metayb/security/` in every project |
| Security lint rules | 13 patterns (CSP off, body limit ≥ 1 MB, `trust proxy` true, MD5/SHA-1, string-built SQL, `sql.raw`, multer without limits, TLS off, session advisory locks, Host header, `process.env` destructuring, `Math.random`) plus `eslint-plugin-security` and `eslint-plugin-regexp` (ReDoS); none can be disabled inline |
| Dependency safety | `check:deps-policy` (banned packages, version floors, names that shadow Node built-ins), `check:tls`, `.npmrc` with a **15-day wait** for new versions and exact versions; install scripts only from an allow-list |
| AI commands (7) | `write-spec` (every kind of work, with a security self-check; was `write-api-spec` before 2026-12-16), `new-module`, `write-boundary-tests`, `pre-pr-review` (spec drift, standards, security with severities, VAPT checklist), `pr-description`, **`vet-dependency`**, **`security-audit`** (weekly). Built for Claude Code, Cursor and Codex |

### R17 phase B · Express API template ✅

| Area | What exists | Proven by |
|---|---|---|
| Route table | Features declare routes as data: `defineFeature({ name, policy, routes })` and `route({ method, path, action \| public, caller?, params, query, body, headers, rateLimit?, handler })`. Core runs route rate limit → login (401) → policy (403) → strict Zod validation (400) → handler. Features never see `req`/`res` | Unit tests; `[app][auth]` |
| Startup refusals | The app does not start with a route that has no action and no public reason (or both), an action without a policy row or not named for its feature, a non-strict request schema, an unregistered machine caller, a duplicate route, or any route added to Express outside the table. Every problem is listed at once | Unit + app tests |
| `src/core` | **auth** (OIDC/JWT with jose; user ID from `AUTH_USER_ID_CLAIM`, default `oid`, never email; policies; machine callers `hmacSignature` and `serviceKey` acting as `system:<name>`), **config** (Zod; `TRUST_PROXY_HOPS` hop count, default 0), **db** (Prisma 7, `ScopedAccess`), **errors** (one shape everywhere, unknown routes 401/404), **http** (allowlist, timeout, no redirects), **logging** (pino + pino-http, redaction, request ids, audit channel), **routing**, **security** (headers, CORS, cookies incl. `SESSION_COOKIE` Lax, CSRF origin check, global rate limit before routing, body limits), **validation** (strict schemas; details `[{ field, issue }]`; only declared headers reach a handler) | 133 tests, coverage 96.6 / 92.2 / 96.4 / 98.1 % |
| Guardrails | One root ESLint config for all workspaces (Vitest rules, `express` banned in features), dependency-cruiser rules for the API, check scripts that read every workspace | 13 lint-config tests, 8 architecture tests |

### R17 phase C · React app ✅

| Area | What exists | Proven by |
|---|---|---|
| `apps/web` | Vite 8 + React 19 + TypeScript workspace, covered by the same `verify`, lint, architecture rules and hooks | `npm run verify` |
| Sign-in | `AuthClient` interface + `useAuth()`; `localDevAuth` for local and tests (tokens in memory only; refused in production); the project's adapter goes in `src/sign-in.ts`. Security area 02 rewritten as rules for every sign-in method, OTP rules added | Component tests |
| API calls | `createApiClient`: bearer token, never cookies, every response checked against its Zod schema, API errors as `ApiError` with a safe message | Component tests |
| Guardrails | Front-end lint rules (no tokens in browser storage, sanitised HTML only, `rel` on `target="_blank"`, no secret `VITE_` names, settings only via core/config, API calls only via core/api, core only via its public entry) and web architecture rules | 5 lint tests, 3 architecture tests |
| Tests | 27 web tests, coverage 99.2 / 89.5 / 100 / 100 % | |

### R17 phase D · notes sample, generator, ZAP scan, `create`, sign-off checks ✅ (audit pins left)

| Area | What exists | Proven by |
|---|---|---|
| `notes` sample | The worked example every feature copies: 5 approved `APPLICATION.md` entries, a Prisma model and migration with database CHECKs, `notes.feature.ts` (policy + 5 routes), service, repository through `ScopedAccess`, cursor paging, version check (409), soft delete; a web page using it | 34 boundary tests incl. `db-schema` on PostgreSQL; 9 web tests |
| Generator | `npm run gen -- <api id> [--draft]`: reads the entry and `tier`, creates the feature and schemas files for a new feature and one pending test per boundary, never overwrites | 7 tests, incl. lint and Prettier of its output |
| ZAP scan | `npm run scan`: separate scan database, OpenAPI from the route table (never served), ZAP API scan without login and as a test user, High/Medium fail unless `zap/rules.tsv` says otherwise | 4 tests of the decision logic; run end to end: 120 ZAP rules, no FAIL |
| `create` | `npx github:VigneshPrabuMYB/metayb-engineering-standards#<tag> create <name>`: copies the template without installed, built or `.env` files, names it, `git init`, `npm ci` | 3 tests |
| Bug found by the scan | Text with a NUL character gave 500. Core validation now refuses NUL and lone surrogates with 400 `invalid_character` for every feature | Unit + boundary test |

### M3 · Governance ✅ (built 2026-12-15, PLAN R19)

| Area | What exists | Proven by |
|---|---|---|
| Exceptions | One register per project, `.metayb/exceptions.yml` (`eslint:`, `licence:`, `package:`, `zap:`, `standard:`; two approvers; ≤ 90 days). A locked lint rule can be disabled only on a line citing a live id (`-- EX-001`); ZAP IGNORE/WARN lines cite one; the licence and package checks read it; `verify` fails on an expired or invalid entry (`check:exceptions`). Accepted risks also get a security ADR | 8 register tests, 1 lint test, 1 ZAP test |
| Upgrades | `.metayb/managed.json` (written by the build) lists the managed files with hashes, and the standards' `package.json` scripts (added, updated and removed one by one, R21); `sync` shows the plan, updates untouched files, stops on local edits (`--overwrite` after review), never touches project-owned files; `npm run standards:sync -- <version>` runs a release's `sync` | 3 sync tests, 2 command tests, 1 build test |
| Governance docs | `standards-group.md` (a GitHub team; approvals), `exceptions.md`, `approved-tools.md`, `ai-admin-settings/` (Claude Code JSON + page, Cursor, Codex; checked against vendor docs on 2026-12-15), `VERSIONING.md`, `RELEASING.md`, a starting `CHANGELOG.md` | Review |

### Decisions taken so far (all in PLAN section 4 and the R17 notes)

| Decision | Where |
|---|---|
| No library is mandatory; libraries are defaults | R14 |
| Each project sets its own `ticket_pattern`; `Refs:` footer optional | R15 |
| Licences: allow-list, production dependencies only; exceptions with a reason | R15 |
| Gitleaks installed by each developer; `pre-commit` fails without it | R15 |
| Lint blocks skipped/focused tests and lint-disable of security, architecture and size rules; `verify` blocks `it.todo` | R15 |
| DevOps own GitHub settings, CODEOWNERS / approval enforcement and Docker image pinning; no CI in this repo | R15, R17 |
| Unknown routes: 401 without a valid login, 404 with one | R16 |
| Global rate limit before routing; stricter per-route limit as a route option | R16, R17 |
| Explicit list of public routes in the route-table test; lint enforces boundary test names | R16 |
| One merged standard; Express + React in one template with workspaces; OIDC bearer tokens; Prisma; Zod strict; route table; NestJS removed | R17 |
| `TRUST_PROXY_HOPS` (default 0), `AUTH_USER_ID_CLAIM` (default `oid`), machine callers in the route table, install-script allow-list, vendor data typed not strict, route `headers` schemas, uploads built when needed, session cookie Lax | R17 (2026-12-14) |
| Vitest for both apps, ESM, pino + pino-http | R17 (2026-12-14) |
| Sign-in generic: `AuthClient` interface, the project writes its adapter; local development on separate origins + CORS; component tests only for the web app; `esbuild` on the install-script allow-list | R17 phase C (2026-12-14) |
| One `npx` command: `create` (phase D), `sync` (M3), `add` for existing projects (after the pilot) | R18 |
| `notes`: all 5 operations; admin reads any, writes own; version check with 409; `eslint-plugin-react-hooks` added | R17 phase D (2026-12-14) |
| ZAP through its Docker image; OpenAPI generated from the route table, written to a file, never served; High + Medium findings fail; `create` takes the template from this Git repo by tag | R17 phase D (2026-12-15) |
| `pre-push` runs only the unit tests affected since the base branch | R5 (2026-12-15) |
| One exceptions register cited by the checks; standards group as a GitHub team; one pod lead approves a standards change; DevOps set up this repo's CODEOWNERS; baseline AI admin settings; `sync` stops on local edits | R19 (2026-12-15) |
| `src/core` managed by the standards (fixes arrive by `sync`); the project's settings in `src/core/config/project.ts`; a library swap opts its folder out with `project_owned` | R20 (2026-12-15) |

---

## 6. Using the template day to day (the intended flow)

```
specify → approve → generate → red → green → refactor → verify → review → PR
```

1. **Spec:** `write-spec` drafts the feature's entries in `APPLICATION.md` (`status: draft`): one per API operation, page, background job, data change and integration. One spec PR per feature, approved by the pod lead (`lite` tier: the entry may go in the code PR).
2. **Generate:** `npm run gen -- <spec id>` (the `new-module` command) creates one pending test per boundary, and the module for a new API feature. A page's tests go in `apps/web`, every other kind's in `apps/api`.
3. **Red:** `write-boundary-tests` turns them into real failing tests. Commit them as `test:` **before** any implementation.
4. **Green, then refactor**, with the tests passing.
5. **Before the PR:** `npm run verify` → `pre-pr-review` → `npm run scan` → `pr-description` fills the PR template.

Rules that make this safe are in `AGENTS.md` (copied into every project). The main ones: every route needs login unless it states a public reason and is on the public list; every other route names its API id (`action`) and has a policy row; webhooks use a machine caller, never a public route; repositories take the `Scope` first; no `process.env`, `console`, `fetch`, raw SQL or `express` outside their owning `src/core/` folder.

---

## 7. Known limits right now

| Limit | Effect | Plan |
|---|---|---|
| **No sign-in adapter** | The web app ships only the local test sign-in; a production build stops until the project writes its adapter | Each project (security area 02) |
| **No browser end-to-end tests** | Web tests are component tests with a mocked API | After the pilot, if it shows a need |
| **`add` (existing projects) leaves out lint, architecture and size rules** | Existing projects get the rules, AI kit, hooks and dependency checks; their own lint and formatting stay as they are | v0.1.1: security + size lint and generic architecture rules, old code in the baseline |
| `add` supports npm only, and stops on Husky or an existing Lefthook setup | Yarn or pnpm projects, and projects with Husky hooks, can't take the standards yet | Move the Husky hooks into `lefthook.yml` first; other package managers when a project needs them |
| `npm ls` calls `effect` "invalid" in the template | npm shows the security override of `effect` (3.22.6, under the Prisma CLI) as invalid; install, audit and Prisma work | Remove the override when Prisma ships the fix |
| Uploads and downloads | Designed in security area 07, not built in the route table | When a project needs them |
| Rate limit counts per app instance | With several instances, each counts on its own | A shared limit belongs to the gateway (DevOps) or a shared store |
| `pre-push` near its 60 s budget | Measured 49–63 s on NestJS | Re-measure at sign-off and in the pilot |
| Real Gitleaks scan not yet tried | Tested only that a commit fails when Gitleaks is missing | Try on a machine with Gitleaks installed |
| Project docs are stubs | `START-A-PROJECT.md`, `ADD-A-STACK.md` hold placeholders; `CHANGELOG.md` has only a start | M4 |
| The standards repo is private, on a personal account | `create` and `sync` work only for people with read access to it | Add each pod lead as a collaborator; move it to the company org later (GitHub redirects the old address) |

---

## 8. Yet to develop (as planned)

Estimates are working time, assuming decisions come quickly. Calendar time is longer because of reviews and the pilot.

### v0.1 release to pod leads (R22, 2026-12-16)

- `v0.1.0` goes to 4–5 pod leads whose projects are about a quarter built: they run `add` on them (section 4b); new projects use `create`. Feedback comes to the standards owner in person, and the repo is updated from it.
- The repo stays private on the owner's account for now: each pod lead needs read access (added as a collaborator). It moves to the company org after this round.

### v0.1.0 update · spec every kind of work (R23, 2026-12-16)

- Part of `v0.1.0`: the tag was moved to include it (decided 2026-12-16), so the pod leads' `#v0.1.0` command installs it. A project that already ran `add` or `create` gets it with `npm run standards:sync -- 0.1.0`.

- Spec-first covers every kind of work, not only APIs: pages, background jobs, data changes and integrations get `APPLICATION.md` entries with their own boundary tags (`guidelines/APPLICATION-MD.md`).
- `write-api-spec` is renamed `write-spec`; the generator, the test-name lint rules and `pre-pr-review` cover every kind.
- Existing projects (`add`) follow spec-first for new features, with `write-spec` and `write-boundary-tests`.

### v0.1.1 · secret scan fix (2026-12-17)

- The first commit after `add` failed: Gitleaks read the SHA-256 values in `.metayb/managed.json` as API keys. Projects now get a `.gitleaks.toml` that keeps Gitleaks' rules and allows only that file. Gitleaks 8.20 or later is required (8.19.x finds nothing in staged changes). `add` no longer says "run npm install" to a pnpm or Yarn project. The template README's Start steps apply the database migrations. Projects on `v0.1.0` run `npm run standards:sync -- 0.1.1`.

### v0.1.2 · lint for existing projects (1–2 days)

- Security and size lint rules, and generic architecture rules (no import cycles, no test code imported by app code), added to existing projects as their own ESLint and dependency-cruiser configs next to the project's, with today's findings in the baseline. Delivered with `npm run standards:sync`.

### After the feedback round

- Rule changes from the pod leads' feedback; then move the repo to the company org.

### M4 · Acceptance and docs (1–1½ days)

- **Acceptance tests:** one fixture per acceptance check (a change that adds an open route, a secret, a banned import, a missing test…) and a runner that proves each guardrail catches its case.
- **Docs:** `docs/START-A-PROJECT.md`, `docs/ADD-A-STACK.md`, the root `README.md`, `CHANGELOG.md`, and the `v0.1.0` tag.

---

## 9. Open decisions (owner)

| Decision | Needed before |
|---|---|
| Which pod leads get read access to the repo (collaborators) | Sending them the `add` / `create` command |
| Who prepares the VAPT baseline (`docs/VAPT-MAP.md`, R8: findings by generic category and count only) | The pilot review |
| Moving the standards repo to the company org | After the pod leads' feedback round |
| Cursor: the vendor renamed it "Grok Build"; re-check data terms before buying or renewing | Buying Cursor seats |
| Do AI-reviewer false positives also need a register entry? (Today: the toolkit's one-line log; only blocking checks use the register) | The pilot |
| How pilot findings change rules after M3 (a fast lane until 1.0, or the full process with warn-first) | The pilot |

---

## 10. Where to read next

| You want to | Read |
|---|---|
| The plan and every decision | `docs/PLAN.md` (sections 3 and 4) |
| The review summary | `docs/HANDOFF.md` |
| The rules a project follows | `guidelines/AGENTS.md` |
| How authorization and the route table work | `guidelines/AUTHORIZATION.md`, `coding-standards/structure.md` |
| The security guidance | `guidelines/security/README.md` |
| Test format and tags | `coding-standards/testing.md`, `guidelines/TDD.md` |
| What each guardrail does | `guardrails/README.md` and each subfolder's README |
| What the AI tools get | `harness/README.md` |
| Paths that need a standards-group review (for DevOps) | `governance/sensitive-paths.md` |
