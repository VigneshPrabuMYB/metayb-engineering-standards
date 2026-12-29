# ADD-TO-A-PROJECT.md · The standards in an existing project

For a Node project that was started before the standards. `add` puts in the rules, the AI commands and guards, the Git hooks, the standards' own lint and the dependency checks, and leaves the project's own structure, formatting and lint as they are. For a new project, use [`START-A-PROJECT.md`](START-A-PROJECT.md).

## 1. Can this project take it?

`add` works on a project that:

- is a **Git repository**, run from its root (the folder with the root `package.json`; in a monorepo, the workspace root);
- uses **npm**, with a committed `package-lock.json`;
- has **no Husky** and **no Lefthook** set up;
- has no `package.json` scripts named `verify`, `check:*` or `standards:sync` that do something else.

If any of these isn't true, `add` lists every reason and changes nothing. **pnpm, Yarn and Husky projects can't take the standards in v0.1.** Don't convert the project to npm or remove Husky just to get past this without the pod lead's agreement; tell the standards group, so it counts towards adding support.

## 2. Once per machine

1. Accept the GitHub collaborator invite to the standards repository (private for now).
2. `gh auth login`, then `gh auth setup-git`. Without it `npx github:` can't fetch a private repository.
3. Install **Gitleaks 8.20 or later**: `winget install Gitleaks.Gitleaks` (Windows) or `brew install gitleaks` (macOS). Open a **new** terminal (winget changes `PATH` only for terminals opened afterwards) and check `gitleaks version`. Commits are refused without it.
4. Node.js 22 or later to run `add`. npm 11.10 or later, so the 15-day wait for new package versions applies.

## 3. Run `add`

On a clean working tree, on a new branch:

```
cd my-project
git switch -c chore/add-metayb-standards
npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.2 add
```

It checks everything first and stops on any problem (see §1). Then it copies the kit, merges into `package.json` and `.npmrc`, runs `npm install` and `lefthook install`, and records the baseline (§5). `--no-install` skips the install, which you then run yourself.

## 4. What changes in the project

| Added | What it is |
|---|---|
| `.metayb/AGENTS.md` | The rules for existing projects, for people and AI tools. Read it once |
| A pointer block at the top of `AGENTS.md` and `CLAUDE.md` | Makes every AI tool read `.metayb/AGENTS.md` first. The project's own text below it stays; where the two disagree, `.metayb/AGENTS.md` wins. Creates the files if they don't exist |
| `.metayb/security/`, `.metayb/spec-format.md` | The security guidance (principles and 13 area pages) and the spec format |
| AI commands | `write-spec`, `write-boundary-tests`, `pre-pr-review`, `pr-description`, `security-audit`, `vet-dependency`: in `.agents/skills/` (Cursor, Codex) and `.metayb/ai-kit/commands/` (any tool). Claude Code gets them from the plugin |
| Edit guards | `.cursor/hooks.json`, `.codex/hooks.json` and the scripts in `.metayb/ai-kit/guards/` |
| `lefthook.yml`, `.gitleaks.toml`, `commitlint.config.cjs` | Git hooks: secret scan and banned files on commit, commit-message check, branch name and the standards' lint (files being pushed) on push |
| `.metayb/lint/` | The standards' own lint: security and size rules (ESLint) and architecture rules (no import cycles, no test code in app code; dependency-cruiser), with their own `package.json` and lockfile. The tools install into `.metayb/lint/node_modules` (ignored by Git) on first use, apart from the project's own ESLint or Biome. `npm run lint:standards` |
| `.metayb/checks/` and `package.json` scripts | `npm run verify`, the `check:*` scripts, `npm run standards:sync` |
| `devDependencies` | `lefthook`, `@commitlint/cli`, `@commitlint/config-conventional`, at exact versions. A version the project already has is kept |
| `.npmrc` | The 15-day wait and exact saves, only for keys the project doesn't set already |
| `.metayb.yml`, `.metayb/exceptions.yml`, `.metayb/managed.json`, `.metayb/baseline.json` | The project file, the exceptions register, the list of managed files with hashes, and the baseline |
| `.github/pull_request_template.md` | The PR template, unless the project has its own (then its own is kept, and never synced) |
| `.gitignore` | `reports/` (review and scan reports) |
| `.metayb/lint-suppressions.json`, `.metayb/arch-known-violations.json` | The standards' lint findings the project already has (§5) |

**Kept as they are:** the project's structure, formatter, linter, its own scripts and dependencies, its Cursor or Codex hook files if it has them, and its PR template.

**Asked to merge by hand:** an existing `.gitleaks.toml`. Keep `useDefault = true` under `[extend]` and allow the path `.metayb/managed.json`; the standards group helps.

## 5. The baseline: what the project already has

