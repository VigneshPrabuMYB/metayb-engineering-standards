# PLAN · metayb-engineering-standards v0.1

Status: **approved**; **revised 2026-12-08** after the M1 design review (section 4, R1–R13; R14–R16 added 2026-12-09; **R17 added 2026-12-14: merge with the MYB Secure Development Toolkit and switch the template to Express + React**; **R18 added 2026-12-14: one `npx` command adds the standards to a project**). **M1 done**; M2 steps 1–5 done on NestJS; M2 is now re-planned as phases A–D below (R17). Handoff for reviewers: `docs/HANDOFF.md`.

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
│   └── ★ cli/metayb.mjs  create · sync · add                 create: M2 phase D · sync: M3 · add: after the pilot (R18)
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
│                  .github/pull_request_template.md  generator/  (npm script `standards:sync` calls the CLI, R18)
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

### M2 Template: guardrails + coding-standards configs, assembled into the template (node-nestjs for steps 1–5; express-react since R17)
**Builds, in this order:**
1. ✅ **Align M1 to the revisions.** Update `AGENTS.md`, `STANDARDS.md`, `TDD.md`, `APPLICATION-MD.md`, `REVIEW.md`, `testing.md`, `git.md`, `metayb-yml.md` for R1–R4, R6, R11. Commands 8 → 5 (R3): update `harness/commands/`, `kit.json` and the build tests, then rebuild.
2. ✅ **Authorization design** (approved 2026-12-09, decisions A1–A6) (R9): write `guidelines/AUTHORIZATION.md` and get it reviewed before any `src/core/auth` code.
3. ✅ **Skeleton and core** (done 2026-12-09; `npm run verify` 72 tests, coverage 94/87/95/97): NestJS app skeleton; `core/*` (auth interface + OIDC/JWT verifier, config, db, errors, http, logging, validation), using the template's default libraries (R14: defaults, not requirements); secure-defaults starter code + unit tests; fake OIDC issuer + seeded users (`test-user-a`, `test-user-b`, `test-admin`); PostgreSQL in docker-compose.
4. ✅ **Guardrail and format configs** (done 2026-12-09; decisions in R15): Lefthook with a fast `pre-push` (R5); ESLint (banned imports **by concern**, listing every common package per concern, R14; no lint-disable for chosen rules, size/complexity limits, no skipped tests); dependency-cruiser; dependency audit + licence check; Prettier; Jest (80% threshold); commitlint; PR template (records the `test:` commit, R6); `governance/sensitive-paths.md` for DevOps (R11; no CODEOWNERS shipped); `npm run verify` (R5).
5. ✅ **App-level boundary tests** (done 2026-12-09; decisions in R16; `npm run verify` 103 tests, coverage 95/89/97/98) in `test/app/` (R1): every route requires login unless marked public; global rate and body limits; error format; "not found" and "not yours" identical.
6. **`notes` sample, built by hand**, standard tier, spec → red → green (R13).
7. **Generator** extracted from `notes` (`npm run gen -- <id> [--draft]`), reads `tier` from `.metayb.yml` (R4); its code templates are project-owned so a project that swaps a library edits them (R14).
8. **ZAP scan:** `npm run scan`, with and without login.

#### M2 re-planned by R17 (2026-12-14): one merged standard, Express + React template

Steps 1–5 above were built on NestJS (commit 6f3effe) and proved the design. R17 keeps every rule and moves the template to Express + React, and folds the MYB Secure Development Toolkit into the pillars. Order:

