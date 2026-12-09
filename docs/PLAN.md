# PLAN · metayb-engineering-standards v0.1

Status: **approved**; **revised 2026-12-08** after the M1 design review (section 4, R1–R13; R14–R16 added 2026-12-09). **M1 done**; M2 steps 1–5 done, step 6 next. Handoff for reviewers: `docs/HANDOFF.md`.

## 1. What we are building

A standards repo, organised by the **5 pillars**, that defines how every **new** Metayb project is built, plus a complete **node-nestjs project template** assembled from those pillars. It works before CI only: no CI workflows, no CI contract, no scanners in CI. Every script is Node.js / TypeScript (Windows + macOS).

| Pillar | Folder | Answers |
|---|---|---|
| 1 Guidelines | `guidelines/` | What to do, and why |
| 2 Guardrails | `guardrails/` | What stops mistakes before a PR |
| 3 Harness | `harness/` | What makes the right way the easy way |
| 4 Coding standards | `coding-standards/` | How code, tests and Git look |
| 5 Governance | `governance/` | Who decides, and how it changes |

### How we know it works

| Measure | Target / how it is measured |
|---|---|
| VAPT findings per product | Below the baseline in `docs/VAPT-MAP.md`; counted after each product's first external VAPT |
| Time from template copy to first approved, green endpoint | Measured in the pilot (M2.5); target set from that result |
| `pre-push` duration | ≤ 60 s on a developer laptop (Windows and macOS) |
| Exceptions requested | Recorded per `governance/exceptions.md`; a rule with frequent exceptions is reviewed |

## 2. File tree

Every file below already exists as a **stub** (one line: purpose + milestone). Milestones replace stubs with real content. `★` = new file not yet stubbed. `(Rn)` = changed by a revision in section 4.

```
engineering-standards/
├── README.md  CHANGELOG.md                                   M4
├── package.json  .gitattributes  (npm run build | check | test)  M1
├── .claude-plugin/marketplace.json                           M1
├── .github/CODEOWNERS                                        M3
├── docs/
│   ├── PLAN.md                                               this file
│   ├── ★ VAPT-MAP.md                                         before the pilot review (R8)
│   ├── ★ PILOT.md                                            M2.5 (R12)
│   ├── START-A-PROJECT.md  ADD-A-STACK.md                    M4
├── guidelines/                                               M1, aligned in M2 step 1
│   ├── README.md (done)  AGENTS.md  STANDARDS.md  APPLICATION-MD.md  TDD.md
│   ├── API-DESIGN.md  LOGGING-AND-PII.md  ERROR-HANDLING.md
│   ├── DATA-AND-DATABASE.md  GIT-AND-SECRETS.md  REVIEW.md
│   └── ★ AUTHORIZATION.md                                    M2 step 2 (R9)
├── guardrails/
│   ├── README.md (done)
│   ├── guards/block-secrets.mjs  protect-files.mjs  lib/  test/   M1, frozen (R7)
│   ├── hooks/lefthook.yml                                    M2 (R5)
│   ├── lint/node-nestjs/eslint.config.mjs                    M2
│   ├── arch/node-nestjs/.dependency-cruiser.js               M2
│   ├── dependencies/licences.yml  node-nestjs/               M2
│   ├── secure-defaults/node-nestjs/                          M2  (★ code + tests)
│   ├── test-auth/                                            M2  (★ fake OIDC issuer)
│   └── zap/rules.tsv  README.md                              M2  (★ scan script)
├── harness/
│   ├── README.md (done)  kit.json                             M1
│   ├── commands/ (8 → 5 commands)                            M1, changed in M2 step 1 (R3)
│   ├── tools/claude/CLAUDE.md  tools/cursor/metayb.mdc         M1
│   ├── build/assemble.mjs  test/  dist/claude|cursor|codex/  M1
│   ├── generator/node-nestjs/generate.ts                     M2  (★ templates + tests; extracted from notes, R13)
│   └── ★ sync/standards-sync.mjs                             M3 (R10)
├── coding-standards/
│   ├── README.md (done)  structure.md  naming.md  testing.md  git.md  metayb-yml.md   M1, aligned in M2 step 1
│   └── format/  testing-config/  commitlint/  pr-template/   M2
├── governance/                                               M3
│   ├── README.md (done)  standards-group.md  approved-tools.md  exceptions.md
│   ├── sensitive-paths.md  VERSIONING.md  RELEASING.md
│   └── ai-admin-settings/claude-managed-settings.json  cursor.md  codex.md
├── templates/node-nestjs/                                    M2
│   ├── own: README.md  .metayb.yml  APPLICATION.md  env.example  docker-compose.yml
│   │        ★ package.json  ★ tsconfig.json  ★ src/main.ts  ★ src/app.module.ts
│   │        src/core/{auth,config,db,errors,http,logging,validation}/  src/core/index.ts
│   │        src/modules/notes/  src/shared/  ★ test/app/ (app-level boundary tests, R1)
│   └── assembled: AGENTS.md  REVIEW.md  CLAUDE.md  .cursor/{rules,hooks.json}  .codex/hooks.json
│                  .agents/skills/  .metayb/ai-kit/{commands,guards}/  .metayb/checks/
│                  lefthook.yml  eslint.config.mjs  .dependency-cruiser.js  src/core/security/
│                  test-auth/  zap/  .prettierrc  jest.config.ts  commitlint.config.js
│                  .github/pull_request_template.md  generator/  ★ .metayb/standards-sync.mjs (M3)
└── tests/                                                    M4
    ├── fixtures/bad-changes/  (★ one fixture per acceptance test)
    └── run-acceptance.mjs
```

