# HANDOFF · metayb-engineering-standards v0.1 (for review)

Date: 2026-12-08 · State: **M1 done, M2 not started** · Nothing is committed yet (on purpose).

Read this first, then `docs/PLAN.md` (the approved plan) and the five pillar `README.md` files.

---

## 1. What this repo is

The engineering standards for **new** Metayb projects (existing projects come later). The goal: stop the usual 25–30 VAPT findings per product **before code is merged**, so the external VAPT confirms the work instead of finding the problems.

It defines how a project is built and gives a ready-made **node-nestjs project template** assembled from the standards. Developers use it at three stages:

| Stage | What they use |
|---|---|
| Start a project | Copy `templates/node-nestjs/` (AGENTS.md, guardrail configs, AI kit, `src/core/`) |
| Every change | Spec first (`APPLICATION.md` entry + spec PR), TDD with the generator, AI commands, Lefthook hooks, AI edit guards |
| Before the PR | Self-review commands write `reports/review/*.md`, local ZAP scan, PR template; the pod lead signs off |

The repo is organised by **5 pillars** (top-level folders):

| Pillar | Folder | Answers |
|---|---|---|
| Guidelines | `guidelines/` | What to do, and why (AGENTS.md is the single rule file for every AI tool) |
| Guardrails | `guardrails/` | What stops mistakes before a PR (hooks, lint, arch rules, AI edit guards, secure defaults, local ZAP) |
| Harness | `harness/` | What makes the right way easy (8 AI commands, generator, build that packages everything) |
| Coding standards | `coding-standards/` | How code, tests and Git look |
| Governance | `governance/` | Who decides, exceptions, AI-tool admin settings, versioning |

`templates/node-nestjs/` is **assembled** from the pillars by `harness/build/assemble.mjs`; files there that come from a pillar must not be edited by hand.

## 2. Ground rules for the reviewer (decided by the owner, do not reopen)

- **No commits, and don't ask about committing,** until the owner says so.
- **CI is out of scope.** The DevOps team owns CI gates and Checkmarx. This repo works **before CI only**: no CI workflows, no CI contract, no CI decisions.
- **Node.js / TypeScript scripts only** (developers use Windows and macOS). No bash, no Python.
- **Generic only:** no client names, no real data, no real secrets (test secrets are built at runtime).
- AI tools in scope: **Claude Code, Cursor (renamed Grok Build on 2026-11-30, still uses `.cursor/`), OpenAI Codex**. No Copilot.

## 3. Key decisions

| Area | Decision |
|---|---|
| Platform | GitHub, org `metayb`; first stack **node-nestjs** (TypeScript + NestJS); React template later |
| Spec first | Every API needs an `APPLICATION.md` entry approved through a separate **spec PR** (GitHub review = proof). AI may draft (`status: draft`) and code in **draft mode**, but the code PR stays blocked until the spec PR merges |
| Boundaries per API | Always: auth, data-owner, roles, inputs, limits, edge-cases, abuse, errors, response. When relevant: db-schema, integrations, uploads, audit, pii |
| TDD | Generator first → boundary tests must fail → code. No skipped/focused/todo tests after Red |
| Template defaults | Prisma + PostgreSQL (docker-compose), current Node LTS, OIDC/JWT behind `core/auth` with a tiny local fake issuer and seeded users `test-user-a`, `test-user-b`, `test-admin`; Jest 80% whole-project; ESLint (function ≤ 60 lines, file ≤ 300, complexity ≤ 10, no lint-disable); dependency-cruiser; Prettier; class-validator; helmet; throttler |
| Hooks | **Lefthook**. pre-commit: Gitleaks, lint+format staged, block `.env` / build output / files > 5 MB. commit-msg: commitlint. pre-push: branch name, full lint + arch, tests, dependency audit (high/critical), licence check |
| Secure defaults | Starter code in `src/core/security` (headers, cookies, CORS allowlist, rate/request limits, CSRF, generic errors); project-owned after creation |
| Local ZAP | `npm run scan`, run without login (expect 401s) and with login; baseline + API scan; `zap/rules.tsv` IGNORE/WARN/FAIL |
| AI kit | One source, packaged per tool: commands → skills; guards → each tool's pre-edit hook |
| Governance | Small standards group (2–3 people); changes = 1 group member + 2 pod leads + CHANGELOG; new blocking rules warn for one release first; exceptions = pod lead + group member, expire ≤ 90 days; AI tools on company accounts only, no training on data, no secrets/client data in prompts, admin-managed settings; semver, manual upgrades |

## 4. What is done (M1)

