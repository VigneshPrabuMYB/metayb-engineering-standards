# HANDOFF · metayb-engineering-standards

Date: 2026-12-29 · State: **`v0.1.2` released** (2026-12-29, tag on the merge commit of the `fix/v0.1.2` PR): the standards' own lint for existing projects (PLAN R26) and the 11 fixes from a pilot's trial (`docs/SUPPORT.md` §8, 2026-12-28). Repo tests 174 (173 pass with `GITLEAKS` set; the Lefthook-in-repo test skips in a worktree). Tested end to end on Windows: `add` on a pilot-shaped backend, real hooks and push, `sync` from a real v0.1.1 project, `create` and commits in a template project. pnpm and Husky support (PLAN R25, `v0.2.0`) is separate, uncommitted on `feat/pnpm-husky` in the main checkout; it will need rebasing on v0.1.2 (both touch `verify.mjs`, `add.mjs`, `lefthook-existing.yml`, `project.cjs`, `SUPPORT.md`).

Read this first, then `docs/CONTRIBUTING.md` (how the repo is worked on), `docs/PLAN.md` (§4 revisions R1–R24 override anything older), `docs/SUPPORT.md` (support context and the report log in §8) and `CHANGELOG.md`.

---

## 1. Ground rules from the owner (don't reopen)

