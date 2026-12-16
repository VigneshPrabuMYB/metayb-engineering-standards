# HANDOFF · metayb-engineering-standards v0.1 (for review)

Date: 2026-12-15 · State: **M1 done; PLAN revised (R1–R17); M2 steps 1–5 done (docs aligned; AUTHORIZATION.md approved; template skeleton + `src/core` + secure defaults + fake issuer + PostgreSQL; hooks, lint, architecture, format, commitlint, PR template and `npm run verify` all passing on the template; app-level boundary tests for auth, limits, errors, abuse). R17: the MYB Secure Development Toolkit merged in (phase A done: `guidelines/security/`, security lint rules, dependency-policy and TLS checks, `.npmrc`, `security-audit` and `vet-dependency` commands); phase B done: the Express API template `templates/express-react/apps/api` passes the same tests (133, coverage 96.6 %; `verify` 10/11, audit waiting on the 15-day rule) and `templates/node-nestjs` is removed; phase C done: the React app `apps/web` with a generic sign-in interface (`AuthClient`; the project writes its own adapter), 27 web tests; phase D (notes sample, generator, ZAP, `create`) is next** · Nothing is committed yet (on purpose).

Read this first, then `docs/PLAN.md` (the approved plan; section 4 holds revisions R1–R17, which override anything older) and the five pillar `README.md` files.

---

## 1. What this repo is

The engineering standards for **new** Metayb projects (existing projects come later). The goal: stop the usual 25–30 VAPT findings per product **before code is merged**, so the external VAPT confirms the work instead of finding the problems.

It defines how a project is built and gives a ready-made **express-react project template** (npm workspaces: Express API in `apps/api`; React app in `apps/web`) assembled from the standards. Developers use it at three stages:

| Stage | What they use |
|---|---|
| Start a project | Copy `templates/express-react/` (AGENTS.md, guardrail configs, AI kit, `apps/api/src/core/`); later `npx … create <name>` (R18) |
| Every change | Spec first (`APPLICATION.md` entry + spec PR), TDD with the generator, AI commands, Lefthook hooks, AI edit guards |
| Before the PR | Self-review commands write `reports/review/*.md`, local ZAP scan, PR template; the pod lead signs off |

The repo is organised by **5 pillars** (top-level folders):

| Pillar | Folder | Answers |
|---|---|---|
| Guidelines | `guidelines/` | What to do, and why (AGENTS.md is the single rule file for every AI tool) |
| Guardrails | `guardrails/` | What stops mistakes before a PR (hooks, lint, arch rules, AI edit guards, secure defaults, local ZAP) |
| Harness | `harness/` | What makes the right way easy (5 AI commands, generator, build that packages everything) |
| Coding standards | `coding-standards/` | How code, tests and Git look |
| Governance (R11) | Small standards group (2–3 people); standards-repo changes = 1 group member + 2 pod leads + CHANGELOG; **project** `src/core/**`, guardrail configs, `.metayb.yml` = 1 pod lead + 1 group member; new blocking rules warn for one release first; exceptions = pod lead + group member, expire ≤ 90 days; AI tools on company accounts only, no training on data, no secrets/client data in prompts, admin-managed settings; semver; upgrades via `standards:sync` (R10, M3) |

`templates/express-react/` is **assembled** from the pillars by `harness/build/assemble.mjs`; files there that come from a pillar must not be edited by hand.

## 2. Ground rules for the reviewer (decided by the owner, do not reopen)

- **No commits, and don't ask about committing,** until the owner says so.
- **CI is out of scope.** The DevOps team owns CI gates and Checkmarx. This repo works **before CI only**: no CI workflows, no CI contract, no CI decisions.
- **Node.js / TypeScript scripts only** (developers use Windows and macOS). No bash, no Python.
- **Generic only:** no client names, no real data, no real secrets (test secrets are built at runtime).
- AI tools in scope: **Claude Code, Cursor (renamed Grok Build on 2026-11-30, still uses `.cursor/`), OpenAI Codex**. No Copilot.

## 3. Key decisions

