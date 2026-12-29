# START-A-PROJECT.md · A new project from the template

From an empty folder to a first feature merged, on Windows or macOS. For a project that already exists, use [`ADD-TO-A-PROJECT.md`](ADD-TO-A-PROJECT.md) instead.

The template is **`express-react`**: an Express 5 API in `apps/api` (PostgreSQL through Prisma, OIDC bearer-token login, a route table that refuses to start with an unprotected route) and a React 19 app in `apps/web`, in npm workspaces. It ships a worked example, `notes`, and the module generator.

## 1. Once per machine

| What | Why | How |
|---|---|---|
| Read access to this repository | It is private for now; `create` and `sync` fetch from it | Accept the GitHub collaborator invite |
| Git using your GitHub login | Without it `npx github:` can't fetch a private repository: it asks for credentials, hangs or says "not found" | `gh auth login`, then `gh auth setup-git` |
| Node.js 24.9+ and npm 11.10+ | The template's `engines`; npm 11.10 adds the 15-day wait for new package versions | `node -v`, `npm -v` |
| Docker (Desktop or Engine) | PostgreSQL and the fake login service, for local runs, `npm run verify` and `npm run scan` | Start it before step 4 |
| **Gitleaks 8.20+** | The secret scan in `pre-commit`; commits are refused without it. 8.19.x finds nothing in staged changes | `winget install Gitleaks.Gitleaks` / `brew install gitleaks`, then open a **new** terminal and check `gitleaks version` |

## 2. Create the project

```
npx github:VigneshPrabuMYB/metayb-engineering-standards#v0.1.2 create orders-portal
cd orders-portal
```

The name is lower-case kebab-case. `create` copies the template into a new folder, names it, runs `git init -b main` and `npm ci`, which also installs the Git hooks. `--no-git` and `--no-install` skip those two steps.

The project now has `AGENTS.md` (the rules every person and AI tool follows), `APPLICATION.md` (the spec), `README.md` (its own: edit the first lines to say what the service does) and `.metayb.yml` (which standards release, stack and tier it follows).

## 3. The pod lead sets two values in `.metayb.yml`

Before the first push, with a standards-group member:

```yaml
tier: standard                        # or lite
ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+'
```

- **`ticket_pattern`**: a regular expression for the project's ticket key, **in quotes**. Without quotes, a value that starts with `[` doesn't parse ("this YAML form is not supported here"). Until it is set, every push fails, `chore/` branches too.
- **`tier`**: `standard` for anything client-facing or holding personal data; `lite` only for internal tools with neither. Lite needs fewer boundary tests per operation, lets spec entries go in the code PR, and makes `pre-pr-review` and the ZAP scan optional. A lite project moves to standard before its first client release.

AI tools may not edit `.metayb.yml`; changing it later needs a pod lead and a standards-group member ([`coding-standards/metayb-yml.md`](../coding-standards/metayb-yml.md)).

## 4. Run it

```
cp apps/api/env.example apps/api/.env      # local values only; never commit .env
docker compose up -d                       # PostgreSQL + fake OIDC issuer, on localhost only
npm run db:deploy -w apps/api              # create the tables (again after pulling new migrations)
npm run dev:api                            # http://localhost:3000/v1/health
cp apps/web/env.example apps/web/.env.local
npm run dev:web                            # http://localhost:5173, sign in as a seeded test user
```

**Port 5432 already in use** (a PostgreSQL installed on the machine): start compose with another port and use it everywhere the database is reached:

```
DB_PORT=5433 docker compose up -d          # PowerShell: $env:DB_PORT='5433'; docker compose up -d
```

Then set port 5433 in `DATABASE_URL` in `apps/api/.env`, and keep `DB_PORT=5433` set in the terminal for `npm test`, `npm run verify` and `npm run scan`.

**Sign-in.** The web app signs in through one interface, `AuthClient`. The template ships only `localDevAuth` (the seeded test users `test-user-a`, `test-user-b` and `test-admin` from the fake issuer), which a production build refuses. The project writes its own adapter, for single sign-on, OTP or password login, in `apps/web/src/sign-in.ts`, following security area 02 (`.metayb/security/`). Until then a production build stops at start with "No sign-in adapter".

## 5. Check that everything passes

```
npm run verify
```

It runs 12 checks and prints one summary: type check, lint, architecture rules, formatting, all tests with coverage of at least 80%, no pending tests, pinned versions and lockfile, dependency audit, licences, dependency policy, TLS settings and the exceptions register. Every line should say `PASS` on a new project. If every database test fails with `The table public.notes does not exist`, the migrations weren't applied: run `npm run db:deploy -w apps/api`.

Then make the first commit:

```
git add -A
git commit -m "chore: create the project from the Metayb template"
```

The `pre-commit` hook runs the secret scan and formats and lints the staged files. Each commit message is checked: [`coding-standards/git.md`](../coding-standards/git.md).

