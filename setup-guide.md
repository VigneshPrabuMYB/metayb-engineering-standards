# Setup guide · metayb-engineering-standards

What this repository holds today, how to set it up and try it, and what is still to be built according to the plan.

- **State (2026-12-09):** version 0.1, in progress. Milestone **M1 done**; milestone **M2 (the project template) steps 1–5 of 8 done**.
- **Source of truth:** [`docs/PLAN.md`](docs/PLAN.md). Section 3 lists the milestones; section 4 lists revisions R1–R16, which override anything older. [`docs/HANDOFF.md`](docs/HANDOFF.md) is the reviewer's summary.
- **Scope:** standards for **new** projects only. CI, GitHub settings, CODEOWNERS and Docker images belong to **DevOps**; this repo makes no CI decisions and ships no CI workflow.

---

## 1. What this repository is

A set of engineering standards in five **pillars**, plus a ready-to-copy project **template** assembled from them.

| Pillar | Folder | Answers | Used by |
|---|---|---|---|
| 1. Guidelines | `guidelines/` | *How we work:* spec first, test first, structure, security, authorization, errors, logging, data, Git | People and AI tools |
| 2. Guardrails | `guardrails/` | *What stops mistakes:* Git hooks, lint and architecture rules, dependency checks, secure-default code, AI edit guards, fake login service | The developer's laptop and AI tools |
| 3. Harness | `harness/` | *How the AI tools are set up:* the commands (skills), guards and per-tool builds (Claude Code, Cursor, Codex) | AI tools |
| 4. Coding standards | `coding-standards/` | *Format:* test layout, commit messages, branches, PR template, Prettier, Jest, commitlint | Everyone |
| 5. Governance | `governance/` | *Who decides:* ownership, approvals, exceptions, versioning, approved tools | Standards group, pod leads, DevOps |

`templates/node-nestjs/` is **generated**: `npm run build` (`harness/build/assemble.mjs`) copies the pillar files into it as listed in `harness/kit.json`. Edit the pillar file, never the template copy. `npm run check` fails if any copy is out of date.

The template is a **NestJS + PostgreSQL** back-end service. Libraries are **defaults, not requirements** (R14): a project may swap any library, as long as it lives in the owning `src/core/` folder and its checks still run.

---

## 2. Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | 24.9 or later (the template's `engines`) | Everything: app, scripts, hooks, build |
| npm | comes with Node | Install and scripts |
| Docker (Desktop or Engine) | current | PostgreSQL and the fake login service for `npm run verify` and local runs |
| Git | current | Hooks run on commit and push |
| **Gitleaks** | **8.19 or later** | Secret scan in `pre-commit`; **commits fail without it** (decided 2026-12-09) |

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
npm test          # 80 tests: guards, checks, fake login service, build, lint/arch/commitlint configs
npm run build     # regenerate templates/node-nestjs and the per-tool AI-kit builds
npm run check     # fails if a generated file is out of date
```

The lint, architecture and commitlint config tests use the template's installed packages and are skipped until they exist:

```
cd templates/node-nestjs
LEFTHOOK=0 npm ci          # macOS/Git Bash
$env:LEFTHOOK=0; npm ci    # PowerShell
```

> **Why `LEFTHOOK=0`:** Lefthook installs Git hooks into the surrounding repository on `npm install`. Inside this standards repo that would install the template's hooks here. `guardrails/checks/test/repo-safety.test.mjs` fails if it happens.

---

## 4. Try the template

Until the generator and `standards-sync` exist (see section 8), a project starts as a **copy of `templates/node-nestjs/`** in its own repository.

```
# in a copy of templates/node-nestjs, as its own Git repository
npm ci                                   # also installs the Git hooks (Lefthook)
cp env.example .env                      # local values only; never commit .env
docker compose up -d                     # PostgreSQL + fake OIDC issuer, localhost only
                                         # if 5432 is taken: DB_PORT=5434 docker compose up -d (and match DATABASE_URL)