## 3. Milestones and how each is checked

### M1 Foundation: guidelines, harness, guards, coding-standards docs ✅
**Builds:** all 10 guideline docs; the 8 commands + `kit.json`; `assemble.mjs` (kit → `dist/claude|cursor|codex`, pillar files → template); the Claude marketplace manifest; `block-secrets.mjs` and `protect-files.mjs`; `structure.md`, `naming.md`, `testing.md`, `git.md`, `metayb-yml.md`.
**Checked by:**
- `node --test` on the two guards (secret samples denied, `.env`/lockfile edits denied, normal edits allowed)
- `assemble.mjs` run twice → no diff (deterministic); assembled template files match their pillar sources
- generated per-tool packages checked against each tool's current docs; unverified parts marked `TODO(verify)`

**After the review:** R1–R4, R6 and R11 change M1 docs and commands. That rework is M2 step 1, so M2 starts from docs that match the revised rules.

### M2 Template: guardrails + coding-standards configs, assembled into node-nestjs
**Builds, in this order:**
1. ✅ **Align M1 to the revisions.** Update `AGENTS.md`, `STANDARDS.md`, `TDD.md`, `APPLICATION-MD.md`, `REVIEW.md`, `testing.md`, `git.md`, `metayb-yml.md` for R1–R4, R6, R11. Commands 8 → 5 (R3): update `harness/commands/`, `kit.json` and the build tests, then rebuild.
2. ✅ **Authorization design** (approved 2026-12-09, decisions A1–A6) (R9): write `guidelines/AUTHORIZATION.md` and get it reviewed before any `src/core/auth` code.
3. ✅ **Skeleton and core** (done 2026-12-09; `npm run verify` 72 tests, coverage 94/87/95/97): NestJS app skeleton; `core/*` (auth interface + OIDC/JWT verifier, config, db, errors, http, logging, validation), using the template's default libraries (R14: defaults, not requirements); secure-defaults starter code + unit tests; fake OIDC issuer + seeded users (`test-user-a`, `test-user-b`, `test-admin`); PostgreSQL in docker-compose.
4. ✅ **Guardrail and format configs** (done 2026-12-09; decisions in R15): Lefthook with a fast `pre-push` (R5); ESLint (banned imports **by concern**, listing every common package per concern, R14; no lint-disable for chosen rules, size/complexity limits, no skipped tests); dependency-cruiser; dependency audit + licence check; Prettier; Jest (80% threshold); commitlint; PR template (records the `test:` commit, R6); `governance/sensitive-paths.md` for DevOps (R11; no CODEOWNERS shipped); `npm run verify` (R5).
5. ✅ **App-level boundary tests** (done 2026-12-09; decisions in R16; `npm run verify` 103 tests, coverage 95/89/97/98) in `test/app/` (R1): every route requires login unless marked public; global rate and body limits; error format; "not found" and "not yours" identical.
6. **`notes` sample, built by hand**, standard tier, spec → red → green (R13).
7. **Generator** extracted from `notes` (`npm run gen -- <id> [--draft]`), reads `tier` from `.metayb.yml` (R4); its code templates are project-owned so a project that swaps a library edits them (R14).
8. **ZAP scan:** `npm run scan`, with and without login.