- ✅ **A. Merge the toolkit's material into the pillars** (done 2026-12-14): its 11 principles and 13 area pages → `guidelines/security/`, adapted to our decisions; its security lint rules (incl. `eslint-plugin-security`, `eslint-plugin-regexp`) → our ESLint config; its TLS and dependency-policy guards → `guardrails/checks/`; its plan and change reviewers folded into `write-api-spec` and `pre-pr-review`; its weekly auditor and package vetter → two new commands; its Checkmarx coverage map → `guidelines/security/`; the 15-day package wait → template package settings. Everything built for Claude Code, Cursor and Codex.
  - **Built:** `guidelines/security/` (README index, principles, 13 areas, coverage map; copied to `.metayb/security/`); 13 security lint selectors + `eslint-plugin-security` 4.2.1 + `eslint-plugin-regexp` 3.3.3, locked against inline disables; `check-dependency-policy.mjs` (whole installed tree, data in `guardrails/dependencies/policy.yml`, project exceptions in `.metayb/dependency-exceptions.yml`) and `check-tls.mjs`, both run by `verify` (now 11 steps); `.npmrc` from `guardrails/dependencies/npmrc` (`min-release-age=15`, `save-exact`; `engines.npm >=11.10.0`); `write-api-spec` security self-check; `pre-pr-review` security section with blast radius, area pages, ADRs, false-positive log and a 4-level severity; new commands `security-audit` and `vet-dependency`. All test-first.
  - **Decided 2026-12-14 (for B):** `trust proxy` is a hop count, `TRUST_PROXY_HOPS` default 0 (true/false refused); the user ID claim is configurable, `AUTH_USER_ID_CLAIM` default `oid` (the fake issuer issues it; email never accepted); machine callers are built in B as a route option naming a core verifier (HMAC signature or service key), acting as a system actor with its own policy rows; the 5 template packages with install scripts are on `allowScripts`, pinned to the version (done).
  - **Also decided 2026-12-14:** vendor data (outbound responses, webhook payloads) is typed, not strict (unknown fields dropped); request input stays strict; a route may declare a `headers` Zod schema over named headers; uploads/downloads are designed (area 07) but built only when a project needs one; a session project's session cookie is `SameSite=Lax` with Origin/CSRF checks.
  - **Still open:** the front-end auth library (asked at C).
- ✅ **B. Express API template** (done 2026-12-14): `templates/express-react/apps/api`. Tests ported first (seen failing), then `src/core` rebuilt on Express 5. `npm run verify` 10 of 11 PASS: 133 tests, coverage 96.6 / 92.2 / 96.4 / 98.1 %; the audit step fails only on two dev-only advisories whose fixes are still inside the 15-day wait (below).
  - **Built:** route table in `src/core/routing`: `defineFeature({ name, policy, routes })` and `route({ method, path, action | public, caller?, params/query/body/headers, rateLimit?, status?, handler })`; core runs route rate limit → login (401) → policy (403) → strict Zod validation (400) → handler; startup refuses (listing every problem) a route without an action or public reason or with both, an action that is not an API id of its feature or has no policy row, an unregistered machine caller or a public machine route, a non-strict request schema, a duplicate route, and any route added to Express outside the table. Machine callers (`hmacSignature` over the raw body, `serviceKey`) act as `system:<name>`. Route `headers` schemas: only declared headers reach a handler. Validation details follow API-DESIGN.md (`[{ field, issue }]`; the NestJS version did not). Config with Zod (`TRUST_PROXY_HOPS`, `AUTH_USER_ID_CLAIM`). pino + pino-http; Vitest for both apps; ESM. Pillars: `guardrails/lint/express-react` (root config, `@vitest/eslint-plugin`, `express` banned in features; 13 tests), `guardrails/arch/express-react` (`.dependency-cruiser.cjs`; 8 tests), `guardrails/secure-defaults/express-react`, `coding-standards/testing-config/express-react`, `coding-standards/format/express-react`, `guardrails/dependencies/express-react`. The check scripts read every workspace. Docs moved to the route table: `AUTHORIZATION.md` (rules and A1–A6 unchanged), `AGENTS.md`, `structure.md`, `testing.md`, `naming.md`, `STANDARDS.md`, `REVIEW.md`, `API-DESIGN.md`, `pre-pr-review`, `security-audit`, `sensitive-paths.md`.
  - **Removed:** `templates/node-nestjs` and its pillar folders (in Git history at 6f3effe).
  - **Waiting on the 15-day rule:** `effect` 3.22.6 (under the Prisma CLI) can be installed from 2026-12-17, `minimatch` 11.0.10 (under ESLint, low) from 2026-12-15; then add the exact override and re-run `verify`.
  - **Found and fixed on the way:** the NestJS limits test's stack-trace regex had lost its backslashes and checked nothing; Lefthook had again installed a hook and a sample `lefthook.yml` in this repo (removed; `repo-safety` test caught it).
