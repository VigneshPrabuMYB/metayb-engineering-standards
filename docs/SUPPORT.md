# SUPPORT.md · Helping developers set up and use the standards

Context for whoever handles developers' problems with the Metayb engineering standards: the standards owner, a standards-group member, or an AI session started for support. Paste this file into that session as its first message, or point it here. It covers what the standards are, how developers use them, every error the tools print with its cause and fix, the known limits, and how to deal with something new.

Current release: **`v0.1.2`** (2026-12-29: existing-project lint, the pilot fixes and `feat/` branches, `CHANGELOG.md`), after `v0.1.1` (2026-12-17: the secret-scan fix) and `v0.1.0` (moved once on 2026-12-16 to include spec-for-every-kind, see `governance/RELEASING.md`). First users: 4–5 pod leads adding the standards to existing projects. Feedback reaches the standards owner in person.

## 1. Rules for the support session

- **Diagnose first, change nothing.** Read the error and the project's files; propose the fix; change a developer's project only when they ask.
- **Never create, read or print `.env` files** or anything that looks like a secret. If output contains one, say so and stop quoting it.
- **Never weaken a check to make an error go away:** no `--no-verify`, no `eslint-disable` on locked rules, no lines added to `.metayb/baseline.json`, no edits to `.metayb/exceptions.yml` (an approved exception is recorded by the developer after approval, §6).
- **Never commit or push**; the developer does.
- **Sort every problem into one of three:**
  - the project needs a change (§4);
  - a **known limit** of v0.1 (§5);
  - a **standards bug**. Record it for the standards owner with the exact command, full output, OS, Node/npm versions and `standards_version` (§7).
- Never guess at a fix in the standards repo from a developer's report alone: reproduce it first.

## 2. What the standards are

One repository (`github:VigneshPrabuMYB/metayb-engineering-standards`, private; access as a Read collaborator) in five pillars:

| Pillar           | Folder              | Holds                                                                                                                                                                                                        |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guidelines       | `guidelines/`       | `AGENTS.md` (template projects), `AGENTS-existing.md` (existing projects), spec format (`APPLICATION-MD.md`), TDD, API design, authorization, data, errors, logging, `security/` (principles, 13 area pages) |
| Guardrails       | `guardrails/`       | Git hooks (Lefthook), lint, architecture rules, the checks behind `npm run verify`, edit guards for AI tools, ZAP scan, dependency policy                                                                    |
| Harness          | `harness/`          | The AI commands, the `metayb` CLI (`create`, `add`, `sync`), the generator, the build that assembles everything                                                                                              |
| Coding standards | `coding-standards/` | Testing, Git, naming, structure, `.metayb.yml` reference, Prettier/commitlint configs                                                                                                                        |
| Governance       | `governance/`       | Exceptions process, approved AI tools, versioning, releasing                                                                                                                                                 |

`npm run build` assembles the pillars into two kits: `templates/express-react` (new projects) and `templates/existing-node` (what `add` puts into an existing project). Never edit the kits by hand; edit the pillar and rebuild.

### How a developer uses it

| Situation             | Command                                                                                  | Result                                                                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| New project           | `npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.2 create <name>`           | Express + React template, Git initialised, hooks installed                                                                                           |
| Existing Node project | `npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.2 add` (on a clean branch) | Rules as `.metayb/AGENTS.md`, AI commands and guards, hooks, the dependency checks, `.metayb.yml`; the project's structure, formatting and lint stay |
| Upgrade               | `npm run standards:sync -- <version>` (dry run), then add `--apply`                      | Updates managed files only; stops on files the project edited                                                                                        |

**Before the first run (once per machine):**

