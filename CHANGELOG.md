# Changelog

Every change to the standards adds a line under `[Unreleased]` (`governance/RELEASING.md`). A release that changes anything a project owns lists **Upgrade steps**.

## [Unreleased]

### Added

- A root `README.md` for people using the standards, and guides for starting a project (`docs/START-A-PROJECT.md`), adding the standards to an existing one (`docs/ADD-TO-A-PROJECT.md`), working on this repository (`docs/CONTRIBUTING.md`) and adding a template stack (`docs/ADD-A-STACK.md`). They replace the root `setup-guide.md`. `RELEASING.md` step 3 now lists the docs whose commands name the release tag.

### Fixed

- The template's `README.md` said Gitleaks 8.19 or later; it now says 8.20, the minimum since `0.1.1` (8.19.x finds nothing in staged changes). The commit hook already refused older versions.

### Upgrade steps

- Template projects: the README is the project's own, so `sync` doesn't change it. Change "Gitleaks 8.19 or later" to "8.20 or later" in its Requirements.

## [0.1.1] - 2026-12-17

Fixes the secret scan, which stopped the first commit after `add` (reported by a pod lead on 2026-12-17).

### Fixed

- **Gitleaks flagged `.metayb/managed.json`.** Its SHA-256 values, next to file names such as `check-secrets.mjs`, looked like API keys to Gitleaks' `generic-api-key` rule, so the first commit of every project failed. Projects now get **`.gitleaks.toml`** (from `guardrails/hooks/gitleaks.toml`): all of Gitleaks' own rules, plus one allowed file, `.metayb/managed.json`. It is a managed file, and AI tools may not change it or `.gitleaksignore` without the developer's confirmation.
- **Gitleaks 8.20 or later is required** (was 8.19). Tested on 2026-12-17: 8.19.0 crashes when a project has a `.gitleaks.toml`, and 8.19.1 to 8.19.3 find nothing in staged changes, so the hook passed every commit. Older versions now fail with "too old; upgrade it".
- The missing-Gitleaks message says "not found on PATH" and tells a developer who has just installed it to open a new terminal.
- `add` no longer says "run npm install" to a project with `pnpm-lock.yaml` or `yarn.lock`: following it added a second lockfile.
- `add` explains how to merge a project's own `.gitleaks.toml` instead of only saying it exists.
- The template's README now applies the database migrations in its Start steps (`npm run db:deploy -w apps/api`). Without it, a new project's first `npm run verify` failed every database test (`The table public.notes does not exist`). Found in the release checks; it was in `0.1.0` too.
- A test runs real Gitleaks over both kits as a first commit stages them, and checks a made-up key is still caught (`RELEASING.md` step 4).

### Upgrade steps

- Projects on `0.1.0`, including one whose first commit was refused: `npm run standards:sync -- 0.1.1`, then `--apply`. It adds `.gitleaks.toml` and updates `.metayb/checks/check-secrets.mjs` and the edit guards. A project with its own `.gitleaks.toml` gets a CONFLICT: add `useDefault = true` under `[extend]` and the path `^\.metayb[\\/]managed\.json$` to its allow-list, then sync with `--overwrite` only if the standards' file should replace it.
- Template projects made with `0.1.0`: the README is the project's own, so `sync` doesn't change it. Add `npm run db:deploy -w apps/api` after `docker compose up -d` in its Start steps, and run it once on a new database.
- Every developer: `gitleaks version` must print 8.20 or later (`winget upgrade Gitleaks.Gitleaks` / `brew upgrade gitleaks`).

## [0.1.0] - 2026-12-16

First release, to 4–5 pod leads; their feedback shapes the next versions.

### Changed (same day: the `v0.1.0` tag was moved to include this)

- **Spec every kind of work, not only APIs** (PLAN R23). `APPLICATION.md` entries have a `kind:`: `api` (the default, so existing entries need no change), `page`, `job`, `data-change` or `integration`, each with its own boundary tags (`guidelines/APPLICATION-MD.md`, shipped to projects as `.metayb/spec-format.md`).
- The `write-api-spec` command is now **`write-spec`**: it asks which kinds of work the feature has and drafts an entry for each.
- The generator (`npm run gen -- <spec id>`) writes pending tagged tests for every kind: a page's in `apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx`, the others' in `apps/api`. `new-module`, `write-boundary-tests`, `pre-pr-review` and `pr-description` cover every kind.
- Lint checks the names of page boundary tests (`[<spec id>][access|data|inputs|states|edge-cases|storage|pii]`) and accepts the job, data-change and integration tags in `apps/api`.
- `check:todo` also finds pending tests in `.tsx` files.
- Existing projects (`add`): spec-first for new features (old code needs no entries); `write-spec` and `write-boundary-tests` are added to the kit.
- `.metayb.yml`: `api_spec` is renamed `spec_file` (commands still read the old name).

### Upgrade steps

- Projects that ran `add` or `create` before the tag moved: run `npm run standards:sync -- 0.1.0`. It removes `write-api-spec` and adds `write-spec` and `.metayb/spec-format.md`.
- In `.metayb.yml`, rename `api_spec:` to `spec_file:` (optional; the old name still works).
- New pages, jobs, data changes and integrations get `APPLICATION.md` entries from now on; existing work needs none.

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
