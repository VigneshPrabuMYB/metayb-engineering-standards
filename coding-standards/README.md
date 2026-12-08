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
| `format/<stack>/` | Prettier config |
| `testing-config/<stack>/` | Jest config with the 80% threshold |
| `commitlint/` | Commit message rules |
| `pr-template/` | PR template: ticket, spec PR link, entries touched, review report summaries, lead checklist |

## Decisions

| Topic | Decision |
|---|---|
| Coverage | **80%** (lines, branches, functions) across the **whole project**, enforced by the Jest threshold in `npm test` |
| Limits (ESLint) | Functions **≤ 60 lines**, files **≤ 300 lines**, cyclomatic complexity **≤ 10** |
| Tests | No skipped, focused or todo tests once the RED step is done (lint) |
| Branches | `feature/<TICKET>-<slug>`, `fix/<TICKET>-<slug>`, `chore/<slug>`. **Ticket key format: TODO(decide)**, kept as `ticket_pattern: TODO` in `.metayb.yml` |
| Commits | Conventional Commits; the message describes the actual work (no "fix", "update", "wip") |
| CI contract | **Removed.** This repo makes no CI decisions. `.metayb.yml` is project metadata for people and local tools; DevOps may use it or not |