npm run build && npm start               # http://localhost:3000/v1/health
npm run verify                           # everything, before every PR
```

**Before the first push**, the pod lead sets in `.metayb.yml`:

- `ticket_pattern`, the regex for the ticket key, e.g. `'[A-Z][A-Z0-9]+-[0-9]+'`. **`pre-push` fails for every branch until it is set.**
- `tier`: `standard` (client-facing or personal data) or `lite` (internal tools, no client or personal data). Set by the pod lead and a standards-group member.

Get a token for a seeded test user (`test-user-a`, `test-user-b`, `test-admin`):

```
curl -s -X POST localhost:4010/token -H 'content-type: application/json' -d '{"username":"test-user-a"}'
```

### Template commands

| Command | Does | Docker |
|---|---|---|
| `npm run test:unit` | Unit tests (also in `pre-push`) | no |
| `npm test` | All tests: unit, app-level, smoke | yes |
| `npm run lint` | ESLint (cached) with the Metayb rules | no |
| `npm run arch` | Architecture rules (dependency-cruiser) | no |
| `npm run format` / `format:check` | Prettier | no |
| `npm run verify` | All 9 checks with a PASS/FAIL summary to paste into the PR | yes |
| `npm run db:migrate` / `db:deploy` | Prisma migrations | yes |
| `npm run auth:dev` | Fake OIDC issuer without Docker | no |

`npm run verify` runs: type check → lint → architecture → formatting → all tests with coverage ≥ 80% → no pending (`it.todo`) tests → exact pinned versions + lockfile → `npm audit` (high/critical fail) → licences. It runs every step even after a failure and prints one summary.

### Git hooks (Lefthook, local only)

| Hook | Checks | Target |
|---|---|---|
| `pre-commit` | Gitleaks secret scan; blocked files (`.env`, build output, generated code, `node_modules`, files over 5 MB); Prettier on staged files (re-staged); ESLint on staged files | seconds |
| `commit-msg` | commitlint: Conventional Commit, subject 10–72 chars and not vague ("fix stuff" fails), optional `Refs: <TICKET>` matching `ticket_pattern` | instant |
| `pre-push` | Branch name; full lint; architecture; unit tests, in parallel | ≤ 60 s (measured 49–63 s on a busy laptop) |

Allowed branches: `feature/<TICKET>-<slug>`, `fix/<TICKET>-<slug>`, `spec/<TICKET>-<slug>`, `chore/<slug>`, `main`, `develop`, `release/<version>`.

Hooks can be skipped with `--no-verify`; that is why the PR template asks for the `verify` summary and the pod lead checks it.

---

## 5. What is in place (done)

### M1 · Foundation ✅

| Area | What exists |
|---|---|
| Guidelines | `AGENTS.md` (rules for every AI tool and person, with `lite` tier), `STANDARDS.md`, `TDD.md`, `APPLICATION-MD.md`, `API-DESIGN.md`, `ERROR-HANDLING.md`, `LOGGING-AND-PII.md`, `DATA-AND-DATABASE.md`, `GIT-AND-SECRETS.md`, `REVIEW.md` |
| AI commands (5) | `write-api-spec`, `new-module`, `write-boundary-tests`, `pre-pr-review` (spec drift, standards, security, VAPT checklist), `pr-description`. Built for Claude Code (plugin, `/metayb:<command>`), Cursor and Codex (`.agents/skills/`), and as plain Markdown in `.metayb/ai-kit/commands/` |
| AI edit guards | `block-secrets` (refuses edits that add secrets or touch `.env`) and `protect-files` (lockfiles, `.github/`, guardrail configs, AI settings, `AGENTS.md`…), wired into each tool's pre-edit hook. Frozen at M1 scope: Gitleaks at commit is the main secret net |
| Coding-standards docs | `testing.md`, `git.md`, `metayb-yml.md`, `structure.md` |

### M2 · Template, steps 1–5 ✅

| Step | What exists | Proven by |
|---|---|---|
| 1. Docs aligned to the revisions | Commands reduced from 8 to 5; tiers; approvals a small team can meet | Doc review |
| 2. Authorization design | `guidelines/AUTHORIZATION.md` (approved; decisions A1–A6): action = API id, policy table per feature (`own` / `tenant` / `any`), `ScopedAccess` in repositories, "not yours" = "not found", wider access audited, an unprotected route stops the app at startup | Review, then tests in steps 3 and 5 |
| 3. Skeleton and `src/core` | NestJS app; `src/core/` with **auth** (OIDC/JWT verifier, global access guard, policy, route check), **config** (validated at startup), **db** (Prisma 7 on PostgreSQL, `ScopedAccess`), **errors** (one shape, generic messages), **http** (outbound client with allowlist, timeout, no redirects), **logging** (redaction of secrets and personal data, request ids, audit log), **security** (headers, CORS, cookies, CSRF origin check, limits), **validation**. Fake OIDC issuer with seeded users; PostgreSQL in docker-compose | Unit tests per core folder |
| 4. Guardrails and format | Lefthook hooks; ESLint (banned imports **by concern**, no lint-disable for security/architecture/size rules, size limits, no skipped/focused tests); dependency-cruiser architecture rules; Prettier (single quotes, width 120); commitlint; the check scripts in `.metayb/checks/`; `npm run verify`; PR template; `governance/sensitive-paths.md` for DevOps | Config tests in this repo; hooks tried end to end in a scratch repo |
| 5. App-level boundary tests | `test/app/`: `[app][auth]` route table and public list, bad tokens, unknown routes; `[app][limits]` global rate limit, per-route limit, proxy handling, body size; `[app][errors]` one shape, no internals, inside and outside `/v1`; `[app][abuse]` "not yours" = "not found", real and made-up routes look alike without login | 103 tests pass; coverage 95 / 89 / 97 / 98 % |

### Decisions taken so far (all in PLAN section 4)

| Decision | Revision |
|---|---|
| Each project sets its own `ticket_pattern`; `Refs:` footer optional | R15 |
| Licences: allow-list, production dependencies only; exceptions with a reason in `.metayb/licence-exceptions.yml` | R15 |
| Gitleaks installed by each developer; `pre-commit` fails without it | R15 |
| Lint blocks skipped/focused tests; `verify` blocks `it.todo` | R15 |
| Lint-disable of security, architecture and size rules blocked; exceptions log comes in M3 | R15 |
| TypeScript 6.0.x (typescript-eslint supports < 6.1; TypeScript 7 has no JS API yet) | R15 |
| DevOps own GitHub settings, CODEOWNERS / approval enforcement and Docker image pinning | R15 |
| Audit covers all dependencies; a vulnerable transitive dependency is fixed with an exact npm `override` (today: `effect` 3.22.6 under the Prisma CLI) | R15 |
| Unknown routes: 401 without a valid login, 404 with one | R16 |
| Global rate limit as middleware before routing (counts every request); `@RouteRateLimit()` for stricter per-route limits | R16 |
| Explicit list of public routes in the route-table test | R16 |
| Lint enforces boundary test names (`[app][tag]`, `[feature.action][tag]`) | R16 |
| No library is mandatory; libraries are defaults | R14 |

---

## 6. Using the template day to day (the intended flow)

```
specify → approve → generate → red → green → refactor → verify → review → PR
```

1. **Spec:** `write-api-spec` drafts the feature's entries in `APPLICATION.md` (`status: draft`). One spec PR per feature, approved by the pod lead (`lite` tier: the entry may go in the code PR).
2. **Generate:** `new-module` creates the module and one pending test per boundary. *(The generator is step 7; see section 8.)*
3. **Red:** `write-boundary-tests` turns them into real failing tests. Commit them as `test:` **before** any implementation.
4. **Green, then refactor**, with the tests passing.
5. **Before the PR:** `npm run verify` → `pre-pr-review` → `npm run scan` *(ZAP is step 8)* → `pr-description` fills the PR template.

Rules that make this safe are in `AGENTS.md` (copied into every project). The main ones: every route needs login unless on the public list; every non-public route has `@Action('<api id>')` and a policy row; repositories take the `Scope` first; no `process.env`, `console`, `fetch`, raw SQL or framework exceptions outside their owning `src/core/` folder.

---

## 7. Known limits right now

| Limit | Effect | Plan |
|---|---|---|
| **No generator** | `AGENTS.md` says "create modules only with the generator", but it does not exist yet | M2 step 7 |
| **No ZAP scan** | `npm run scan` is listed in `.metayb.yml` but not implemented | M2 step 8 |
| **No sample feature** | `src/modules/` is empty; the app has only `/v1/health`. The app-level tests use test-only routes (`test/setup/probe.ts`) | M2 step 6 |
| **No database tables yet** | `prisma/schema.prisma` has no models; no `db-schema` tests | M2 step 6 |
| **No way to update a project** | A project is a copy; standards updates must be copied by hand | M3 (`standards-sync.mjs`, R10) |
| Rate limit counts per app instance | With several instances, each counts on its own | A shared limit belongs to the gateway (DevOps) or a shared store |
| `pre-push` is near its 60 s budget | Measured 49–63 s on a laptop with little free memory | Re-measure at M2 sign-off and in the pilot |
| Real Gitleaks scan not yet tried | Tested only that a commit fails when Gitleaks is missing | Try on a machine with Gitleaks installed |
| `effect` override | Pinned to 3.22.6 to clear a high advisory under the Prisma CLI | Remove once Prisma ships the fix |
| Only one stack | NestJS back end only; no Express template, no front end | Not in v0.1 scope (PLAN §9) |
| Governance and project docs are stubs | `standards-group.md`, `exceptions.md`, `approved-tools.md`, `VERSIONING.md`, `RELEASING.md`, `START-A-PROJECT.md`, `ADD-A-STACK.md` hold one-line placeholders | M3 and M4 |

---

## 8. Yet to develop (as planned)

Estimates are working time, assuming decisions come quickly. Calendar time is longer because of reviews and the pilot.

### M2 · Template, remaining steps (about 2 working days)

**Step 6 · `notes` sample, built by hand (R13), 4–6 h**

- A complete example feature, standard tier, built the way every feature should be:
  - `APPLICATION.md` entries for each operation (e.g. `notes.create`, `notes.get`, `notes.list`, `notes.update`, `notes.delete`), approved first;
  - a Prisma model and migration for an owned table (`ownerId`, timestamps, soft delete, index on owner);
  - failing boundary tests per operation (`data-owner`, `roles`, `inputs`, `edge-cases`, `response`, and `db-schema` on real PostgreSQL), then the code to pass them;
  - controller → service → repository through `ScopedAccess`, with a `notes.policy.ts`.
- **Needs from the owner:** the operations, which roles may do what, and field limits.

**Step 7 · Generator (R4, R14), 3–4 h**

- `npm run gen -- <id> [--draft]`, extracted from the hand-built `notes` module.
- Writes the module files and one pending tagged test per boundary in the entry. Reads `tier` from `.metayb.yml` (lite: fewer required boundaries).
- Its code templates are **project-owned**, so a project that swaps a library edits them.
- Checked by: the generator's output for `notes` has the same shape as the hand-built module.

**Step 8 · Local ZAP scan, 4–6 h (the riskiest step)**

- `npm run scan` runs ZAP twice against the running app: **without login** (every protected API must answer 401) and **logged in** as a test user (real responses: headers, cookies, no stack traces).
- Baseline (passive) scan plus an API scan from the OpenAPI spec; `zap/rules.tsv` holds a short FAIL list, everything else WARN.
- **Needs from the owner:** how ZAP runs (Docker image or local install), the FAIL list, and approval of an OpenAPI generator (likely `@nestjs/swagger`, a new dependency).

**M2 sign-off, about 1 h:** in the template, `npm ci`, `lint`, `arch`, `npm test`, `npm run verify` (with `db-schema` tests), `npm run scan` (no FAIL), the hooks, and `pre-push` timed against 60 s.

### M2.5 · Pilot (R12), ½–1 day of standards work, 1–2 weeks calendar

- A developer **who did not write the standards** (on Windows if possible) copies the template and builds a realistic feature with an AI tool: 3–5 operations, at least one with data ownership and roles.
- `docs/PILOT.md` records the time from copy to the first approved, green endpoint, tests per operation, friction, false alarms, and what the AI tools got wrong.
- Rules are adjusted from the evidence before M3.
- **Needs from the owner:** who runs it, and which feature.

### M3 · Governance (1–1½ days)

| Item | What it will hold |
|---|---|
| `governance/standards-group.md` | The 2–3 named members, how changes are approved, who assigns the tier (R4) |
| `governance/exceptions.md` + the exceptions log | How to request an exception (pod lead + standards-group member, ≤ 90 days), and the log that lets an approved line use a blocked lint-disable |
| `governance/approved-tools.md` | Approved AI tools and plans |
| `governance/ai-admin-settings/` | Claude managed settings JSON; Cursor and Codex setup notes |
| `VERSIONING.md`, `RELEASING.md` | How standards versions are numbered and released (tag, CHANGELOG) |
| `standards-sync.mjs` (R10) | Updates a project's managed files to a newer standards version, leaving project-owned files alone |

DevOps receive `governance/sensitive-paths.md` and set up the GitHub side (CODEOWNERS, branch protection) themselves.

### M4 · Acceptance and docs (1–1½ days)

- **Acceptance tests:** one fixture per acceptance check (e.g. a change that adds an open route, a secret, a banned import, a missing test) and `tests/run-acceptance.mjs`, which proves each guardrail catches its case.
- **Docs:** `docs/START-A-PROJECT.md` (step by step from the template), `docs/ADD-A-STACK.md` (what a second stack must provide), the root `README.md`, `CHANGELOG.md`, and the `v0.1.0` tag.

---

## 9. Open decisions (owner)

| Decision | Needed before |
|---|---|
| Who runs the pilot, and which feature they build | End of M2 |
| Who prepares the VAPT baseline (`docs/VAPT-MAP.md`, R8: findings by generic category and count only) | The pilot review |
| Standards-group names (`standards-group.md`; DevOps put them into GitHub) | M3 |
| `notes` operations, roles and field limits | M2 step 6 |
| ZAP: how it runs, the FAIL list, OpenAPI generator dependency | M2 step 8 |
| An Express template (said to be the main back end) | After v0.1 (not in scope) |

---

## 10. Where to read next

| You want to | Read |
|---|---|
| The plan and every decision | `docs/PLAN.md` (sections 3 and 4) |
| The review summary | `docs/HANDOFF.md` |
| The rules a project follows | `guidelines/AGENTS.md` |
| How authorization works | `guidelines/AUTHORIZATION.md` |
| Test format and tags | `coding-standards/testing.md`, `guidelines/TDD.md` |
| What each guardrail does | `guardrails/README.md` and each subfolder's README |
| What the AI tools get | `harness/README.md` |
| Paths that need a standards-group review (for DevOps) | `governance/sensitive-paths.md` |