- ✅ **C. React app** (done 2026-12-14): `templates/express-react/apps/web` (Vite 8 + React 19 + TypeScript, Vitest + Testing Library in jsdom). Tests written first and seen failing. 27 web tests, coverage 99.2 / 89.5 / 100 / 100 %; `npm run verify` 10 of 11 PASS (audit as in B).
  - **Decided 2026-12-14:** sign-in stays **generic**: the template ships no sign-in method, only the `AuthClient` interface (sign in, sign out, current user, access token, subscribe) and `localDevAuth` for local development and tests (refused in a production build). Each project writes one adapter (single sign-on, mobile/email OTP, password) in `apps/web/src/sign-in.ts`; security area 02 now sets the rules for every method, with OTP rules added. Local development uses **separate origins + CORS** (`CORS_ORIGINS=http://localhost:5173`). **Component tests only**; browser end-to-end tests later. `esbuild` added to `allowScripts`.
  - **Built:** `src/core/config` (the only reader of `import.meta.env`; https API required in production), `src/core/auth` (`AuthClient`, `AuthProvider`/`useAuth`, `localDevAuth`, tokens in memory only), `src/core/api` (`createApiClient`: bearer token, `credentials: 'omit'`, Zod-checked responses, `ApiError` from the API error format, paths only), a sample status page. The fake issuer now answers cross-origin requests from local pages (no credentials).
  - **Guardrails:** front-end lint rules for `apps/web` (toolkit patterns: tokens in browser storage, unsanitised `dangerouslySetInnerHTML`, `target="_blank"` without `rel`, secret-looking `VITE_` names; plus `import.meta.env` only in core/config, `fetch` and HTTP libraries only in core/api, core only from its public entry, size limits), `apps/web/.dependency-cruiser.cjs` (public entry, no cross-feature, core never imports features, no cycles). 5 new lint tests, 3 architecture tests.
  - **Found on the way:** the ReDoS rule flagged two trailing-character regexes in the new code (replaced).
