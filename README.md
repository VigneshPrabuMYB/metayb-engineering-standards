# Metayb engineering standards

The rules, checks and AI-tool setup every Metayb project follows, released together as one version (current: **`v0.1.1`**, see [`CHANGELOG.md`](CHANGELOG.md)).

**The goal:** catch the usual VAPT findings (open endpoints, one user reading another's data, missing input checks, leaked secrets, weak headers, vulnerable packages) on the developer's laptop, before merge. External VAPT then confirms the work instead of discovering it.

## Start here

| You want to | Do this | Guide |
|---|---|---|
| Start a **new** project | `npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.1 create <name>` | [`docs/START-A-PROJECT.md`](docs/START-A-PROJECT.md) |
| Add the standards to an **existing** Node project | `npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.1 add` (inside it, on a `chore/` branch) | [`docs/ADD-TO-A-PROJECT.md`](docs/ADD-TO-A-PROJECT.md) |
| **Upgrade** a project to a newer release | `npm run standards:sync -- <version>` (shows the plan), then add `--apply` | [`governance/RELEASING.md`](governance/RELEASING.md), "Upgrade a project" |
| Fix an error a hook or check printed | Find the message | [`docs/SUPPORT.md`](docs/SUPPORT.md) §4 |
| Change the standards themselves | Open a PR here | [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) |

**Once per machine, before the first command:**

1. Accept the GitHub collaborator invite to this repository (it is private for now).
2. `gh auth login`, then `gh auth setup-git`, so `npx github:` can fetch a private repository.
3. Install **Gitleaks 8.20 or later**: `winget install Gitleaks.Gitleaks` (Windows) or `brew install gitleaks` (macOS). Commits are refused without it. Open a new terminal afterwards.
4. Node.js 24.9 or later with npm 11.10 or later. (The `metayb` command itself runs on Node 22, so `add` works on an existing project pinned to it.)

## What a project gets

| When | What runs | New project | Existing project |
|---|---|---|---|
| Every AI edit | Edit guards: no secrets, no `.env`; protected files (hooks, checks, `.metayb/`, `AGENTS.md`…) need the developer's confirmation | ✓ | ✓ |
| Commit | Secret scan (Gitleaks), banned files (`.env`, keys); format and lint of staged files | ✓ | secrets and banned files |
| Commit message | Conventional Commit that says what changed (no "fix", "update", "wip") | ✓ | ✓ |
| Push | Branch name with a ticket key; lint, architecture rules, the unit tests the branch affects | ✓ | branch name |
| Before a PR | `npm run verify`: 12 checks with one PASS/FAIL summary to paste into the PR | ✓ | the project's own type check, lint and tests, plus the dependency checks |
| Before a PR | `npm run scan`: a ZAP scan of the running API, without and with login | ✓ | – |

And the way of working those checks support, in [`AGENTS.md`](guidelines/AGENTS.md) for people and AI tools alike: **specify → approve → red → green → verify → review → PR**. Every API operation, page, background job, data change and integration gets an approved entry in `APPLICATION.md` first; its boundary tests are written and seen failing before the code.

AI tools in scope: **Claude Code** (a plugin with `/metayb:<command>`), **Cursor** and **Codex** (skills in `.agents/skills/`). The seven commands are `write-spec`, `new-module`, `write-boundary-tests`, `pre-pr-review`, `pr-description`, `security-audit` and `vet-dependency`.

## What is in this repository

Five pillars, assembled by `npm run build` into what projects receive:

| Pillar | Folder | Answers | Start with |
|---|---|---|---|
| 1. Guidelines | [`guidelines/`](guidelines/) | How we work: spec first, test first, authorization, errors, logging, data, Git, and the security guidance (11 principles, 13 area pages) | [`STANDARDS.md`](guidelines/STANDARDS.md), [`security/`](guidelines/security/README.md) |
| 2. Guardrails | [`guardrails/`](guardrails/) | What stops mistakes: Git hooks, lint and architecture rules, the `verify` checks, dependency policy, AI edit guards, secure defaults, ZAP scan | [`guardrails/README.md`](guardrails/README.md) |
| 3. Harness | [`harness/`](harness/) | How the AI tools and projects are set up: the commands, the generator, the `metayb` CLI (`create`, `add`, `sync`) | [`harness/README.md`](harness/README.md) |
| 4. Coding standards | [`coding-standards/`](coding-standards/) | The exact formats: structure, naming, tests, branches, commits, `.metayb.yml`, PR template | [`coding-standards/README.md`](coding-standards/README.md) |
| 5. Governance | [`governance/`](governance/) | Who decides: the standards group, approvals, exceptions, approved AI tools, versioning, releases | [`governance/README.md`](governance/README.md) |

The build writes two kits, never edited by hand:

- [`templates/express-react/`](templates/express-react/): a new project. Express 5 API (`apps/api`, PostgreSQL through Prisma) and React 19 app (`apps/web`) in npm workspaces, with a worked `notes` example and a module generator.
- `templates/existing-node/`: what `add` puts into an existing Node project. The project keeps its own structure, formatting and lint.

Libraries in the template are defaults, not requirements: a project may swap one as long as the same rules are still checked ([`STANDARDS.md`](guidelines/STANDARDS.md)).

## Known limits of v0.1

- `add` supports npm projects only, and stops on Husky or an existing Lefthook setup.
- Existing projects don't get lint, architecture or size rules yet (planned for `v0.1.2`).
- No CI: every local check can be skipped with `--no-verify`, which is why the PR template asks for the `verify` summary. CI belongs to DevOps.
- One stack so far (`express-react`). [`docs/ADD-A-STACK.md`](docs/ADD-A-STACK.md) says what another one takes.

The full list, with workarounds: [`docs/SUPPORT.md`](docs/SUPPORT.md) §5.

## Help and changes

- Stuck or seeing a strange error: ask your pod lead, then the standards group. Bring the exact command, its full output, your OS, `node -v`, `npm -v` and `standards_version` from `.metayb.yml`.
- A rule that is wrong for a real case: ask for an exception ([`governance/exceptions.md`](governance/exceptions.md)). Never `--no-verify`.
- Proposing a change to the standards: [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md). One pod lead approves each change; new blocking rules ship as warnings first ([`governance/VERSIONING.md`](governance/VERSIONING.md)).
