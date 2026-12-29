# Changelog

Every change to the standards adds a line under `[Unreleased]` (`governance/RELEASING.md`). A release that changes anything a project owns lists **Upgrade steps**.

## [Unreleased]

## [0.1.2] - 2026-12-29

Lint for existing projects, and fixes from a pod lead's trial of `0.1.1` on a live existing project (frontend and backend, 2026-12-28).

### Added

- **The standards' own lint for existing projects** (`add`; PLAN R26). `npm run lint:standards` runs the template's security rules that hold for any layout (TLS switched off, string-built SQL, `eval`, body limits, multer limits, weak hashes, tokens in browser storage, unsanitised HTML, public secrets, ...), the size rules (function ≤ 60 lines, file ≤ 300, complexity ≤ 10; not for tests, stories or config files) and two architecture rules (no import cycles, no test code imported by app code). It runs next to the project's own lint with its own tools in `.metayb/lint` (own `package.json` and lockfile, installed on first use with `npm ci --ignore-scripts`, ignored by Git), so the project's ESLint version or Biome doesn't matter. `verify` runs it on everything, the `pre-push` hook on the files being pushed.
- `sync` records the old problems a **widened** check newly finds (in this release `check:tls`), once, and prints each line it adds for review: what v0.1.1 couldn't see was never recorded, so `verify` would otherwise fail right after the upgrade on code that predates the standards (found by the upgrade test).
- Old findings are recorded once, by `add` or by `sync` to this version: `.metayb/lint-suppressions.json` (ESLint's count per file and rule, so moving code doesn't break it) and `.metayb/arch-known-violations.json`. Only new findings fail; `npm run lint:standards -- --prune` drops what was fixed. Inline `eslint-disable` comments don't apply to these rules; an approved `eslint:` exception with its `files` does.
- **`verify` excuses project steps that already failed at `add`.** The project's own type check, lint, formatting or tests that failed when the standards were added are recorded (`verify-steps` in `.metayb/baseline.json`) and show as `WARN`; a step that passed then and fails now is a `FAIL`.
- `add` asks for a one-time scan of the whole Git history (`gitleaks git --redact`), since the hook checks new changes only, and says a secret found there must be rotated.
- `AGENTS-existing.md`: what to do with work already written when the standards came in (tests still added as `test:`, the PR says the code came first, the pod lead accepts it for that work only).
- Branch names may start with `feat/` as well as `feature/` (the commit type's spelling).
- A root `README.md` for people using the standards, and guides for starting a project (`docs/START-A-PROJECT.md`), adding the standards to an existing one (`docs/ADD-TO-A-PROJECT.md`), working on this repository (`docs/CONTRIBUTING.md`) and adding a template stack (`docs/ADD-A-STACK.md`). They replace the root `setup-guide.md`. `RELEASING.md` step 3 now lists the docs whose commands name the release tag.

### Fixed

- **`check:tls` missed an app's own setting**: `DB_SSL_REJECT_UNAUTHORIZED=false` (any `*REJECT_UNAUTHORIZED` set to `false` or `0`), `rejectUnauthorized: false` in YAML and `sslmode=no-verify` in env examples now fail. In code, the new standards lint finds `rejectUnauthorized: false`.
- **`verify` failed on day one for existing projects** although the guide said old problems don't block: the baseline didn't cover the project's own scripts (see Added). npm's placeholder test script (`echo "Error: no test specified" && exit 1`) is now `SKIP`, not a failing test step.
- **`verify` said "coverage >= 80%" when it only ran the project's tests**: that line now reads "all tests (coverage not checked)".
- The commit-message hook took about 10 s on Windows, mostly `npx` starting up; the hooks now call each tool with `node` (commitlint, and Prettier and ESLint in template projects).
- `pre-pr-review` asked an existing project for `lint`, `arch` and `test_unit` commands it doesn't have; it runs `npm run lint:standards` there instead.
- The `ticket_pattern` example in the push error is shown in quotes, as it must be written.
- Licence warnings show a package's per-platform builds (`lightningcss-darwin-arm64`, `@esbuild/linux-x64`, ...) as one line. The baseline file still has one line per package.
- **A new template project failed `verify` on the dependency audit** (since 2026-12-22): `mysql2` 3.24.4, pulled in by the Prisma CLI (dev-only; the template uses PostgreSQL), has a high advisory (GHSA-f763-mv98-7rv9, SQL injection under `NO_BACKSLASH_ESCAPES`, fixed after 3.24.6). The template overrides `mysql2` to 3.26.6, which is past the 15-day wait. Prisma 8 also fixes it but is a major upgrade and too new.
- The template's `README.md` said Gitleaks 8.19 or later; it now says 8.20, the minimum since `0.1.1` (8.19.x finds nothing in staged changes). The commit hook already refused older versions.

### Upgrade steps

- Existing projects: `npm run standards:sync -- 0.1.2`, then `--apply`, after `npm install` (the project steps run once). It adds `.metayb/lint/`, the `lint:standards` script and the new checks, then records the old findings once (including TLS settings the wider `check:tls` now finds, listed as `+ check-tls: ...` lines; review them): the lint tools install into `.metayb/lint/node_modules` (about a minute, needs the network), and the project's own steps run once to find which already fail. Commit `.metayb/lint-suppressions.json`, `.metayb/arch-known-violations.json` and the `verify-steps` line of `.metayb/baseline.json` with the rest.
- A project whose `test` script is npm's placeholder can leave it: `verify` shows it as `SKIP`.
- Template projects: the README is the project's own, so `sync` doesn't change it. Change "Gitleaks 8.19 or later" to "8.20 or later" in its Requirements.
- Template projects on Prisma 7.10.1: add `"mysql2": "3.26.6"` to `overrides` in the root `package.json`. npm doesn't apply a new override to an entry already in the lockfile (removing the entry and running `npm install` brings 3.24.4 back), so in `package-lock.json` replace the `node_modules/mysql2` entry with the one in the `0.1.2` template's `package-lock.json` and delete the `node_modules/named-placeholders` entry. Then `npm ci` and `npm run check:audit` (passes). `npm ls` may call 3.26.6 "invalid" because Prisma asks for 3.24.4, as it does for the `effect` override; `npm ci` and `npm install` keep it.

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