- **D. Remaining work.** Progress:
  - ✅ **`notes` sample** (2026-12-15, decided 2026-12-14: all 5 operations; `user` own for all, `admin` any for list/get and own for create/update/delete; version check with 409 `version_conflict`). Spec first in the template's `APPLICATION.md`; 33 boundary tests written and seen failing (32 red, the index check passed because the migration came first), then the code. Prisma `Note` model + migration with CHECK constraints (title 1–200 after trimming, body ≤ 10,000, version ≥ 1); cursor paging ordered by (createdAt, id); soft delete. Web page `apps/web/src/features/notes` (list, load more, create, edit with version, delete, field errors, conflict message; responses checked against strict schemas): 9 component tests. Test app gained `actors()` (fresh user IDs per test file, so files run in parallel against one database) and `db`. `eslint-plugin-react-hooks` 7.1.1 added (rules-of-hooks, exhaustive-deps); `vitest/valid-expect` allows Vitest's message argument.
  - ✅ **Generator** (2026-12-15): `npm run gen -- <api id> [--draft]` (`generator/new-module.mjs` from `harness/generator/express-react/`). It reads the entry and `tier`, refuses an unapproved standard-tier entry without `--draft` (then marks the test file DRAFT), creates `<feature>.feature.ts` and `.schemas.ts` for a new feature and one `it.todo` per boundary, and never overwrites. Service and repository are written in Green following `notes`. 7 tests, including lint and Prettier of the output against the template and that the `notes` entries give the hand-built shape.
  - ✅ **ZAP scan** (2026-12-15; decided: Docker image, OpenAPI from the route table, High + Medium fail): `npm run scan` (`zap/scan.mjs` from `guardrails/zap/`). It recreates a separate `app_scan` database, writes the OpenAPI description from the route table (`apps/api/src/openapi.ts`, Zod 4 `z.toJSONSchema`, never served), starts the API, and runs ZAP's API scan twice: without login and as `test-user-a` (token passed through the environment, never the command line). High/Medium fail unless `zap/rules.tsv` says IGNORE/WARN with a reason. First run: no FAIL; it found a **real bug**: text with a NUL character gave 500 (PostgreSQL refuses it). Fixed in core validation for every feature: NUL and lone surrogates now get 400 `invalid_character`.
  - ✅ **`create` command** (2026-12-15; decided: from this Git repo by tag): `npx github:<org>/metayb-engineering-standards#<tag> create <name>` (`harness/cli/metayb.mjs`, `bin` in the repo `package.json`). Copies `templates/express-react` without installed, built or `.env` files, names the project, runs `git init -b main` then `npm ci` (so the hooks install into the new repository). `sync` and `add` say when they arrive. 3 tests.
  - Lefthook: its install script skips only when both `CI` and `LEFTHOOK=0` are set, so template packages in this repo are installed with `CI=true LEFTHOOK=0` (`LEFTHOOK=0` alone leaked hooks into this repo).
  - ✅ **M2 sign-off checks** (2026-12-15): standards repo `npm test` 120/120 and `check` clean; template `verify` 10/11 (171 API + 36 web tests; only the audit fails, on the dev-only `effect` advisory), `scan` no FAIL (after the NUL fix), a project made with `create` installs its hooks into its own repository (none in this repo), `pre-push` 37 s with affected unit tests only (decided 2026-12-15).
  - Still to do: the `effect` 3.22.6 override from 2026-12-17 (then `verify` 11/11), the `minimatch` 11.0.10 override (Low, after 2026-12-15 19:39 UTC); then M2.5 pilot, M3 (with the toolkit's security-ADR and false-positive design for exceptions), M4. `templates/node-nestjs` was removed after B passed the same tests (2026-12-14).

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
**Status (2026-12-15): built (R19).** `standards-group.md`, `exceptions.md` (+ the register and its checks), `approved-tools.md`, `ai-admin-settings/` (Claude JSON + `claude-code.md`, `cursor.md`, `codex.md`, checked against the vendors' docs on 2026-12-15), `VERSIONING.md`, `RELEASING.md`, `sync` + `standards:sync`, a starting `CHANGELOG.md`. Not built here by decision: `.github/CODEOWNERS` (DevOps). Standards repo: 135 tests pass. Open: Cursor's rename to "Grok Build" (re-check data terms), whether AI-reviewer false positives also need register entries, how pilot findings change rules after M3.
**Builds:** `standards-group.md` (incl. who assigns the tier, R4), this repo's `.github/CODEOWNERS`, `approved-tools.md`, `ai-admin-settings/` (Claude managed settings JSON, Cursor and Codex setup notes), `exceptions.md` (90-day expiry), `VERSIONING.md`, `RELEASING.md`, and the `sync` command of the CLI (R10, R18).
**Checked by:** JSON validity of `claude-managed-settings.json`; settings keys verified against Claude Code docs; every doc cross-links correctly; `sync` run against a fixture project updates the assembled files, shows the diff and leaves project-owned files untouched.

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
| R5 | **Fast `pre-push`, full check in `npm run verify`.** `pre-commit` unchanged. `pre-push`: branch name, lint, arch, unit tests (no Docker); target ≤ 60 s. `npm run verify`, run before opening a PR: all tests incl. boundary and `db-schema` on PostgreSQL, coverage ≥ 80%, dependency audit, licence check. ZAP stays `npm run scan`. `verify` is a local command; DevOps may call it, but this repo still writes no CI workflow or CI contract. *2026-12-15:* every unit test on push took 87 s on Express, so `pre-push` runs only the unit tests affected since the base branch (`develop`, else `main`; Vitest `--changed`), in the workspaces the branch touched (all of them when a root dependency file changed); 37 s measured. `npm run verify` still runs every test. | A slow, Docker-dependent `pre-push` gets skipped with `--no-verify`. | `lefthook.yml`, `testing.md`, `guardrails/README.md`, `AGENTS.md` §8, `STANDARDS.md` Rule 6 |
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
| R17 | **One merged standard; Express + React** (decided 2026-12-14). This repo absorbs the MYB Secure Development Toolkit (better of each: our template, spec-first, TDD, enforced authorization and local checks; its principles, 13 area pages, security lint rules, guards, auditor and package-vetting agents, Checkmarx map). Template switches from NestJS to **Express + React** in one template with npm workspaces (`apps/api`, `apps/web`); NestJS template removed (kept in Git history). Defaults: **OIDC bearer tokens** (better-auth sessions documented as the alternative), **Prisma**, **Zod strict** (unknown fields → 400). Authorization mechanism: **route table** (`defineFeature` + `route()`: method, path, action or public reason, Zod schemas, handler; core runs login, policy and validation; any route added another way stops the app at startup), same rules as A1–A6. The toolkit's plan and change reviewers fold into our commands; its weekly auditor and package vetter become new commands. **CI stays out** (DevOps); our decisions R15–R16 (Gitleaks on each laptop, app-level rate limit) override the toolkit's text where they differ. Order: merge material (A), API (B), web (C), then the rest (D). |
| R18 | **One `npx` command adds the standards to a project** (decided 2026-12-14). A small Node CLI in this repo (`harness/cli/metayb.mjs`, `bin` in `package.json`, no dependencies), run as `npx github:<org>/metayb-engineering-standards <command>`. **`create <name>`** (M2 phase D): copies the template into a new folder, sets `standards_version`, prints the next steps (`npm ci`, set `tier` and `ticket_pattern`, `docker compose up -d`, `npm run verify`). **`sync <version>`** (M3; replaces the separate `standards-sync` script of R10, same rules: managed files only, diff shown first, project-owned files untouched); the template's `npm run standards:sync` calls it. **`add`** (existing, mid-way projects; **after the pilot, not in v0.1**): scans the project, shows a plan, waits for the developer's OK, then adds the standards in layers on a `chore/` branch: (1) AI rules, commands and guards; (2) Git hooks on new changes only; (3) lint rules with existing findings recorded once so only new ones fail; (4) `verify` checks (fix or record an exception); (5) spec-first and TDD for new features; (6) `src/core` structure and route-table authorization, one concern at a time. For an existing project, coverage is "must not go down" instead of 80%. Scope of v0.1 stays **new projects only**. | One entry point for new projects, upgrades and (later) existing projects, the same for Claude Code, Cursor and Codex users; Node only, so it runs the same on Windows and macOS. A GitHub template repo covers new projects only, and a plugin command covers Claude Code users only. | `START-A-PROJECT.md` (M4), `metayb-yml.md`, `VERSIONING.md`, `RELEASING.md`, `setup-guide.md`, `harness/README.md` |
| R19 | **M3 governance decisions** (2026-12-15). Exceptions: one register per project, `.metayb/exceptions.yml` (`eslint:`, `licence:`, `package:`, `zap:`, `standard:` rules; two approvers; ≤ 90 days); a locked lint rule may be disabled only on a line citing a live id (`metayb/locked-disable`), ZAP IGNORE/WARN lines cite one, licence and package checks read it, `verify` fails on an expired or invalid entry; accepted risks also get a security ADR. Standards group named as a GitHub team, `@<org>/standards-group`. **Standards-repo changes: one pod lead** (replaces 1 group member + 2 pod leads). This repo's CODEOWNERS: DevOps. Claude Code managed settings: baseline (plugin forced on, `.env`/key files unreadable, bypass mode off); Cursor and Codex: the closest equivalents. `sync`: managed files listed with hashes in `.metayb/managed.json` (written by the build), local edits stop it, `--overwrite` after review; `npm run standards:sync -- <version>` reads `standards_repo` from `.metayb.yml`. M3 built before the pilot (R12) because the pilot waits on the `effect` pin and an owner. | A developer with a valid edge case was stuck behind locked rules; upgrades had no tool; the approval rule was too heavy for a small team. | `governance/*`, `guardrails/checks/lib/exceptions.cjs`, `check-exceptions.mjs`, `eslint.config.mjs`, `zap/scan.mjs`, `harness/cli/sync.mjs`, `standards-sync.mjs`, `kit.json` |
| R20 | **`src/core` is managed by the standards** (2026-12-15), in both apps, tests included: `managedFolders` in `kit.json` adds the committed core files to `.metayb/managed.json`, so `sync` delivers core fixes. The project's own environment variables move to a project-owned file per app, `src/core/config/project.ts` (a Zod object; core validates it with its own at startup and exposes `config.project`; a core name is refused, and web names must start with `VITE_`). A library swap inside core (R14) lists the folder under `project_owned` in `.metayb.yml`; `sync` skips it and lists what it skipped; never `core/security/`, whose defaults change only with an exception (replaces R11's "core/security is the project's"). | A fix to core (e.g. the NUL-character fix of 2026-12-15) would never reach existing projects; deciding before the first project exists avoids a mass conflict later. | `kit.json`, `assemble.mjs`, `harness/cli/sync.mjs`, both `core/config`, `STANDARDS.md`, `AGENTS.md`, `metayb-yml.md`, `VERSIONING.md` |
| R21 | **`sync` manages the standards' `package.json` scripts** (2026-12-15): `managedScripts` in `kit.json` (root and both apps) records each script's value in `.metayb/managed.json`; `sync` adds, updates and removes them one by one (`package.json scripts.<name>` in the plan), stops on one the project edited or a project script with a new standards name (`--overwrite` after review), and never touches the project's own scripts, dependencies or other fields. Dependencies stay upgrade steps in `CHANGELOG.md`. | Otherwise the first upgrade adding a check (e.g. `check:exceptions`) breaks `verify` in every project until fixed by hand. | `kit.json`, `assemble.mjs`, `harness/cli/sync.mjs`, `VERSIONING.md`, `RELEASING.md` |
| R22 | **v0.1 goes to pod leads with existing projects** (decided 2026-12-16). `v0.1.0` is released to 4–5 pod leads whose projects are about a quarter built, instead of a single-developer pilot on a new project; feedback comes to the standards owner in person and the repo is updated from it. New command `add` puts the standards into an existing Node project (npm, Git): rules as `.metayb/AGENTS.md`, AI commands and guards, hooks (secrets, banned files, commit message, branch name), the dependency checks and `.metayb.yml` (`stack: existing-node`), from an assembled kit `templates/existing-node`; the project's structure, formatting and lint are kept; Husky, Lefthook, Yarn/pnpm or a clashing script stop it before it writes. Existing problems go into `.metayb/baseline.json` (warnings; only new problems fail; it only shrinks). Lint, architecture and size rules for existing projects follow in v0.1.1, with the baseline. The repo stays on the owner's account (`standards_repo: github:VigneshPrabuMYB/metayb-engineering-standards`) until after this round. `effect` 3.22.6 installed one day early as a recorded one-off (CHANGELOG). |
| R23 | **Spec every kind of work, not only APIs** (decided 2026-12-16). `APPLICATION.md` entries gain `kind:` (`api` default, `page`, `job`, `data-change`, `integration`), each with its own boundary tags and required tags per tier. `write-api-spec` → `write-spec`; the generator writes pending tagged tests for every kind (pages in `apps/web`, the rest in `apps/api`); lint checks page test names; `check:todo` searches `.tsx`. Existing projects (`add`) follow spec-first for new features and get `write-spec` + `write-boundary-tests`; old code needs no entries. The format ships to projects as `.metayb/spec-format.md`. `.metayb.yml` `api_spec` → `spec_file` (old name still read). Released in `v0.1.0`: the version stays 0.1.0 and the tag was moved to the commit that adds it (decided 2026-12-16). | The API was an example: pages, jobs, data changes and integrations carry the same risks (access, running twice, rollback, partner failures) and were not specified or tested first. | `APPLICATION-MD.md`, `AGENTS.md` §1–2, `AGENTS-existing.md` §2–3, `TDD.md`, `testing.md`, `harness/commands/`, `kit.json`, generator, lint, `check-todo-tests` |

## 5. Decided at plan review

| Topic | Decision |
|---|---|
| ORM / migrations | **Template default: Prisma** (not required, R14): `schema.prisma` declares tables and DB constraints; Prisma migrations; `core/db` wraps the client; `db-schema` tests run against PostgreSQL. A project may use any ORM or query builder that keeps constraints in the database and queries parameterised |
| Node version | Template targets the **current Node LTS** via `engines` (TODO(verify) the exact LTS line at build time) |
| Fake OIDC issuer | A **tiny Node service** in `guardrails/test-auth/` (cross-platform, no third-party image) |

## 6. Things I'm unsure of / will verify (`TODO(verify)`)

- Cursor and Codex packaging formats (rules, commands, hooks) and whether they can run the guard scripts natively; fallback is Lefthook + following the Markdown command.
- Claude Code plugin layout, marketplace manifest and managed-settings keys (from current docs).
- ~~ZAP Docker image name, scan script names and how to pass the test user's bearer token to the API scan.~~ Settled in phase D (2026-12-15): `ghcr.io/zaproxy/zaproxy:stable` unless `ZAP_IMAGE` is set (pinning is DevOps'), `zap-api-scan.py`, the token through `ZAP_AUTH_HEADER` / `ZAP_AUTH_HEADER_VALUE` in the environment.
- Exact ESLint rule names for: no skipped/focused/todo tests, no lint-disable for chosen rules, max-lines, complexity.
- Licence-check and dependency-audit tool choice and flags (npm-native where possible).
- Lefthook install method on Windows + macOS (npm package vs binary).
- Whether `pre-push` (branch, lint, arch, affected unit tests) stays ≤ 60 s on Windows (R5): 37 s measured on 2026-12-15; confirm in the pilot.
- Where `sync` fetches a tagged release from: a Git tag download or an npm package (R10, R18).
- That `npx github:<org>/<repo>` works from a **private** repository on Windows and macOS with the developer's Git credentials (`gh auth login` + `gh auth setup-git`), and how to pin a release tag (`#v0.1.0`) (R18). Needs the repository moved to the organisation first.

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
- ~~A template for Express projects~~: decided, the template moves to Express + React (R17)
- ~~How a developer adds the standards to a project~~: decided, the `npx` CLI (R18); existing projects after the pilot
