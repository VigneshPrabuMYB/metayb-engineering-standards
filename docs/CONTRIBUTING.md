# CONTRIBUTING.md · Working on the standards

For standards-group members and anyone proposing a change to this repository. Using the standards in a project is covered in the [README](../README.md).

## Rules for every change

- **Scripts are Node.js or TypeScript, never bash or Python.** Developers use Windows and macOS; everything has to run the same on both.
- **Generic content only.** No client or project names, no real data, no real secrets. Tests that need a secret build it at run time, so no scanner ever sees one in the repository.
- **Tests first.** A fix to a developer's report starts by reproducing it, in a test where possible.
- **Edit the pillar, never a kit copy.** `templates/*` is assembled by `npm run build`; `npm run check` fails if a copy is out of date (see "How the repository builds").
- **One `CHANGELOG.md` line per change**, under `## [Unreleased]`. If projects must do something by hand (dependencies, `.metayb.yml` keys, their own files), add **Upgrade steps**.
- **New blocking rules warn first** for one release ([`governance/VERSIONING.md`](../governance/VERSIONING.md)).
- **Messages the tools print are documented.** When one changes, update [`SUPPORT.md`](SUPPORT.md) §4 in the same change.
- **The rule files agree.** [`guidelines/AGENTS.md`](../guidelines/AGENTS.md), [`AGENTS-existing.md`](../guidelines/AGENTS-existing.md), [`STANDARDS.md`](../guidelines/STANDARDS.md), the commands in `harness/commands/` and `SUPPORT.md` state each rule the same way. A change to one is checked against the others.
- **CI, GitHub settings, branch protection, CODEOWNERS and Docker image pins belong to DevOps.** This repository writes no CI workflow and makes none of those decisions.

## Set up

| Tool | Version | For |
|---|---|---|
| Node.js | 22+ for this repository; 24.9+ with npm 11.10+ for the template | Everything |
| Docker | current | The template's `npm run verify` and `npm run scan` |
| Gitleaks | 8.20+ | The real secret-scan test (skipped without it) |

```
git clone https://github.com/VigneshPrabuMYB/metayb-engineering-standards.git
cd metayb-engineering-standards
npm test           # every repository test
npm run build      # regenerate the kits and the per-tool AI builds
npm run check      # fails if a generated file is out of date
```

The lint, architecture and commitlint config tests use the template's installed packages and skip until they exist. Install them with **both** variables set:

```
cd templates/express-react
CI=true LEFTHOOK=0 npm ci                      # macOS, Git Bash
$env:CI='true'; $env:LEFTHOOK='0'; npm ci      # PowerShell
```

Without both, Lefthook's install script puts Git hooks and a sample `lefthook.yml` into **this** repository (`LEFTHOOK=0` alone isn't enough). `guardrails/checks/test/repo-safety.test.mjs` fails if that happens.

The two real-Gitleaks tests run Gitleaks over both kits as a first commit stages them. They need `gitleaks` on `PATH`, or `GITLEAKS=<path to the binary>`; otherwise they skip. A release needs them to run.

## How the repository builds

[`harness/kit.json`](../harness/kit.json) is the manifest, and [`harness/build/assemble.mjs`](../harness/build/assemble.mjs) the build:

- **Per-tool AI builds** in `harness/build/dist/claude|cursor|codex/`, plus `.claude-plugin/marketplace.json`: the commands, the rules and the guards for each tool.
- **Two kits.** For each entry under `templates` in `kit.json`, the files in its `copy` map come from the pillars (`"lefthook.yml": "guardrails/hooks/lefthook.yml"`). The commands go to `.agents/skills/` and `.metayb/ai-kit/`, the per-tool hook files are added, and `.metayb/managed.json` lists every managed file with its hash.
  - `templates/express-react`: a whole project. Its app code, tests, `README.md`, `APPLICATION.md`, `docker-compose.yml` and `.metayb.yml` are written in place. `apps/*/src/core/` is managed (listed in `managedFolders`) but also edited in place, except `apps/api/src/core/security/`, which comes from `guardrails/secure-defaults/express-react/`.
  - `templates/existing-node`: an add-on (`"addon": true`), what `add` merges into a project. Only its `package.json`, `.metayb.yml` and `.metayb/exceptions.yml` are written by hand.
- `managedScripts`: the `package.json` files whose scripts `sync` keeps up to date. `projectOwned`: paths a project owns after creation, never synced.

Every generated file is overwritten by the next build, so hand edits to them are lost.

## Make a change