| Area | Decision |
|---|---|
| Platform | GitHub, org `metayb`; stack **express-react** (TypeScript, Express 5 API + React web app, one template with npm workspaces; R17). NestJS was the first stack (steps 1–5) and is in Git history |
| Tiers (R4) | `tier: standard | lite` in `.metayb.yml`, set by pod lead + standards-group member. Lite (internal, no client/personal data): per operation only `data-owner` + `inputs` required, entries may be in the code PR, `pre-pr-review` and ZAP optional; same core, guards, hooks |
| Spec first (R2) | `APPLICATION.md` entries approved through **one spec PR per feature** (GitHub review = proof). AI may draft (`status: draft`) and code in **draft mode**, but the code PR stays blocked until the spec PR merges |
| Boundaries (R1) | App level, tested once in `test/app/`: auth, limits, errors, abuse. Per operation always: data-owner, roles, inputs, edge-cases, response; auth/limits/errors/abuse only where the operation differs from the app default. When relevant: db-schema, integrations, uploads, audit, pii |
| TDD (R6) | Generator first → boundary tests must fail → `test:` commit → code. `pr-description` puts the spec PR link and `test:` commit SHA in the PR body (survives squash); pod lead checks the commit list. No skipped/focused/todo tests after Red |
| Template defaults (R14: defaults only, no library is required; projects swap them without an exception) | Prisma + PostgreSQL (docker-compose), current Node LTS, OIDC/JWT behind `core/auth` with a tiny local fake issuer and seeded users `test-user-a`, `test-user-b`, `test-admin`; Vitest 80% whole-project; ESLint (function ≤ 60 lines, file ≤ 300, complexity ≤ 10, no lint-disable); dependency-cruiser; Prettier; Express 5 with a route table; Zod strict schemas; jose; helmet; pino + pino-http; ESM |
| Hooks (R5) | **Lefthook**. pre-commit: Gitleaks, lint+format staged, block `.env` / build output / files > 5 MB. commit-msg: commitlint. pre-push (≤ 60 s, no Docker): branch name, lint, arch, unit tests. **`npm run verify`** before a PR: all tests on PostgreSQL, coverage ≥ 80%, dependency audit, licence check |
| Secure defaults (R11) | Starter code in `src/core/security` (headers, cookies, CORS allowlist, rate/request limits, CSRF, generic errors); project-owned, but changing a default needs an exception |
| Local ZAP | `npm run scan`, run without login (expect 401s) and with login; baseline + API scan; `zap/rules.tsv` IGNORE/WARN/FAIL |
| AI kit | One source, packaged per tool: commands → skills; guards → each tool's pre-edit hook |
| Governance | Small standards group (2–3 people); changes = 1 group member + 2 pod leads + CHANGELOG; new blocking rules warn for one release first; exceptions = pod lead + group member, expire ≤ 90 days; AI tools on company accounts only, no training on data, no secrets/client data in prompts, admin-managed settings; semver, manual upgrades |

## 4. What is done (M1)