1. Accept the GitHub collaborator invite.
2. `gh auth login`, then `gh auth setup-git` (without it, `npx github:` can't fetch from a private repo).
3. Install Gitleaks **8.20 or later** (8.19.x finds nothing in staged changes): `winget install Gitleaks.Gitleaks` (Windows), `brew install gitleaks` (macOS).
4. Node and npm (v0.1 supports npm only, §5). The `metayb` command needs Node ≥ 22. A template project needs Node ≥ 24.9 and npm ≥ 11.10: the 15-day wait (`min-release-age` in `.npmrc`) is a recent npm setting, and older npm versions may ignore it (not yet tested).

**After `add`:** the pod lead sets `ticket_pattern` (e.g. `[A-Z][A-Z0-9]+-[0-9]+`) and `tier` (`standard` or `lite`) in `.metayb.yml`.

**Daily flow:** `write-spec` (an `APPLICATION.md` entry per API, page, job, data change or integration) → spec PR approved → `npm run gen -- <spec id>` (template projects only) → `write-boundary-tests` (failing tests, committed as `test:`) → code until green → `npm run verify` → `pre-pr-review` → `npm run scan` (template projects) → `pr-description`.

**AI commands:** Claude Code `/metayb:<command>` (plugin), Cursor `/<command>`, Codex `$<command>`; in any tool, "follow `.metayb/ai-kit/commands/<command>.md`". Existing projects have `write-spec`, `write-boundary-tests`, `pre-pr-review`, `pr-description`, `vet-dependency`, `security-audit`; template projects also `new-module`.

## 3. What runs when

| When                          | Template project                                                                                                                                                                             | Existing project (`add`)                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit (`pre-commit`)         | secret scan (Gitleaks), banned files (`.env`, keys), Prettier on staged files, ESLint on staged files                                                                                        | secret scan, banned files                                                                                                                                                  |
| Commit message (`commit-msg`) | commitlint: Conventional Commits, no vague subjects                                                                                                                                          | same                                                                                                                                                                       |
| Push (`pre-push`)             | branch name, lint, architecture, unit tests the branch affects                                                                                                                               | branch name                                                                                                                                                                |
| Before a PR                   | `npm run verify`: 12 checks (type check, lint, architecture, formatting, all tests + coverage ≥ 80%, no pending tests, pinned versions, audit, licences, dependency policy, TLS, exceptions) | `npm run verify`: the project's own `typecheck`/`lint`/`test` where they exist (`SKIP` where not), plus pinned, audit, licences, policy, TLS, exceptions, no pending tests |
| Every AI edit                 | edit guards: block secrets and `.env`; protected files need the developer's confirmation                                                                                                     | same                                                                                                                                                                       |

## 4. Errors and fixes

### `add` (existing project)

`add` checks everything first; on any problem it prints `metayb: can't add the standards yet; nothing was changed:` and a list. Nothing is written.

| Message                                                                                                                       | Cause                                                                                                                  | Fix                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no package.json: add works on Node projects only (v0.1)`                                                                     | Run outside a Node project, or in a sub-folder                                                                         | Run it in the folder with the root `package.json` (the workspace root in a monorepo)                                                                                                                                                                     |
| `this project already has the Metayb standards (.metayb.yml)`                                                                 | `add` ran before                                                                                                       | Use `npm run standards:sync -- 0.1.1` instead                                                                                                                                                                                                            |
| `not a Git repository: run git init first`                                                                                    | No `.git` folder                                                                                                       | Run it from the repository root, or `git init`                                                                                                                                                                                                           |
| `pnpm-lock.yaml: v0.1 supports npm only` / `yarn.lock: …`                                                                     | The project uses pnpm or Yarn                                                                                          | **Known limit** (§5). Don't convert the project to npm to get round it; record it for the standards owner                                                                                                                                                |
| `no package-lock.json: run npm install and commit it first`                                                                   | No npm lockfile                                                                                                        | For an npm project, `npm install` and commit `package-lock.json`. From v0.1.1 it appears only when there is no lockfile at all. **With v0.1.0, if the same output also lists `pnpm-lock.yaml` or `yarn.lock`, ignore this line**: running `npm install` would add a second lockfile |
| `Husky is set up: two hook managers conflict. Move these hooks into lefthook.yml after add, then remove Husky: .husky/<hook>` | Husky in `devDependencies`, a `.husky/` folder, or `"prepare": "husky"`                                                | **Known limit** (§5). Removing Husky means moving every Husky hook (e.g. `lint-staged`) into `lefthook.yml` after `add`. Only with the pod lead's agreement; otherwise record it and wait                                                                |
| `lefthook.yml exists: merge it by hand with the standards' lefthook.yml`                                                      | The project already uses Lefthook                                                                                      | Ask the standards group; the two files are merged by hand                                                                                                                                                                                                |
| `.gitleaks.toml exists: merge it by hand with the standards' one …` (v0.1.1) | The project has its own Gitleaks config | Ask the standards group. The merged file keeps `useDefault = true` under `[extend]` and allows the path `.metayb/managed.json`; the project's own rules and allow-list stay |
| `script "<name>" exists in package.json: rename it, the standards need the name`                                              | The project has a script with a name the standards use (`verify`, `check:*`, `standards:sync`) and a different command | Rename the project's script, then run `add` again                                                                                                                                                                                                        |
| `<path> exists in this project`                                                                                               | A file the kit would write exists with different content                                                               | Look at both; move the project's version aside or ask the standards group. The PR template and Cursor/Codex hook files are never a conflict (kept as the project's own)                                                                                  |
| `npm install failed in <path>` / `npm exec -- lefthook install failed`                                                        | Install step after copying                                                                                             | Read npm's output above it: network, registry access, or a package younger than 15 days (`.npmrc` `min-release-age`). Re-run `npm install` by hand, then `npx lefthook install`                                                                          |
| `npx` asks for GitHub credentials, hangs, or says the repository is not found                                                 | No collaborator access, or Git not using the `gh` login                                                                | Accept the invite; run `gh auth setup-git`; try again                                                                                                                                                                                                    |