**Checked by**, in the standards repo: `npm test`, `npm run check`, `claude plugin validate` still pass after step 1. Inside the template: `npm ci`, `npm run lint`, `npm run arch`, `npm test`, `npm run verify` (incl. `db-schema` tests on PostgreSQL, ≥ 80% coverage), `npm run scan` (no FAIL), `lefthook run pre-commit` / `pre-push` (`pre-push` timed: ≤ 60 s on this machine); the generator's output for `notes` matches the hand-built module's shape.

### M2.5 Pilot (R12)
**Builds:** a developer who did not write the standards (on Windows if possible) copies the template and builds a realistic feature with an AI tool: 3–5 operations, at least one with data ownership and roles. `docs/PILOT.md` records:
- time from copy to the first approved, green endpoint;
- tests written per operation;
- `pre-push`, `verify` and `scan` durations;
- every point where they had to ask or work around a rule, guard false positives, and exceptions they would have needed.

Rules are then adjusted (one `CHANGELOG.md` entry per change), using `docs/VAPT-MAP.md` if it is ready (R8).
**Checked by:** `PILOT.md` complete; every friction item has a decision (changed, or kept with a reason).

### M3 Governance
**Builds:** `standards-group.md` (incl. who assigns the tier, R4), this repo's `.github/CODEOWNERS`, `approved-tools.md`, `ai-admin-settings/` (Claude managed settings JSON, Cursor and Codex setup notes), `exceptions.md` (90-day expiry), `VERSIONING.md`, `RELEASING.md`, and `standards-sync.mjs` (R10).
**Checked by:** JSON validity of `claude-managed-settings.json`; settings keys verified against Claude Code docs; every doc cross-links correctly; `standards-sync` run against a fixture project updates the assembled files, shows the diff and leaves project-owned files untouched.

### M4 Acceptance + docs
**Builds:** one fixture per acceptance test (section 6 of the prompt, 1–12 incl. 3a, 8a–c, 9a–b), re-checked against R1, R4 and R5 first (e.g. a missing app-level `auth` test, a lite-tier project), and `run-acceptance.mjs`; `START-A-PROJECT.md`, `ADD-A-STACK.md`, `README.md` with the 5-pillar overview, `CHANGELOG.md`.
**Checked by:** `node tests/run-acceptance.mjs` → every bad fixture fails the named check; the clean fixture passes everything.

## 4. Revisions after the M1 design review (2026-12-08)

The review found the security architecture sound but the per-API process heavier than it needs to be, rules not yet tied to VAPT data, and no trial with a real developer. These revisions apply from M2 on.