| Part | Files | Notes |
|---|---|---|
| Guidelines (10 docs) | `guidelines/AGENTS.md`, `STANDARDS.md`, `APPLICATION-MD.md`, `TDD.md`, `API-DESIGN.md`, `LOGGING-AND-PII.md`, `ERROR-HANDLING.md`, `DATA-AND-DATABASE.md`, `GIT-AND-SECRETS.md`, `REVIEW.md` | Full content |
| Coding-standards docs | `coding-standards/structure.md`, `naming.md`, `testing.md`, `git.md`, `metayb-yml.md` | Config files in that pillar are M2 stubs |
| 8 AI commands | `harness/commands/*.md`: write-api-spec, new-module, write-boundary-tests, sync-spec, standards-check, security-review, vapt-check, pr-description | Frontmatter `name` + `description` only (portable SKILL.md) |
| AI edit guards | `guardrails/guards/block-secrets.mjs`, `protect-files.mjs`, `lib/{guard-io,secrets,protected}.mjs` | Exit 2 = deny. Claude: protect-files **asks**. Cursor/Codex: **deny** (no enforced ask). Cursor needs JSON on stdout (`{"permission":...}`) |
| Kit manifest | `harness/kit.json` | Commands, guards, marketplace, template copy map |
| Per-tool sources | `harness/tools/claude/CLAUDE.md` (`@AGENTS.md` import), `harness/tools/cursor/metayb.mdc` | |
| Build | `harness/build/assemble.mjs` (`--check` mode) | Zero dependencies, LF only, deletes stale files in folders it fully owns |
| Generated output | `harness/build/dist/{claude,cursor,codex}/`, `.claude-plugin/marketplace.json`, the AI-kit files in `templates/node-nestjs/` | 84 files, never edit by hand |
| Tests | `guardrails/guards/test/guards.test.mjs`, `harness/build/test/assemble.test.mjs` | 28 tests, `node:test` |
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
npm test                                   # 28 tests: guards (3 tool input shapes) + build
npm run check                              # every generated file matches its source
npm run build && npm run check             # build again: still no diff (deterministic)
claude plugin validate harness/build/dist/claude
claude plugin validate .                   # marketplace
```

Last run (2026-12-08, Windows, Node 26): all pass. The plugin validator's LICENSE/icon notes apply only to public plugin-directory submissions; not relevant here.

## 6. Please look hard at these

1. **Guard bypasses.** Can an edit reach disk without `block-secrets` or `protect-files` seeing it? Check edit shapes per tool (Claude `Write`/`Edit`, Cursor `Write`/`Delete`, Codex `apply_patch` incl. `*** Move to:`), Windows `\` paths, absolute paths, and tools that write via shell commands (not covered by these hooks; Lefthook + Gitleaks are the second net).
2. **Fail-open on bad input.** Empty or invalid hook JSON is **allowed** (nothing to check). Is that acceptable, or should it deny?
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
- `TODO(decide)` placeholders: ticket key format (`ticket_pattern: TODO`), standards-group names, who prepares the VAPT baseline.
- No commits, so the `notes` sample's spec → tests → code history and the `v0.1.0` tag are deferred.
- Repo name in docs: `metayb-engineering-standards` (folder is `engineering-standards`).
- When committing: set the executable bit with `git update-index --chmod=+x` on `harness/build/assemble.mjs`, both guard scripts and `tests/run-acceptance.mjs`.

## 8. Plan from here

| Milestone | Builds | Checked by |
|---|---|---|
| **M2 Template** | NestJS skeleton; `src/core/*` (auth interface + OIDC/JWT verifier, config, db/Prisma, errors, http, logging, validation); secure-defaults code + tests; fake OIDC issuer + seeded users; PostgreSQL docker-compose; Lefthook; ESLint; dependency-cruiser; dependency audit + licence check; Prettier; Jest 80%; commitlint; PR template; CODEOWNERS.tpl; generator (`npm run gen -- <id> [--draft]`); ZAP scan; the `notes` sample built spec → red → green | Inside the template: `npm ci`, `lint`, `arch`, `test` (incl. db-schema on PostgreSQL, ≥ 80%), `scan` (no FAIL), `lefthook run pre-commit` / `pre-push` |
| **M3 Governance** | standards-group, repo CODEOWNERS, approved-tools (note the Cursor → Grok Build rename), Claude managed settings JSON + Cursor/Codex admin notes, exceptions (90-day expiry), VERSIONING, RELEASING | JSON valid; settings keys checked against current docs; cross-links work |
| **M4 Acceptance + docs** | One bad-change fixture per acceptance test (1–12 incl. 3a, 8a–c, 9a–b) + `tests/run-acceptance.mjs`; START-A-PROJECT, ADD-A-STACK, README, CHANGELOG | Every bad fixture fails its named check; the clean fixture passes everything |

**Before M2 on this machine:** start the Docker engine; Lefthook will come in as a template dev dependency; Gitleaks needs installing (winget/brew or its Docker image).