During `add`, the checks run once in record mode. The standards' lint records its findings, counted per file and rule, in `.metayb/lint-suppressions.json` and its import cycles in `.metayb/arch-known-violations.json`; the project steps that already fail (its own type check, lint, formatting or tests) go into `.metayb/baseline.json` and show as `WARN` in `verify`. The dependency checks write what they find to `.metayb/baseline.json`: loose versions (`^1.2.0`), vulnerable or banned packages, licences not on the list, TLS checking switched off, pending tests. These show as **warnings** from then on; only **new** problems fail. The last lines of `add`'s output say what it recorded.

The baseline may only shrink. Fix entries over time. Never add a line to it by hand, and never edit it to make a check pass. A check that couldn't run (for example `npm audit` without network) records nothing and says so; run the command it prints once you're back online.

## 6. Commit, then the pod lead's settings

Review the change (`git status`, `git diff`), then commit it on the `chore/` branch. Give each paragraph its own `-m`, so the subject stays one short line:

```
git add -A
git commit -m "chore: add the Metayb engineering standards" -m "Recorded the existing dependency findings in .metayb/baseline.json."
```

The first commit runs the secret scan. If it reports a secret, remove it; if it is real, treat it as leaked: rotate it and tell the pod lead. Never `--no-verify`.

Before the first **push**, the pod lead sets two values in `.metayb.yml`, with a standards-group member:

```yaml
tier: standard                        # or lite
ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+'
```

`ticket_pattern` goes **in quotes** (unquoted, a leading `[` doesn't parse). Until it is set, every push fails with `check-branch: ticket_pattern is not set`. `tier` is `standard` for anything client-facing or holding personal data, `lite` only for internal tools with neither. Branch names from then on: `feature/<TICKET>-<slug>`, `fix/<TICKET>-<slug>`, `spec/<TICKET>-<slug>`, `chore/<slug>`.

## 7. Working with the standards

| What | In an existing project |
|---|---|
| **New** features | Spec first: `write-spec` drafts an `APPLICATION.md` entry per API operation, page, job, data change or integration; the pod lead approves it; `write-boundary-tests` writes the failing tests, committed as `test: …` before the code. Existing code needs no entries |
| Before a PR | `npm run verify` runs the project's own `typecheck`, `lint` and `test` scripts where they exist (`SKIP` where not, or for npm's placeholder test script; `WARN` where it already failed at `add`), the standards' lint, then pinned versions, audit, licences, dependency policy, TLS, the exceptions register and pending tests. Paste the summary into the PR. Then `pre-pr-review`, then `pr-description` |
| AI tools | Claude Code: the `metayb` plugin (`/metayb:<command>`), applied by the Claude admin. Cursor: `/<command>`. Codex: `$<command>`. Any tool: "follow `.metayb/ai-kit/commands/<command>.md`" |
| Work already in progress at `add` | Its tests can't fail first. Write them anyway, commit them as `test:`, and say in the PR that the code predates the standards; the pod lead accepts it for that work only |
| Not included | The generator and `new-module`; the ZAP scan; the template's folder rules (`src/core`) |

A rule that is wrong for a real case gets an exception, approved by the pod lead and a standards-group member and recorded in `.metayb/exceptions.yml` ([`governance/exceptions.md`](../governance/exceptions.md)).

## 8. Upgrading

```
git switch -c chore/standards-0-1-2
npm run standards:sync -- 0.1.2            # the plan; writes nothing
npm run standards:sync -- 0.1.2 --apply
```

`sync` updates the files the standards manage and their `package.json` scripts, and stops on a managed file the project edited. When a version brings a new check (in `0.1.2`: the standards' lint and the project-step record), `sync` records the project's existing findings for it once, as `add` does; run `npm install` first. A check the release widened is recorded again the same way, and each line it adds is printed (`+ check-tls: ...`) so the reviewer sees it. Files `add` kept as the project's own are never touched. Then do the **Upgrade steps** listed in `CHANGELOG.md`, run `npm run verify`, and open the PR ([`governance/RELEASING.md`](../governance/RELEASING.md)).

## 9. Undo

Everything `add` did is uncommitted on your `chore/` branch, apart from the Git hooks it installed into `.git/hooks`. To undo it:

1. `npx lefthook uninstall` removes the hooks. Do this first, while Lefthook is still installed.
2. `git restore .` undoes the changed files. `git status` then lists the new ones under "Untracked": delete them.
3. `npm install`, so `node_modules` matches the restored lockfile. Then switch back to your previous branch.

## When something fails

Every message `add`, the hooks and `verify` print is in [`SUPPORT.md`](SUPPORT.md) §4, with its cause and fix. If yours isn't there, ask the pod lead, then the standards group. Bring the exact command, the full output, the OS, `node -v`, `npm -v`, and `standards_version` from `.metayb.yml`.