After a successful `add`, the last lines list what it recorded in `.metayb/baseline.json` (problems the project already had, now warnings).

### `create` (new project)

| Message                           | Fix                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| `<path> exists and is not empty.` | Choose a new name or an empty folder                                                    |
| A bad-name error                  | Lower-case kebab-case name, e.g. `orders-portal`                                        |
| `npm ci failed in <path>`         | Read npm's output: network, registry, Node version. Then `cd <name>` and `npm ci` again |

### `sync` (upgrade)

| Message                                                                   | Cause                                                                                           | Fix                                                                                                                                                                                         |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Usage: npm run standards:sync -- <version> [--apply] [--overwrite]`      | No version given                                                                                | `npm run standards:sync -- 0.1.1`                                                                                                                                                           |
| `"<x>": give a version like 0.2.0`                                        | Not a version number                                                                            | Use the version without `latest`, e.g. `0.1.0`                                                                                                                                              |
| `set standards_repo in .metayb.yml … first`                               | `standards_repo` missing or still `<org>`                                                       | Set it to `github:VigneshPrabuMYB/metayb-engineering-standards`                                                                                                                             |
| `… has no .metayb/managed.json: is it a Metayb project?`                  | Run outside a project that has the standards                                                    | Run it at the project root                                                                                                                                                                  |
| `managed files edited in this project: <file> (edited in this project) …` | Someone changed a file the standards manage                                                     | Look at the local change: move it elsewhere (or into an approved exception), restore the file from Git, then sync. `--apply --overwrite` discards the local change; only after reviewing it |
| `.metayb.yml: project_owned must be a list of folders` / a folder refused | `project_owned` lists something other than folders inside `src/core` (or lists `core/security`) | Fix the list; `core/security` can never be project-owned                                                                                                                                    |
| `not updated: project-owned` lines                                        | Folders listed in `project_owned`                                                               | Expected: they no longer get standards fixes                                                                                                                                                |

A dry run (without `--apply`) writes nothing. Run `--apply` on a `chore/` branch, review with `git diff`, commit.

### Commit and push hooks

| Message                                                                           | Cause                                                                      | Fix                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check-secrets: Gitleaks was not found on PATH…` (v0.1.0: `Gitleaks is not installed…`) | Gitleaks missing, **or installed but not on this terminal's PATH** (winget adds it to PATH only for terminals opened afterwards) | `where gitleaks` in the same terminal. If winget says it's installed but `where` finds nothing: close every terminal and the editor, open a new one, commit again. Still missing: check the user PATH has `%LOCALAPPDATA%\Microsoft\WinGet\Links` |
| `Gitleaks <version> is too old; 8.20 or later is required` (v0.1.0 said 8.19) | Old Gitleaks; 8.19.x finds nothing in staged changes | `winget upgrade Gitleaks.Gitleaks` / `brew upgrade gitleaks` |
| `Gitleaks reported a possible secret in the staged changes…`                      | A secret, or something that looks like one                                 | Remove it; use environment variables and the env example file. If it's a real secret, treat it as leaked: rotate it and tell the pod lead. A false alarm goes to the standards owner (Gitleaks allow-list), never `--no-verify` |
| The same message, and Gitleaks' findings are all in `.metayb/managed.json` (`generic-api-key`) | A `v0.1.0` project: the file's SHA-256 values look like API keys (§5) | `npm run standards:sync -- 0.1.1`, then `--apply`: it adds `.gitleaks.toml`. Never `--no-verify` |
| `check-staged: these files cannot be committed: .env …`                           | `.env` files, private keys and similar are staged                          | `git restore --staged <file>`; make sure `.gitignore` covers it. `env.example` is allowed                                                                                                                                       |
| commitlint errors (`type must be one of …`, `subject must say what changed…`)     | Message not in Conventional Commits form, or vague ("update", "fix stuff") | e.g. `feat(orders): let a customer cancel an open order`; add `Refs: ABC-12`                                                                                                                                                    |
| `check-branch: ticket_pattern is not set in .metayb.yml…` | The pod lead hasn't set `ticket_pattern`; every push fails until then, `chore/` branches too (decided 2026-12-09) | The pod lead sets it, **in quotes**: `ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+'` or `'ABC-[0-9]+'`. Without quotes a leading `[` fails with `this YAML form is not supported here` |
| `check-branch: … Allowed branch names …`                                          | Branch name not in the pattern                                             | `git branch -m feature/ABC-12-cancel-order` (also `fix/`, `spec/`, `chore/<slug>`)                                                                                                                                              |
| ESLint / Prettier / architecture / unit test failures on push (template projects) | The code breaks a rule                                                     | Fix the code. Locked rules (security, architecture, size) can only be disabled with an approved exception id (§6)                                                                                                               |
| Hooks don't run at all                                                            | Lefthook not installed into `.git/hooks`                                   | `npx lefthook install` in the project root                                                                                                                                                                                      |

### `npm run verify`

It prints a summary: one PASS / FAIL / SKIP line per check. Fix the FAIL lines from the bottom of their own output.

| Failing check                              | Usual cause                                                                                         | Fix                                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| type check, lint, architecture, formatting | The code                                                                                            | Fix it; `npm run format` fixes formatting (template projects)                                                                                    |
| all tests + coverage                       | A failing test, coverage under 80%, or the database not running                                     | `docker compose up -d` first (template projects); read the failing test                                                                          |
| all tests fail with `The table public.notes does not exist` (template projects) | A new database whose migrations were never applied (the v0.1.0 README skipped the step, §5) | `npm run db:deploy -w apps/api` once after `docker compose up -d`, then `npm run verify` again |
| no pending tests                           | `it.todo` left in a test file (including `.tsx` page tests)                                         | Turn it into a real test                                                                                                                         |
| pinned versions                            | A dependency with `^`, `~`, `*` or a range                                                          | `npm install --save-exact <pkg>@<version>`; old ones in an existing project are in the baseline (warnings)                                       |
| dependency audit                           | A known vulnerability                                                                               | Upgrade the package; if no fix exists, talk to the pod lead (exception). `Could not run npm audit` means network or registry trouble, not a pass |
| licences                                   | A dependency's licence isn't on the allowed list                                                    | Replace the package or ask for an exception                                                                                                      |
| dependency policy                          | A banned package, a version below the minimum, or a name that shadows a Node built-in               | Replace or upgrade it                                                                                                                            |
| TLS                                        | TLS checking switched off (`NODE_TLS_REJECT_UNAUTHORIZED=0`, `strict-ssl=false`, and from v0.1.2 `*_REJECT_UNAUTHORIZED=false`, `sslmode=no-verify`) | Remove it                                                                                                                                        |
| exceptions                                 | `.metayb/exceptions.yml` is invalid, an exception expired, or a disable comment cites an unknown id | Renew or close the exception with the pod lead and a standards-group member                                                                      |
| `SKIP <step>` (existing projects)          | The project has no such script                                                                      | Not an error; add the script when ready                                                                                                          |
| `SKIP all tests (coverage not checked) "test" is npm's placeholder script` (v0.1.2) | The `test` script is npm's default `echo "Error: no test specified" && exit 1` | Not an error; add real tests when there are some |
| `WARN <step> … failed before the standards were added` (v0.1.2) | That project step already failed at `add` (`verify-steps` in `.metayb/baseline.json`) | Not blocking; fix over time, then delete the step from `verify-steps`. A step that passed at `add` and fails now is a FAIL |
| `all tests (coverage not checked)` (v0.1.2) | The project has no `test:coverage` script, so its own tests ran without coverage | Not an error; the PR reviewer knows coverage wasn't measured |
| standards lint + architecture: `standards-lint: new findings …` (v0.1.2, existing projects) | New code breaks a standards security or size rule | Fix it (the message names the security area). If a file has more findings of a rule than recorded, all of that rule's findings in the file are listed: fix the new one. Inline `eslint-disable` has no effect; a wrong rule needs an `eslint:` exception with `files` |
| `standards-lint: new architecture findings …` | A new import cycle, or app code importing test code | Break the cycle (move the shared part to its own module) or move the helper out of the test folder |
| `standards-lint: could not install the standards' lint tools` | First run without network, or a proxy blocks npm | Retry online, or `npm ci --prefix .metayb/lint --ignore-scripts` |
| `standards-lint: warning: could not parse <file>` | Syntax the standards' parser doesn't read (e.g. Flow types, Vue/Svelte files) | Not blocking; that file isn't checked by the standards' lint |
| `check-tls: … a *REJECT_UNAUTHORIZED setting of false or 0 …` or `sslmode=no-verify` (v0.1.2) | An env example or YAML file turns off certificate checks for a connection | Remove it and fix the certificate trust (CA bundle). Found on upgrade from v0.1.1, it is recorded as a warning by `sync` |
| `… baseline.json is not valid JSON`        | The baseline file was edited by hand and broken                                                     | Restore it from Git                                                                                                                              |

### AI tools

| Symptom                                                                                                   | Fix                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An edit is blocked: "secret" or `.env`                                                                    | Expected; the AI must not write secrets or touch `.env`                                                                                                             |
| An edit to a protected file (`.metayb/`, `lefthook.yml`, `.github/`, `AGENTS.md` …) asks for confirmation | Confirm only if the developer asked for that change                                                                                                                 |
| `/metayb:<command>` not found in Claude Code                                                              | The plugin isn't installed for that user (admin setting, `governance/ai-admin-settings/claude-code.md`). Meanwhile: "follow `.metayb/ai-kit/commands/<command>.md`" |
| Cursor or Codex doesn't list the command                                                                  | Check `.agents/skills/<command>/SKILL.md` exists (re-run `sync` if not); restart the tool                                                                           |
| The AI ignores the rules                                                                                  | Check the pointer block at the top of `AGENTS.md` / `CLAUDE.md` (existing projects) is still there                                                                  |

### Generator (template projects: `npm run gen -- <spec id>`)

| Message                                                         | Fix                                                                 |
| --------------------------------------------------------------- | ------------------------------------------------------------------- |
| `No APPLICATION.md entry has id: <id>`                          | Draft it with `write-spec`                                          |
| `kind: must be one of api, page, job, data-change, integration` | Fix `kind:` in the entry                                            |
| `boundaries: must include <tag> (tier <tier>)`                  | Add the tag the kind requires (`.metayb/spec-format.md`)            |
| `unknown boundary "<tag>" for a <kind>`                         | Use a tag that belongs to that kind                                 |
| `boundary <tag> needs a "- **<Label>:**" line`                  | Add that line under the entry                                       |
| `tests: must be <path>`                                         | Use the path it gives (pages in `apps/web`, the rest in `apps/api`) |
| `status is draft: open the spec PR, then run with --draft`      | Standard tier: open the spec PR, then `npm run gen -- <id> --draft` |
| `<file> already exists; nothing was changed`                    | The tests were generated before; edit them                          |

## 5. Known limits and known bugs (v0.1.0, v0.1.1, v0.1.2)

| Item                                                          | Effect                                                                                                          | Status                                                                                                                                                                 |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **npm only**                                                  | `add` refuses pnpm and Yarn projects. Many existing projects use pnpm workspaces                                | Planned: pnpm support (checks via `pnpm-lock.yaml`, `pnpm audit`, `pnpm licenses`, `minimumReleaseAge` in `pnpm-workspace.yaml`); needs the standards owner's go-ahead |
| **Husky refused**                                             | `add` stops on Husky (often with `lint-staged`)                                                                 | Planned: add the standards' hook steps into `.husky/` instead of refusing                                                                                              |
| **Misleading message** | With `pnpm-lock.yaml` or `yarn.lock`, `add` also says "run npm install"; following it creates a second lockfile | **Fixed in v0.1.1** |
| **Secret scan refuses the first commit** (v0.1.0) | Gitleaks reads the SHA-256 values in `.metayb/managed.json` as API keys | **Fixed in v0.1.1** (`.gitleaks.toml`); `v0.1.0` projects run `npm run standards:sync -- 0.1.1` |
| **Gitleaks 8.19.x passed every commit** (v0.1.0 allowed it) | 8.19.0 crashes with a `.gitleaks.toml`; 8.19.1–8.19.3 find nothing in staged changes | **Fixed in v0.1.1**: 8.20 or later is required |
| Existing projects: no lint, architecture or size rules | Only the rules in `.metayb/AGENTS.md`, hooks and dependency checks applied | **Fixed in v0.1.2** (`npm run lint:standards`, old findings recorded) |
| `verify` failed on day one for existing projects; TLS settings in env examples missed; coverage line misleading; slow commit-message hook; `pre-pr-review` asked for missing commands | Pilot report 2026-12-28 | **Fixed in v0.1.2** |
| Standards lint takes 15–30 s at push on a slow machine | ESLint and the TypeScript parser start up each time | Accepted; it runs at push, not commit |
| Standards lint: no type-aware rules, no Vue/Svelte | It parses without a tsconfig so it works in any project | Later, if projects need it |
| No browser end-to-end tests in the template | Web tests are component tests with a mocked API | Later, if projects show a need |
| Rate limits count per app instance | With several instances, each counts on its own | A shared limit belongs to the gateway (DevOps) or a shared store |
| Existing projects: no generator, no ZAP scan                  | `new-module` and `npm run scan` are template-only                                                               | By design for v0.1                                                                                                                                                     |
| File uploads and downloads not built into the template's core | Designed in security area 07 only                                                                               | When a project needs it                                                                                                                                                |
| `npm ls` shows `effect` as "invalid" in the template          | An npm quirk with the security override                                                                         | Harmless; install, audit and Prisma work                                                                                                                               |
| Repo private on a personal account                            | Every user needs collaborator access                                                                            | Moves to the company org after the feedback round                                                                                                                      |
| No CI                                                         | Every local check can be skipped with `--no-verify`                                                             | DevOps (CI running `npm run verify`)                                                                                                                                   |
| Template README skipped the migrations | A new project's first `npm run verify` failed every database test (`public.notes does not exist`) | **Fixed in v0.1.1** (README Start steps run `npm run db:deploy -w apps/api`); projects made with v0.1.0 add the line by hand |

## 6. When a rule is wrong for a real case: exceptions

A developer who is blocked by a correct-looking check with a valid reason asks for an exception (`governance/exceptions.md`):

1. The pod lead and a standards-group member approve it.
2. The developer records it in `.metayb/exceptions.yml` as `EX-NNN`, with the rule, files, reason, fix plan, approvers and an expiry (90 days at most).
3. A disabled lint rule cites it on the line: `// eslint-disable-next-line <rule> -- EX-001 <why>` (template projects). In an existing project the standards' lint ignores inline comments: the entry's `files` are what it covers.

`verify` fails on an expired or unknown id. An AI tool may never write the register.

## 7. Handling something new

1. **Collect:** the exact command, the full output, the OS, `node -v`, `npm -v` (or pnpm/yarn), `standards_version` and `stack` in `.metayb.yml`, and the package manager and hook tool in use.
2. **Find the message in the source** (search the standards repo for its text):

   | Starts with               | Source                                               |
   | ------------------------- | ---------------------------------------------------- |
   | `metayb:`                 | `harness/cli/` (`metayb.mjs`, `add.mjs`, `sync.mjs`) |
   | `check-<name>:`           | `guardrails/checks/check-<name>.mjs`                 |
   | `standards:sync:`         | `guardrails/checks/standards-sync.mjs`               |
   | `new-module:`             | `harness/generator/express-react/new-module.mjs`     |
   | an ESLint rule id         | `guardrails/lint/express-react/eslint.config.mjs`    |
   | a dependency-cruiser rule | `guardrails/arch/express-react/`                     |
   | an edit-guard refusal     | `guardrails/guards/`                                 |

3. **Classify:** project change, known limit (§5), or standards bug.
4. **Standards bug or missing support:** reproduce it in a scratch project. Then record it for the standards owner: what happened, expected, steps, output, and how many projects it affects.
5. **Fixes to the standards** follow the repo's own rules: tests first, `npm run build`, `npm test`, `npm run check`, the template's `npm run verify`, a CHANGELOG line, then a release and `sync` for projects (`governance/RELEASING.md`).

## 8. Reported so far

| Date       | Report                                                                                                                             | Classification                                                       | Outcome                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 2026-12-17 | `add` on a pnpm workspace with Husky (`pnpm exec lint-staged`) and its own lint (Biome via ultracite): refused with three messages | Known limits (pnpm, Husky) + the misleading `package-lock.json` line | Open: pnpm and Husky support proposed; waiting for the standards owner's decision |
| 2026-12-17 | Pilot frontend project (Windows, cmd): first commit after `add` fails with `check-secrets: Gitleaks is not installed` although winget says it is installed | Machine: PATH not refreshed in the open terminal | Resolved: Gitleaks ran after that |
| 2026-12-17 | Pilot frontend project: once Gitleaks runs, it flags the SHA-256 values in `.metayb/managed.json` | **Standards bug, reproduced** with Gitleaks 8.30.1 on both kits (3 findings `add`, 15 `create`); testing also found 8.19.x passes every staged scan. The same team's backend project would hit it too | Fixed in v0.1.1 (PR #5, tag `v0.1.1`). The project's secret scan then passed |
| 2026-12-17 | Pilot frontend project: commit refused by commitlint: `header must not be longer than 100 characters, current length is 313` and `subject-max-length` | Project change: the whole message, body and `Co-Authored-By` included, was one `-m`, so it became the header | Told the developer: one `-m` per paragraph (subject, body, trailer), no `-a`; confirm `standards_version: 0.1.1`. Next: pod lead sets `ticket_pattern` before the push |
| 2026-12-17 | Pilot frontend project: push refused, `check-branch: ticket_pattern is not set in .metayb.yml` | Project change (expected until the pod lead sets it). Papercut: the message's example has no quotes, and pasted unquoted it fails to parse | Open: pod lead sets `ticket_pattern` (quoted) and `tier`. Proposed for v0.1.2: show the example in quotes |
| 2026-12-28 | Pilot existing project (live, ~8 months, frontend + backend), trial of v0.1.1 on local copies: 11 items. `rejectUnauthorized: false` in code and `DB_SSL_REJECT_UNAUTHORIZED=false` in an env example passed `check:tls`; `verify` failed on day one (45 old lint errors, npm's placeholder test script); coverage line PASS without coverage; `xlsx` 0.20.3 (SheetJS CDN) banned; ~30 licence lines for per-platform builds; `feat/` branches refused; unquoted `ticket_pattern` example; commit-message hook ~10 s; no rule for work in progress; suggest a history scan; `pre-pr-review` asked for missing commands | 6 standards bugs (TLS gap and day-one `verify` reproduced; commit hook speed reproduced), 2 working as written (SheetJS ban, `feature/`), 1 docs gap, 2 suggestions | **Fixed in v0.1.2**, except as decided by the owner: SheetJS ban kept (CDN copy included; replace over time or an approved `package:xlsx` exception), MPL-2.0 stays off the licence list. `feat/` accepted. The upgrade test then found that the wider `check:tls` would fail old settings right after `sync`; `sync` now records them once and prints each line |
