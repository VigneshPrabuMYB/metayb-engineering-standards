# Pillar 5 · Governance

**Who decides, and how the standards change.** Ownership, approvals, exceptions, approved AI tools and versions. Used by the standards group, pod leads and tool admins; not copied into projects (except the empty exceptions register and the managed-files list).

## Files

| Path | Covers |
|---|---|
| `standards-group.md` | Who owns the standards, their duties, and every approval rule |
| `exceptions.md` | When and how a project records an exception; citing it; expiry; security ADRs |
| `approved-tools.md` | Approved AI tools, plans, and the rules for using them |
| `ai-admin-settings/` | What each tool's admin applies: `claude-managed-settings.json` + `claude-code.md`, `cursor.md`, `codex.md` |
| `sensitive-paths.md` | Project paths that need a standards-group review, for DevOps (who own CODEOWNERS and branch protection) |
| `VERSIONING.md` | Semver; new blocking rules warn first |
| `RELEASING.md` | How to release; how a project upgrades with `npm run standards:sync` |

## Decisions

| Topic | Decision |
|---|---|
| **Ownership** | A standards group of 2–3 people, the GitHub team `@<org>/standards-group` maintained by DevOps (decided 2026-12-15) |
| **Changing the standards** | PR to this repository approved by **one pod lead** (decided 2026-12-15), with a `CHANGELOG.md` entry. New blocking rules start as warnings for one release |
| **This repository's CODEOWNERS** | Set up by DevOps, like every project's (decided 2026-12-15); no CODEOWNERS file is written here |
| **Exceptions** | One register per project, `.metayb/exceptions.yml`: id, rule, files, reason, fix plan, two approvers (pod lead + standards-group member), **≤ 90 days**. Lint, licences, packages and ZAP accept only findings that cite a live entry; `verify` fails on an expired one. Accepted risks also get a security ADR (decided 2026-12-15) |
| **AI tools** | Claude Code, Cursor, Codex on company-managed business accounts; no training on company data; no secrets, production data or client personal data in prompts; baseline admin settings (decided 2026-12-15). Adding a tool is a standards change |
| **Project review rules** | **1 pod lead + 1 standards-group member** for `src/core/**`, guardrail configs, `.metayb.yml` and `.metayb/**` (`sensitive-paths.md`; DevOps own the GitHub enforcement). `src/core` is managed by the standards except the settings files (`config/project.ts`); a project may take over a folder to swap a library (`project_owned` in `.metayb.yml`), never `core/security`, whose defaults change only with an exception |
| **Tier** | The pod lead and a standards-group member set `tier: standard | lite` at project creation. Client-facing or personal data = standard |
| **Versions and upgrades** | Semver tags. A project upgrades with `npm run standards:sync -- <version>`: managed files only (listed with hashes in `.metayb/managed.json`), the plan shown first, local edits stop it (decided 2026-12-15) |