## 6. Keep or delete the `notes` example

`notes` shows every rule in working code: five approved spec entries, the policy and routes in `notes.feature.ts`, a repository that only ever reads the caller's rows, its boundary tests, a database migration with checks, and a page. Keep it as a reference while the first features are built, then delete it in one change. The opening section of `APPLICATION.md` lists every file to remove. Delete its migration folder only before the first deployment; after that, a new migration drops the table.

## 7. Set up the AI tools

| Tool | What it reads | What to do |
|---|---|---|
| Claude Code | `CLAUDE.md` → `AGENTS.md`; the `metayb` plugin gives `/metayb:<command>` and the edit guards | Nothing if the Claude admin applied the managed settings ([`governance/ai-admin-settings/claude-code.md`](../governance/ai-admin-settings/claude-code.md)). Check with `/plugin`. Until then, ask Claude to "follow `.metayb/ai-kit/commands/<command>.md`" |
| Cursor | `AGENTS.md`, `.cursor/rules/metayb.mdc`; commands from `.agents/skills/`; guards in `.cursor/hooks.json` | Open the project; `/<command>` |
| Codex | `AGENTS.md`; commands from `.agents/skills/`; guards in `.codex/hooks.json` | Open the project; `$<command>` |

Every tool's edit guards refuse secrets and `.env` files, and stop edits to protected files (hooks, checks, `.metayb/`, `AGENTS.md`, `.github/`, lockfiles) unless the developer confirms. Claude Code asks; Cursor and Codex refuse, and the developer makes the change by hand.

## 8. Build the first feature

The loop for every piece of work, whether an API operation, a page, a background job, a data change or an integration. The detail is in [`guidelines/TDD.md`](../guidelines/TDD.md) and [`guidelines/APPLICATION-MD.md`](../guidelines/APPLICATION-MD.md).

| Step | Who | Command | Result |
|---|---|---|---|
| 1. Specify | Developer + AI | `write-spec` | `APPLICATION.md` entries with `status: draft`, one per piece of work, on a `spec/<TICKET>-<slug>` branch |
| 2. Approve | Pod lead | GitHub review of the spec PR | Entries `approved`, spec PR merged. Lite tier: the entries may go in the code PR |
| 3. Generate | Developer | `npm run gen -- <spec id>` (or `new-module`) | One pending test per boundary; for a new API feature, its feature and schema files. A page's tests go in `apps/web`, every other kind's in `apps/api` |
| 4. Red | Developer + AI | `write-boundary-tests` | Real, failing tests. **Commit them as `test: …` before any implementation**: the PR cites this commit |
| 5. Green, refactor | Developer + AI | – | Code until the tests pass, inside the rules of `AGENTS.md`: routes declared in the route table, data through the scoped repository, `process.env`, logging and outbound calls only through `src/core` |
| 6. Verify | Developer | `npm run verify` | All PASS |
| 7. Review | Developer + AI | `pre-pr-review` | `reports/review/pre-pr-review.md`: spec drift, standards, security, VAPT checklist |
| 8. Scan | Developer | `npm run scan` | ZAP without and with login; High or Medium findings fail (needs Docker and about 2 GB of free memory) |
| 9. PR | Developer + AI | `pr-description` | The PR template filled in: ticket, spec PR, `test:` commit, `verify` summary, review summary |

A feature branch is `feature/<TICKET>-<slug>` or `feat/<TICKET>-<slug>` (also `fix/`, `spec/`, `chore/<slug>`). `pre-push` checks the name, runs lint and the architecture rules, and runs the unit tests the branch affects; it should take under a minute.

When the AI is asked to build something without an approved entry, it drafts the entry first and marks its tests DRAFT. The code PR can't merge before the spec PR.

## 9. When a check is wrong for a real case

Never `--no-verify` and never an inline disable of a security, architecture or size rule. Ask for an exception: the pod lead and a standards-group member approve it, and the developer records it in `.metayb/exceptions.yml` with an expiry of at most 90 days ([`governance/exceptions.md`](../governance/exceptions.md)). `npm run verify` fails once it expires.

## 10. Upgrading

Each release is listed in `CHANGELOG.md`. To move the project to one:

```
git switch -c chore/standards-0-1-2
npm run standards:sync -- 0.1.2            # the plan; writes nothing
npm run standards:sync -- 0.1.2 --apply
```

`sync` updates only the files the standards manage (listed with their hashes in `.metayb/managed.json`) and the standards' own `package.json` scripts. It stops on a managed file the project edited. Then do the release's **Upgrade steps** from `CHANGELOG.md`, run `npm run verify`, and open the PR. The details are in [`governance/RELEASING.md`](../governance/RELEASING.md).

## When something fails

Look the message up in [`SUPPORT.md`](SUPPORT.md) §4. If it isn't there, ask the pod lead, then the standards group, with the exact command, the full output, the OS, `node -v`, `npm -v` and `standards_version`.