- **Commit, push, merge or tag only when the owner asks in that conversation.** Never ask about committing. When asked: branch `chore/<slug>`, PR into `main`, merge commit (like PRs #1–#5), then tag if it is a release.
- **Ask, never assume, for any open decision.** Batch questions with a recommended option first.
- **Out of scope, owned by DevOps:** CI, GitHub repo settings, branch protection, CODEOWNERS, Docker image pinning. Don't decide them; at most list facts DevOps can use.
- **Node.js / TypeScript scripts only** (developers use Windows and macOS). No bash or Python in the repo.
- **Generic content only** in the repo: no client or project names, no real data, no real secrets (test secrets are built at run time).
- **Reproduce before fixing** a developer report; tests first; `npm run build` after editing any pillar file (never edit `templates/*` copies of pillar files by hand).
- **Support role** (`docs/SUPPORT.md` §1): diagnose first; never open `.env` files; never weaken a check (`--no-verify`, baseline lines, exceptions register); classify each report as project change, known limit or standards bug, and add a row to §8.
- AI tools in scope: Claude Code, Cursor (renamed Grok Build; still `.cursor/`), Codex. No Copilot.
- The owner wants blunt, candid reviews with concrete costs.

## 2. What this repo is

Engineering standards for Metayb projects, in **5 pillars**, released as one version. Goal: stop the usual 25–30 VAPT findings per product before merge, so external VAPT confirms instead of discovers.

| Pillar | Folder | Holds |
|---|---|---|
| Guidelines | `guidelines/` | `AGENTS.md` (template projects), `AGENTS-existing.md` (existing), `STANDARDS.md` (7 rules), spec format `APPLICATION-MD.md` (kinds: api, page, job, data-change, integration), TDD, API design, `AUTHORIZATION.md`, data, errors, logging, `security/` (11 principles, 13 area pages, Checkmarx map) |
| Guardrails | `guardrails/` | Lefthook hooks + `gitleaks.toml`, checks behind `npm run verify`, ESLint config, dependency-cruiser, AI edit guards, secure defaults, fake OIDC issuer, ZAP scan, dependency policy and licences |
| Harness | `harness/` | 7 AI commands, `kit.json`, CLI (`create`, `add`, `sync`), generator, `build/assemble.mjs` |
| Coding standards | `coding-standards/` | git, naming, structure, testing, `.metayb.yml` reference, commitlint, Prettier, PR template |
| Governance | `governance/` | exceptions, approved tools + admin settings, sensitive paths, standards group, versioning, releasing |

`npm run build` assembles two kits: **`templates/express-react`** (new projects: Express 5 API in `apps/api`, React 19 app in `apps/web`, npm workspaces) and **`templates/existing-node`** (what `add` copies). Hand-written in the kits: each `README.md`, each `.metayb.yml` (its `standards_version` is set by hand at release; a test checks it).

Developers use it via `npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.1 <create <name> | add>`, then `npm run standards:sync -- <version> [--apply]` to upgrade. The repo is private on the owner's account; users are Read collaborators.

## 3. Status

### Done and working

| Area | State |
|---|---|
| Guidelines | Complete; spec-first covers every kind of work (R23) |
| Template | `src/core` (route table, login, policy, strict Zod, secure defaults), `notes` sample, generator (`npm run gen`), React app with generic `AuthClient`. `verify` 12/12, `scan` no FAIL |
| Guardrails | Hooks (pre-commit, commit-msg, pre-push ≈37 s), locked security/architecture/size lint, dependency-cruiser, 12 verify checks, edit guards (Claude asks; Cursor/Codex deny), Gitleaks ≥ 8.20 with `.gitleaks.toml` allowing only `.metayb/managed.json` (R24), 15-day wait, install-script allow-list, policy, licences |
| CLI | `create`, `add` (baseline in `.metayb/baseline.json`), `sync` (managed files with hashes, stops on local edits, `project_owned`) |
| Governance (M3) | Exceptions register + checks (lint `metayb/locked-disable`, ZAP, licence, package, `check:exceptions`); approvals; admin settings for all three tools |
| Releases | `v0.1.0` (2026-12-16, tag moved once, recorded), `v0.1.1` (2026-12-17, all RELEASING.md step 4 checks passed) |
| Docs outside the repo | Developer guide artifact `79e88cc3-f04a-4b20-8ffd-930a22234fd0` (shared with the org, updated for v0.1.1); pod-lead study guide artifact `5693e8fe-6c95-4636-b4f2-d26b32f2d17a` (private to the owner) |

### Partial, needs enhancement

| Item | Gap → plan |
|---|---|
| Existing projects: lint, architecture, size rules | **Built in v0.1.2** (`.metayb/lint/`, own tools and lockfile; `npm run lint:standards` in `verify` and `pre-push`; old findings in `.metayb/lint-suppressions.json` and `.metayb/arch-known-violations.json`). No type-aware rules, no Vue/Svelte |
| `add` refuses pnpm/Yarn and Husky | Known limits → pnpm support and adding steps into `.husky/` proposed; **waiting on the owner's decision** (pnpm workspace report, SUPPORT §8) |
| `ticket_pattern` error message | **Fixed in v0.1.2** (example quoted in the error, `add` and `create`) |
| Template audit failure (`mysql2` ≤ 3.24.6 under the Prisma CLI, GHSA-f763-mv98-7rv9) | **Fixed in v0.1.2**: override to 3.26.6. npm 11 doesn't apply a new override to an existing lockfile entry (and drops the package if the entry is deleted), so the lockfile entry was replaced by hand and checked with `npm ci`, `npm install` and the audit. Template `verify` 12/12, `scan` 0 failing |
| Project already has `lefthook.yml` | Merged by hand → automatic merge later |
| Test-first commit order | Checked only by the pod lead → optional automated check later |
| Cursor guard | Whether a deny stops the write before it happens is unverified → test on a real install |
| Real-Gitleaks kit test | Skips without Gitleaks on PATH or `GITLEAKS=<binary>` → install Gitleaks on the release machine |
| `pre-push` ≤ 60 s | Measured on this machine only → confirm on developer laptops |
| Uploads/downloads | Designed (area 07), not built → when a project needs it |
| `docs/PLAN.md` §3 | Says the audit overrides are still to do; done (verify 12/12). Refresh M2/M2.5/M4 status lines |

### Not started

| Item | Notes |
|---|---|
| **M4 acceptance tests** | `tests/run-acceptance.mjs` is a stub; `tests/fixtures/bad-changes` empty. One bad fixture per guardrail, runner proves each check catches it |
| **VAPT baseline** `docs/VAPT-MAP.md` | Needed to measure success; owner not chosen |
| **Rollout measurements** | R22 replaced the pilot; nothing records time to first green endpoint or friction beyond SUPPORT §8 |

### Waiting on others

| Who | What |
|---|---|
| Owner | pnpm/Husky decision; standards-group names; who prepares the VAPT baseline; announce v0.1.1 (RELEASING step 7); move the repo to the company org after the feedback round; re-check Cursor's data terms since the Grok Build rename (before buying or renewing seats); whether AI-reviewer false positives also need a register entry (today: the one-line log in `docs/security/false-positives.md`); how feedback changes rules before 1.0 (a fast lane, or the full process with warn-first) |
| DevOps | CI running `npm run verify` on PRs (closes the `--no-verify` gap); branch protection requiring **both** a pod lead and a standards-group member on protected paths (CODEOWNERS accepts any one owner); the standards-group GitHub team |
| Claude admin | Apply `governance/ai-admin-settings/claude-managed-settings.json` (plugin `ref` now `v0.1.1`) |
| Pod leads | Set `ticket_pattern` (quoted) and `tier` in `.metayb.yml`; one pilot project's push is waiting on this |

### Suggested next steps (owner confirmed step 1 on 2026-12-21; the order of the rest is not confirmed)

1. ~~Root `README.md` + `docs/START-A-PROJECT.md`~~ written 2026-12-21, with `ADD-TO-A-PROJECT.md`, `CONTRIBUTING.md` and `ADD-A-STACK.md`; review and commit.
2. Owner's pnpm/Husky decision.
3. v0.1.2: existing-project lint + the quoted `ticket_pattern` example.
4. Ask DevOps for CI.
5. M4 acceptance tests; VAPT baseline.

## 4. Open support reports (`docs/SUPPORT.md` §8)

- **pnpm workspace + Husky + Biome project:** `add` refused. Open until pnpm/Husky support is decided.
- **Pilot frontend project:** v0.1.1 sync worked and the commit passed; push refused because `ticket_pattern` is unset. Waiting on its pod lead. (Someone else added a commitlint row to §8; it is theirs, keep it.)

## 5. How the AI kit lands in a project

| Tool | Rules | Commands | Guards |
|---|---|---|---|
| Claude Code | `CLAUDE.md` → `@AGENTS.md` | plugin `/metayb:<command>` | plugin `PreToolUse` on `Edit\|Write`; protect-files asks |
| Cursor | `AGENTS.md` + `.cursor/rules/metayb.mdc` | `.agents/skills/<cmd>/SKILL.md` | `.cursor/hooks.json` `preToolUse`, fail-closed; deny |
| Codex | `AGENTS.md` | `.agents/skills/<cmd>/SKILL.md` | `.codex/hooks.json` `PreToolUse`; deny |

Existing projects get `.metayb/AGENTS.md` with a pointer block at the top of their own `AGENTS.md` / `CLAUDE.md`, and 6 commands (no `new-module`).

## 6. How to verify and release

```
npm test                       # 158 tests; set GITLEAKS=<path to gitleaks.exe> or the 2 real-Gitleaks tests skip
npm run build && npm run check # every generated file matches its source
```

Template (`templates/express-react`): `CI=true LEFTHOOK=0 npm ci`, `DB_PORT=5434 docker compose up -d`, `DB_PORT=5434 npm run verify`, `DB_PORT=5434 npm run scan`, then `docker compose down`. A fresh database needs `DATABASE_URL=postgresql://app:local_only@localhost:5434/app npm run db:deploy -w apps/api` (local-only value from `env.example`).

Release: `governance/RELEASING.md`. Step 3 means `package.json`, `harness/kit.json` and both kits' `.metayb.yml` (`standards_version`); every merged change adds a CHANGELOG line; tags are never moved again.

## 7. Gotchas on this machine

- **Memory is tight** (16 GB). Heavy runs (`verify`, `npm ci`) get killed if Chrome/Teams are open; the owner has approved closing them. A forked shell can fail with "Resource temporarily unavailable": retry.
- **Lefthook leaks into this repo** unless template packages are installed with `CI=true LEFTHOOK=0` (both).
- **Template in a worktree:** the Prisma client (`apps/api/src/generated/`) isn't in Git, so a new worktree's type check, architecture and tests fail until `DATABASE_URL=postgresql://app:local_only@localhost:5434/app npx prisma generate --schema apps/api/prisma/schema.prisma`. npm commands in the template can delete it again: regenerate before `verify`.
- **Ports:** 5432 = a native PostgreSQL, 5433 = another project's container. Use `DB_PORT=5434`. Docker Desktop is usually not running: start it first.
- **Gitleaks is not installed** on this machine. Session 2026-12-17 used binaries in a temporary scratch folder (gone now); download a release from `gitleaks/gitleaks` with `gh release download` and check its checksum, or ask the owner to `winget install Gitleaks.Gitleaks`.
- In `PATH`, use POSIX paths (`/c/Users/...`) in Git Bash, not `C:/...`.
- `grep -r` over the template walks `node_modules` and times out: use the Grep tool with `!**/node_modules/**`.
- In edit scripts, never put `$'` or `$&` into `String.replace` replacements (use split/join).
- Writes can fail with errno -4094 (file locked briefly): retry.
- Don't name a file `claude.md` on Windows (loads as `CLAUDE.md`).

## 8. Where to look hard (still valid from the first review)

1. **Guard bypasses:** edits that reach disk without `block-secrets` / `protect-files` (Codex `*** Move to:`, Windows `\` paths, absolute paths, shell writes). Gitleaks in pre-commit is the primary secret net; guards are early warning and frozen (bug fixes only).
2. **Secret patterns** (`guardrails/guards/lib/secrets.mjs`): high-confidence only by design.
3. **Protected paths** (`guardrails/guards/lib/protected.mjs`): now also `.gitleaks.toml`, `.gitleaksignore`.
4. **Consistency:** `AGENTS.md`, `AGENTS-existing.md`, `STANDARDS.md`, the commands and `docs/SUPPORT.md` must state the same rules.
5. **Message accuracy:** `docs/SUPPORT.md` §4 quotes every message the tools print; when a message changes, update §4 in the same change.
