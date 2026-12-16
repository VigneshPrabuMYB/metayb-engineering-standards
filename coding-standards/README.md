# Pillar 4 · Coding standards

**How code, tests and Git look.** The exact formats and limits every project follows. Guidelines explain *why*; this pillar fixes *the format*; guardrails check it.

## Files

| Path | What it fixes |
|---|---|
| `structure.md` | `src/core/*`, `src/modules/<feature>/`, `src/shared/`: what goes where |
| `naming.md` | Naming rules; size and complexity limits |
| `testing.md` | Tagged boundary tests, real DB for `db-schema`, 80% coverage, no skipped tests |
| `git.md` | Branch names, Conventional Commits that describe the work, small PRs |
| `metayb-yml.md` | The project file `.metayb.yml` |
| `format/<stack>/` | Formatter config (template default: Prettier) |
| `testing-config/<stack>/` | Test-runner config with the 80% threshold (template default: Vitest) |
| `commitlint/` | Commit message rules |
| `pr-template/` | PR template: ticket, spec PR link, entries touched, review report summaries, lead checklist |

## Decisions

| Topic | Decision |
|---|---|
| Coverage | **80%** (lines, branches, functions) across the **whole project**, enforced by the test runner's threshold in `npm run verify` |
| Libraries and tools | **None required.** Tools named here are template defaults; a project may swap them as long as the same rules are checked (`guidelines/STANDARDS.md`, "Rules, not libraries") |
| Limits (ESLint) | Functions **≤ 60 lines**, files **≤ 300 lines**, cyclomatic complexity **≤ 10** |
| Tests | No skipped or focused tests (lint); no `it.todo` left (`npm run verify`) |
| Branches | `feature|fix|spec/<TICKET>-<slug>`, `chore/<slug>`, `main`, `develop`, `release/<version>`. `<TICKET>` matches `ticket_pattern` in `.metayb.yml`, which each project sets |
| Commits | Conventional Commits; the message describes the actual work (no "fix", "update", "wip") |
| CI contract | **Removed.** This repo makes no CI decisions. `.metayb.yml` is project metadata for people and local tools; DevOps may use it or not |