| Part | Files | Notes |
|---|---|---|
| Guidelines (11 docs) | `guidelines/AGENTS.md`, `AUTHORIZATION.md` (R9, approved 2026-12-09, A1–A6), `STANDARDS.md`, `APPLICATION-MD.md`, `TDD.md`, `API-DESIGN.md`, `LOGGING-AND-PII.md`, `ERROR-HANDLING.md`, `DATA-AND-DATABASE.md`, `GIT-AND-SECRETS.md`, `REVIEW.md` | Full content |
| Coding-standards docs | `coding-standards/structure.md`, `naming.md`, `testing.md`, `git.md`, `metayb-yml.md` | Config files in that pillar are M2 stubs |
| 5 AI commands | `harness/commands/*.md`: write-spec (was write-api-spec before 2026-12-16, R23), new-module, write-boundary-tests, pre-pr-review, pr-description | Frontmatter `name` + `description` only (portable SKILL.md). `pre-pr-review` replaced sync-spec, standards-check, security-review and vapt-check (R3) |
| AI edit guards | `guardrails/guards/block-secrets.mjs`, `protect-files.mjs`, `lib/{guard-io,secrets,protected}.mjs` | Exit 2 = deny. Claude: protect-files **asks**. Cursor/Codex: **deny** (no enforced ask). Cursor needs JSON on stdout (`{"permission":...}`) |
| Kit manifest | `harness/kit.json` | Commands, guards, marketplace, template copy map |
| Per-tool sources | `harness/tools/claude/CLAUDE.md` (`@AGENTS.md` import), `harness/tools/cursor/metayb.mdc` | |
| Build | `harness/build/assemble.mjs` (`--check` mode) | Zero dependencies, LF only, deletes stale files in folders it fully owns |
| Generated output | `harness/build/dist/{claude,cursor,codex}/`, `.claude-plugin/marketplace.json`, the AI-kit and pillar files in `templates/express-react/` | 69 files, never edit by hand |
| Tests | `guardrails/guards/test/guards.test.mjs`, `harness/build/test/assemble.test.mjs` | 29 tests, `node:test` |
| Repo tooling | `package.json` (scripts only), `.gitattributes` (LF) | |

### How the AI kit lands in a project

| Tool | Rules | Commands | Guards |
|---|---|---|---|
| Claude Code | `CLAUDE.md` → `@AGENTS.md` | plugin skills `/metayb:<command>` | plugin `hooks/hooks.json`, `PreToolUse` `Edit\|Write`, `node ${CLAUDE_PLUGIN_ROOT}/scripts/*.mjs --tool=claude` |
| Cursor | reads `AGENTS.md` + `.cursor/rules/metayb.mdc` (always on) | `.agents/skills/<cmd>/SKILL.md` | `.cursor/hooks.json` `preToolUse` on `Write` (+ `Delete` for protect-files), `failClosed: true` |
| Codex | reads `AGENTS.md` | `.agents/skills/<cmd>/SKILL.md` | `.codex/hooks.json` `PreToolUse` `^apply_patch$\|Edit\|Write` |

All three also get the Markdown commands in `.metayb/ai-kit/commands/` and the guard scripts in `.metayb/ai-kit/guards/`.

## 5. How to verify (from the repo root, Node ≥ 22)

```
npm test                                   # 29 tests: guards (3 tool input shapes) + build
npm run check                              # every generated file matches its source
npm run build && npm run check             # build again: still no diff (deterministic)
claude plugin validate harness/build/dist/claude
claude plugin validate .                   # marketplace
```

Last run (2026-12-08, Windows, Node 26): all pass. The plugin validator's LICENSE/icon notes apply only to public plugin-directory submissions; not relevant here.

## 6. Please look hard at these