1. A branch: `chore/<slug>` (`fix/` and `feature/` with a ticket key work too).
2. A failing test for the change, next to the code it covers (`*/test/*.test.mjs`, `node:test`). The test list is in `package.json` `scripts.test`; a new test folder goes there.
3. The change, in the pillar file.
4. `npm run build`, `npm test`, `npm run check`.
5. If the change reaches the template (checks, lint, architecture rules, `src/core`, secure defaults, the generator), check the template end to end:

   ```
   cd templates/express-react
   docker compose up -d                      # DB_PORT=5434 if 5432 is taken
   npm run db:deploy -w apps/api             # a fresh database; needs DATABASE_URL (env.example has the local one)
   npm run verify                            # every line PASS
   npm run scan                              # if security defaults or routing changed: no FAIL
   docker compose down
   ```

   With `DB_PORT` set, keep it set for `verify` and `scan`, and use the same port in `DATABASE_URL`.

6. If `add`, `sync` or `create` changed, try them in a scratch folder outside this repository.
7. `CHANGELOG.md`, `SUPPORT.md` §4 for any changed message, and the docs that describe the behaviour.
8. A PR into `main`. **One pod lead approves** ([`governance/standards-group.md`](../governance/standards-group.md)); it is merged with a merge commit.

### Where things live

| To change | Edit | Tests |
|---|---|---|
| A rule people and AI tools follow | `guidelines/AGENTS.md` (template), `guidelines/AGENTS-existing.md` (existing projects), `guidelines/STANDARDS.md` | `harness/build/test/` checks the copies |
| An AI command | `harness/commands/<command>.md`; a new one also in `kit.json` `commands.list` (and `existing-node.commands` if it fits existing projects) | `harness/build/test/` |
| An edit guard, a secret pattern, a protected path | `guardrails/guards/`, `guards/lib/secrets.mjs`, `guards/lib/protected.mjs`. Frozen to bug fixes: Gitleaks in `pre-commit` is the main secret net | `guardrails/guards/test/` |
| A Git hook | `guardrails/hooks/lefthook.yml` (template), `lefthook-existing.yml` (existing projects) | `harness/build/test/`, `harness/cli/test/`; then try it in a scratch project |
| A `verify` check | `guardrails/checks/check-<name>.mjs`; the step list in `verify.mjs`; the script in each kit's `package.json` | `guardrails/checks/test/` |
| A lint or architecture rule | `guardrails/lint/express-react/eslint.config.mjs`, `guardrails/arch/express-react/` | `guardrails/lint/*/test/`, `guardrails/arch/*/test/` |
| Dependency policy, licences, npm settings | `guardrails/dependencies/` | `guardrails/checks/test/` |
| Security defaults | `guardrails/secure-defaults/express-react/security/` | Its `security/test/` folder, run by the template (`npm run verify` there) |
| The generator | `harness/generator/express-react/` | `harness/generator/test/` |
| `create`, `add`, `sync` | `harness/cli/` | `harness/cli/test/` |
| ZAP rules and the scan | `guardrails/zap/` | `guardrails/zap/test/` |

## Developer reports

Developers' problems come through the pod leads. [`SUPPORT.md`](SUPPORT.md) is the context for whoever handles them, a person or an AI session: diagnose first, never open `.env` files, never weaken a check. Sort each report into a project change, a known limit or a standards bug, and add a row to §8. A standards bug is reproduced in a scratch project before anything here changes.

## Releasing

[`governance/RELEASING.md`](../governance/RELEASING.md): version numbers in `package.json`, `harness/kit.json` and both kits' `.metayb.yml`; the `#vX.Y.Z` commands in `README.md`, `docs/START-A-PROJECT.md`, `docs/ADD-TO-A-PROJECT.md` and `docs/SUPPORT.md`; the release checks; merge and tag. Tags are never moved.

## Planning documents

| File | Holds |
|---|---|
| [`PLAN.md`](PLAN.md) | The plan and every decision. Its §4 revisions (R1 onwards) override anything older |
| [`HANDOFF.md`](HANDOFF.md) | Where the work stands now: done, partial, not started, waiting on others |
| [`SUPPORT.md`](SUPPORT.md) | Developer support: every message, known limits, the report log |
| [`ADD-A-STACK.md`](ADD-A-STACK.md) | What a second template stack takes |

## Gotchas

- `grep -r` over `templates/express-react` walks `node_modules` and takes minutes: exclude it.
- On Windows, a file named `claude.md` is the same file as `CLAUDE.md`.
- In Node edit scripts, `$'` and `$&` in a `String.replace` replacement are special: use `split`/`join` for literal text.
- On Windows a write can fail briefly with `errno -4094` while another process holds the file: retry.
