# Changelog

Every change to the standards adds a line under `[Unreleased]` (`governance/RELEASING.md`). A release that changes anything a project owns lists **Upgrade steps**.

## [Unreleased]

## [0.1.0] - 2026-12-16

First release, to 4–5 pod leads; their feedback shapes the next versions.

### Added

- Guidelines (`AGENTS.md`, API design, authorization, data, errors, logging, security principles and 13 area pages), guardrails (Git hooks, lint, architecture rules, dependency checks, ZAP scan, edit guards), the AI kit for Claude Code, Cursor and Codex, and governance (exceptions register, approved tools, versioning, releasing).
- The Express + React template with the `notes` sample, the generator and `npm run verify` (12 checks).
- The `metayb` command: `create` (new project), `add` (existing Node project) and `sync` (update a project).
- `add`: the rules as `.metayb/AGENTS.md`, the AI commands and guards, hooks (secrets, banned files, commit message, branch name), the dependency checks and `.metayb.yml` (`stack: existing-node`); the project's own structure, formatting and lint stay. Problems it already has go into `.metayb/baseline.json`: warnings, not failures; only new problems fail.
- `npm run verify` shows `SKIP` for a step whose script a project doesn't have, and runs the project's own `test` when there's no `test:coverage`.

### Security

- Template: `effect` overridden to 3.22.6 (high, ReDoS, under the Prisma CLI, dev-only) and `minimatch` to 11.0.10 (low). `effect` 3.22.6 was installed one day inside the 15-day wait, as a one-off approved by the standards owner: a security patch of the same major version from the same maintainer, published 2026-12-02; its tarball matched the registry checksum. `npm ls` reports it as "invalid" (an npm quirk with this override); install, audit and the Prisma CLI work.

### Known limits

- Existing projects (`add`) don't get lint, architecture or size rules yet: v0.1.1.
- `add` supports npm only and stops on Husky or Lefthook hooks.