1. **Guard bypasses.** Can an edit reach disk without `block-secrets` or `protect-files` seeing it? Check edit shapes per tool (Claude `Write`/`Edit`, Cursor `Write`/`Delete`, Codex `apply_patch` incl. `*** Move to:`), Windows `\` paths, absolute paths, and tools that write via shell commands (not covered by these hooks; Lefthook + Gitleaks are the second net).
2. **Guards are frozen at M1 scope (R7):** bug fixes only, no new features. Empty or invalid hook input stays **allowed** (decided). Gitleaks in `pre-commit` is the primary secret net; the guards are an early warning.
3. **Secret patterns** (`lib/secrets.mjs`): deliberately high-confidence only. Check false negatives that matter and false positives that would annoy (placeholders, `process.env`, config reads).
4. **Protected paths** (`lib/protected.mjs`): matched by file name anywhere (e.g. any `AGENTS.md`) or by folder prefix (`.github/`, `zap/`, `.metayb/`, `.claude/`, `.cursor/`, `.codex/`, `.agents/`). Too broad or too narrow?
5. **Unverified tool behaviour** (marked `TODO(verify)` in the generated READMEs):
   - Cursor: that agent edits always go through `Write`, so `preToolUse` blocks before the write; matcher syntax for `Write`/`Delete`.
   - Codex: project hooks need a trusted project and a first-run review; confirm the developer step.
   - Claude managed settings: exact value shape of `enabledPlugins` (M3).
6. **Guidelines consistency.** AGENTS.md vs STANDARDS.md vs the command files vs coding-standards docs: same rules, same names, no contradictions.
7. **Build correctness.** Determinism, stale-file deletion limited to fully generated folders, template copy map in `kit.json`.

## 7. Known gaps (expected, not bugs)

- Many files are still **one-line stubs** marked with their milestone (`TODO(M2)`, `TODO(M3)`, `TODO(M4)`). The template copies of M2 configs are stub copies until M2.
- `TODO(decide)` placeholders: standards-group names, who prepares the VAPT baseline. `ticket_pattern: TODO` is deliberate: each project sets it.
- No commits, so the `notes` sample's spec → tests → code history and the `v0.1.0` tag are deferred.
- Repo name in docs: `metayb-engineering-standards` (folder is `engineering-standards`).
- When committing: set the executable bit with `git update-index --chmod=+x` on `harness/build/assemble.mjs`, both guard scripts and `tests/run-acceptance.mjs`.

## 8. Plan from here

The plan is `docs/PLAN.md` section 3; revisions R1–R17 are in its section 4. R17 re-plans M2 into phases A–D (see "M2 re-planned by R17"). In short:

| Milestone | Builds |
|---|---|
| **M2 Template** | 1 ✅ align M1 docs and commands to R1–R4, R6, R11 (commands 8 → 5). 2 ✅ `guidelines/AUTHORIZATION.md` (R9), reviewed before any auth code. 3 ✅ skeleton + `src/core` + secure defaults + fake OIDC issuer + PostgreSQL. 4 ✅ guardrail/format configs, fast `pre-push`, `npm run verify`. 5 ✅ app-level boundary tests in `test/app/`. R17: A ✅ toolkit merged into the pillars; B ✅ Express API template (`templates/express-react/apps/api`): tests ported first, route table, machine callers, `templates/node-nestjs` removed; C ✅ React app (`apps/web`); D: ✅ `notes` sample, ✅ generator (`npm run gen`), ✅ ZAP scan (`npm run scan`, first run: no FAIL; found and fixed a NUL-character 500 in core validation), ✅ `create` command (R18); ✅ M2 sign-off checks (2026-12-15: `verify` 10/11, `scan` no FAIL, `create` installs hooks in the new repository, `pre-push` 37 s with affected unit tests only); still open: the audit overrides (`minimatch` 11.0.10 after 2026-12-15 19:39 UTC, `effect` 3.22.6 from 2026-12-17) |
| **M2.5 Pilot** (R12) | A developer who did not write the standards builds a real feature from the template; `docs/PILOT.md` records time, friction, false positives; rules adjusted |
| **M3 Governance** | ✅ built 2026-12-15 (PLAN R19, R20: `src/core` managed, settings in `config/project.ts`, `project_owned` opt-out): exceptions register `.metayb/exceptions.yml` cited by lint (`metayb/locked-disable`), ZAP, licence and package checks, checked by `verify` (`check:exceptions`); `sync` with `.metayb/managed.json` and `npm run standards:sync`; standards-group, approved tools, admin settings for Claude Code, Cursor and Codex, versioning, releasing, CHANGELOG start. Open: Cursor data terms after its rename, AI-reviewer false positives, pilot-fix lane |
| **M4 Acceptance + docs** | Fixtures per acceptance test (re-checked against R1, R4, R5) + runner; START-A-PROJECT, ADD-A-STACK, README, CHANGELOG |

**On this machine:** install template packages with `CI=true LEFTHOOK=0` (Lefthook skips its install only when both are set; else it installs hooks and a sample `lefthook.yml` into this repo). Gitleaks is **not installed** here, so the secret-scan job was only checked for its "not installed" failure. Pre-push measured 49–63 s (target 60 s) with ~3.5 GB free RAM. A native PostgreSQL service holds port 5432 and another project uses 5433: start compose with `DB_PORT=5434`.