| # | Change | Why | Docs and files to align |
|---|---|---|---|
| R1 | **Boundary tests at two levels.** *App level, tested once* in `test/app/` (tags `[app][auth]`, `[app][limits]`, `[app][errors]`, `[app][abuse]`): every route requires login unless marked public (route-table test), global rate and body limits, error format, "not found" = "not yours". *Per operation, always:* `data-owner`, `roles`, `inputs`, `response`, `edge-cases`. `auth`, `limits`, `errors` and `abuse` are tested per operation **only when the operation differs from the app default** (public route, own limit, own error). "When relevant" tags unchanged. | About half the per-operation tests re-proved global behaviour. | `AGENTS.md` §1–2, `TDD.md`, `testing.md`, `APPLICATION-MD.md`, `write-boundary-tests`, generator |
| R2 | **One spec PR per feature**, not per operation. A spec PR may hold every operation of one feature. A change to an approved entry still needs a spec PR. Lite tier: see R4. | Halves the PR count and the pod lead's queue. | `AGENTS.md` §1, `APPLICATION-MD.md`, `TDD.md`, `git.md` |
| R3 | **Four review commands become one.** `sync-spec`, `standards-check`, `security-review` and `vapt-check` merge into `pre-pr-review`, with sections *spec drift*, *standards*, *security*, *VAPT checklist*, and one report `reports/review/pre-pr-review.md`. One section can be run alone during development (e.g. `pre-pr-review spec`). Commands: `write-api-spec`, `new-module`, `write-boundary-tests`, `pre-pr-review`, `pr-description`. | Four overlapping reports per PR get skimmed and rubber-stamped. | `harness/commands/`, `kit.json`, build tests, `AGENTS.md` §8 + Commands, `TDD.md`, `REVIEW.md`, rebuild `dist/` + template |
| R4 | **Two tiers**, `tier: standard \| lite` in `.metayb.yml`. *Standard:* everything in this plan. *Lite* (internal tools and prototypes with no client data and no personal data): mandatory per-operation boundaries `data-owner` and `inputs` (app-level tests still apply); the spec entry may be in the code PR; `pre-pr-review` and ZAP optional; same `src/core`, guards and hooks. The tier is set at project creation by the pod lead and a standards-group member. Anything client-facing or holding personal data is standard, and a lite project moves to standard before its first client release. | The same ceremony for an internal tool and a client product is what makes developers feel forced. | `metayb-yml.md`, `STANDARDS.md`, `AGENTS.md`, `APPLICATION-MD.md`, generator, `standards-group.md` |
| R5 | **Fast `pre-push`, full check in `npm run verify`.** `pre-commit` unchanged. `pre-push`: branch name, lint, arch, unit tests (no Docker); target ≤ 60 s. `npm run verify`, run before opening a PR: all tests incl. boundary and `db-schema` on PostgreSQL, coverage ≥ 80%, dependency audit, licence check. ZAP stays `npm run scan`. `verify` is a local command; DevOps may call it, but this repo still writes no CI workflow or CI contract. | A slow, Docker-dependent `pre-push` gets skipped with `--no-verify`. | `lefthook.yml`, `testing.md`, `guardrails/README.md`, `AGENTS.md` §8, `STANDARDS.md` Rule 6 |
| R6 | **Test-first evidence survives squash merges.** `pr-description` writes the spec PR link and the `test:` commit SHA into the PR body; the pod lead checks the PR's commit list before merging. | A squash merge erases the history that showed tests came first, and nothing else checks it before CI. | `TDD.md` "Evidence", PR template, `pr-description`, `git.md` |
| R7 | **AI edit guards frozen at M1 scope**: bug fixes only, no new features. Empty or invalid hook input stays **allowed** (decided). Gitleaks in `pre-commit` is the primary secret net; the guards are an early warning. | Writes through shell commands bypass the guards anyway; effort goes to the template instead. | `HANDOFF.md` §6 |
| R8 | **VAPT baseline drives the rules.** `docs/VAPT-MAP.md` maps the findings from recent VAPT reports, by generic category and count only (no client names, no report text), to the rule or `src/core` part that prevents each one. A rule that maps to no finding is dropped or made "recommended" (not blocking). Owner still `TODO(decide)`; needed before the pilot review. | Rules should come from the findings they prevent. Otherwise they are guesses. | `STANDARDS.md` (the "why" column) |
| R9 | **Authorization designed before it is coded.** New `guidelines/AUTHORIZATION.md`: the `authorize(user, action, resource)` contract, per-feature policy (action × role × ownership), deny by default, ownership filters in repositories, audited admin access, and how `data-owner` and `roles` tests use it. Guidelines: 10 → 11. | This is where IDOR is prevented, and today it has one line of description. | `guidelines/README.md`, `STANDARDS.md` Rule 3, `structure.md` |
| R10 | **Upgrade path for existing projects.** `.metayb.yml` records `standards_version`. `npm run standards:sync -- <version>`, run by the developer (not the AI tool), refreshes the assembled files (AI kit, guardrail configs, `AGENTS.md`, …) from a tagged release, shows the diff, and never touches project-owned files. The template carries the version field in M2; the script is built in M3. | The Claude plugin updates itself; Cursor and Codex copies do not, and the guards stop AI tools from editing them. | `metayb-yml.md`, `VERSIONING.md`, `RELEASING.md`, `kit.json` |
| R11 | **Approvals a small team can meet.** Changes to `src/core/**`, guardrail configs and `.metayb.yml` need 1 pod lead + 1 standards-group member (was 2 pod leads). Exceptions unchanged (pod lead + group member, ≤ 90 days). The project owns `src/core/security`; changing a default needs an exception so the standards group sees it. | Many projects have one pod lead. Also resolves the "project-owned vs. needs approval" ambiguity in `STANDARDS.md` Rule 5. | `git.md`, `STANDARDS.md` Rule 5, `CODEOWNERS.tpl`, `exceptions.md` |
| R12 | **Pilot before governance**: new milestone M2.5. | Rules need to meet real code and a developer who did not write them before M3 makes them hard to change. | This plan, `docs/PILOT.md` |
| R13 | **Build order inside M2:** `notes` is built by hand first and the generator is extracted from it. No more packaging work (new tools, marketplace features) until after the pilot. | M1 built the packaging before the code it packages; the template is where the value is. | This plan |
| R14 | **No library is mandatory** (decided 2026-12-09). The standards fix *outcomes* (where each concern lives, what it must do) and *checks*, never which library does it. Every library and tool the template ships (Prisma, PostgreSQL, class-validator, helmet, throttler, the logger, Jest, Lefthook, ESLint, Prettier, commitlint, dependency-cruiser) is a **default**. A project may swap any of them with **no exception and no approval for the choice itself**, as long as the rules and checks still hold. Reviews of `src/core/**` (R11) judge whether the outcomes are met, never which library was picked. Exceptions stay only for *weakening* a rule or security default. To make a swap cheap: (a) the lint ban list is written **by concern**, naming every common package for it (all ORMs and database drivers, JWT/session/hashing libraries, HTTP clients), so swapping inside `src/core/` needs no lint change; (b) the generator's code templates are **project-owned** (copied once, never overwritten by `standards:sync`), so a team that swaps a library updates what the generator writes; (c) docs say "template default" wherever they name a library. Rules may state required *properties* (e.g. an algorithm allowlist for tokens, Argon2id or scrypt for passwords), never a package. | Forcing a library adds learning cost and friction without adding security; the rule is what prevents the finding. A mandated ORM elsewhere at Metayb led to unlearned migrations and merge conflicts. | `STANDARDS.md`, `AGENTS.md` §6, `DATA-AND-DATABASE.md`, `structure.md`, `testing.md`, `coding-standards/README.md`, `HANDOFF.md`, ESLint ban list (M2 step 4), generator (M2 step 7), `standards-sync` (M3) |
| R15 | **Step 4 decisions** (2026-12-09). Each project sets `ticket_pattern` (pre-push fails until it does). Branches: `feature|fix|spec/<TICKET>-<slug>`, `chore/<slug>`, `main`, `develop`, `release/*`; `Refs:` footer optional, checked when present. Licences: allow-list, production dependencies only, exceptions with a reason in `.metayb/licence-exceptions.yml`. Gitleaks: each developer installs it; pre-commit fails without it (kept despite maintenance mode). Prettier: single quotes, width 120. Lint bans skipped/focused tests; `verify` bans `it.todo`. Lint-disable of security/architecture/size rules blocked now; exceptions log in M3. **TypeScript 6.0.x** (typescript-eslint needs < 6.1; TS 7 has no JS API). **DevOps own** GitHub settings, CODEOWNERS/R11 enforcement and Docker image pinning; the template ships none of these. Audit covers all dependencies; a vulnerable transitive dev dependency is fixed with an exact npm `override` (first case: `effect` 3.22.6 under the Prisma CLI, remove when Prisma ships it). |
| R16 | **Step 5 decisions** (2026-12-09). An **unknown route answers 401** without a valid login and 404 with one, inside or outside `/v1` (anonymous callers cannot map the routes; paths outside the prefix get the same JSON errors, never Express's HTML page). The **global rate limit is middleware before routing** in `src/core/security` (counts every request, unknown routes included; in memory per instance; no new dependency); `@RouteRateLimit()` (on `@nestjs/throttler`) for stricter per-route limits. The route-table test holds an **explicit `PUBLIC_ROUTES` list**. **Lint enforces boundary test names** (`[app][auth|limits|errors|abuse]` in `test/app/`, `[<feature>.<action>][<tag>]` in `*.boundary.spec.ts`). The untagged smoke test moved to `test/smoke/`. |

## 5. Decided at plan review

| Topic | Decision |
|---|---|
| ORM / migrations | **Template default: Prisma** (not required, R14): `schema.prisma` declares tables and DB constraints; Prisma migrations; `core/db` wraps the client; `db-schema` tests run against PostgreSQL. A project may use any ORM or query builder that keeps constraints in the database and queries parameterised |
| Node version | Template targets the **current Node LTS** via `engines` (TODO(verify) the exact LTS line at build time) |
| Fake OIDC issuer | A **tiny Node service** in `guardrails/test-auth/` (cross-platform, no third-party image) |

## 6. Things I'm unsure of / will verify (`TODO(verify)`)

- Cursor and Codex packaging formats (rules, commands, hooks) and whether they can run the guard scripts natively; fallback is Lefthook + following the Markdown command.
- Claude Code plugin layout, marketplace manifest and managed-settings keys (from current docs).
- ZAP Docker image name, scan script names and how to pass the test user's bearer token to the API scan.
- Exact ESLint rule names for: no skipped/focused/todo tests, no lint-disable for chosen rules, max-lines, complexity.
- Licence-check and dependency-audit tool choice and flags (npm-native where possible).
- Lefthook install method on Windows + macOS (npm package vs binary).
- Whether `pre-push` (branch, lint, arch, unit tests) stays ≤ 60 s on Windows (R5).
- Where `standards-sync` fetches a tagged release from: a Git tag download or an npm package (R10).

## 7. Environment on this machine

| Tool | Status | Impact |
|---|---|---|
| Node 26, npm 11 | ✅ | M1–M4 scripts run |
| Git, gh | ✅ | — |
| Docker | installed, **engine not running** | M2 `db-schema` tests, `npm run verify` and `npm run scan` need Docker Desktop started |
| Lefthook | **not installed** | Will be a dev dependency of the template (verify), so `npm ci` installs it |
| Gitleaks | **not installed** | Needed for the pre-commit hook; install via winget/brew or run its Docker image (verify) |

## 8. Known conflicts and how I'll handle them

- **No commits until you say so.** The prompt wants the `notes` sample's history to show spec → tests → code, and M4 wants a `v0.1.0` tag; both need commits. I will build without committing and leave a short "commit sequence" note for when you decide to commit. The tag waits until then too.
- **Repo name:** the prompt says `metayb-engineering-standards`; the folder is `engineering-standards`. Docs will say `metayb-engineering-standards` unless you tell me otherwise.
- **M1 rework:** R1–R4, R6 and R11 change files finished in M1. That work is M2 step 1, so `npm test` and `npm run check` must pass again before M2 step 2 starts.

## 9. Still `TODO(decide)`

- ~~Ticket key format~~: decided, each project sets `ticket_pattern` (R15)
- Standards-group names (`standards-group.md`; DevOps put them in GitHub)
- Who prepares the VAPT baseline (`docs/VAPT-MAP.md`, R8). **Needed before the pilot review.**
- Who runs the pilot, and which feature they build (M2.5). **Needed before M2 ends.**
- A template for Express projects (said to be Metayb's main back end). The rules apply to any framework, but the only template is NestJS. Not in v0.1 scope.
