# Pillar 5 · Governance

**Who decides, and how the standards change.** Ownership, approvals, exceptions, approved AI tools and versions. Used by the standards group, pod leads and tool admins; not copied into projects.

## Files

| Path | Covers |
|---|---|
| `standards-group.md` | Who owns this repo and how changes are approved |
| `approved-tools.md` | Approved AI tools and the rules for using them |
| `ai-admin-settings/` | Settings each tool's admin applies: `claude-managed-settings.json`, `cursor.md`, `codex.md` |
| `sensitive-paths.md` | Project paths that need a standards-group review, for DevOps (who own CODEOWNERS and branch protection) |
| `exceptions.md` | How to request, approve, record and expire an exception |
| `VERSIONING.md` | Semver policy; new blocking rules warn first |
| `RELEASING.md` | How to release; manual upgrade steps for projects |

This repo's own review rules are in `/.github/CODEOWNERS` (the standards group).

## Decisions

| Topic | Decision |
|---|---|
| **Ownership** | A small **standards group** of 2–3 named people owns this repo. **Names: TODO(decide).** |
| **Changing the standards** | PR to this repo, approved by **one standards-group member + two pod leads**, with a `CHANGELOG.md` entry. New blocking rules start as warnings for one release. |
| **Exceptions** | Recorded in the project's exceptions log: rule, reason, fix plan, approver, **expiry ≤ 90 days**. Approved by the **pod lead + a standards-group member**. Expired exceptions are fixed or re-approved. |
| **AI tools** | Claude Code, Cursor, Codex. **Company-managed accounts only**; **no training on Metayb data**; **no secrets, production data or client personal data in prompts**; **admin-managed settings** where the tool supports it. Adding a tool = a standards change. |
| **Project review rules** | **1 pod lead + 1 standards-group member** for `src/core/**`, guardrail configs and `.metayb.yml` (`sensitive-paths.md`; DevOps own the GitHub enforcement). `src/core/security` is project-owned, but changing a default needs an exception. |
| **Tier** | The pod lead and a standards-group member set `tier: standard | lite` at project creation. Client-facing or personal data = standard. |
| **Versions** | Semver; manual upgrades in v0.1 (no sync bot). |
