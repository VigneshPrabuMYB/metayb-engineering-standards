# GIT-AND-SECRETS.md · Commits and secrets

Two rules that every person and every AI tool follows: **commit messages describe the real work**, and **secrets never enter Git**.

## Commit messages

Every commit is a Conventional Commit that tells a reviewer **what changed and why**, without opening the diff.

```
<type>(<scope>): <what changed, in the imperative>

<why, when it isn't obvious>

Refs: <TICKET>
```

| Type | Use for |
|---|---|
| `feat` | New behaviour for users |
| `fix` | A bug fix |
| `test` | Tests only (e.g. the failing boundary tests of the Red step) |
| `refactor` | Code change with no behaviour change |
| `docs` | Documentation, including `APPLICATION.md` spec PRs |
| `chore` | Tooling, config, dependencies |
| `perf` / `build` / `ci` / `style` / `revert` | As named |

**Good**

```
test(notes): add failing boundary tests for GET /v1/notes/{id}
feat(notes): return 404 when a note belongs to another user
docs(spec): add APPLICATION.md entry for POST /v1/notes
```

**Not allowed**

```
fix                 update             changes
wip                 minor fixes        done
fixed stuff         asdf               final
```

- The subject says what the commit does to the product, in 10–72 characters.
- One logical change per commit. Don't mix a refactor with a feature.
- The ticket key may go in a `Refs:` footer (optional). When present, it must match `ticket_pattern` in `.metayb.yml`, which each project sets.

commitlint enforces the format in the `commit-msg` hook (`coding-standards/git.md`).

## Branches

`feature/<TICKET>-<slug>` (or `feat/`), `fix/<TICKET>-<slug>`, `chore/<slug>`; for example `feature/<TICKET>-notes-read-api`. Checked in the `pre-push` hook.

## Secrets never enter Git

**Never commit:**

- `.env` files of any kind (`.env`, `.env.local`, `.env.production`)
- Tokens, API keys, passwords, connection strings, private keys, certificates
- Cloud credentials files, service-account JSON, `.npmrc` with auth tokens
- Real customer or production data

**Instead:**

- List every variable the app needs in **`env.example`** with a safe placeholder value and a comment.
- Real values come from the environment (local: your own untracked `.env`; servers: the platform's secret store).
- `src/core/config` is the only code that reads them and validates them at startup.

## How it is enforced

| Layer | Check |
|---|---|
| AI tools | `block-secrets` guard refuses edits that add secrets or touch `.env` |
| `pre-commit` hook | Gitleaks scans staged changes; `.env` files, build output and files over 5 MB are blocked |
| `.gitignore` (template) | `.env*` (except `env.example`), `reports/`, build output |
| Pod lead | Checks at sign-off |

## If a secret was committed

1. **Treat it as leaked**, even if the commit was never pushed or was deleted: rotate or revoke it immediately.
2. Tell your pod lead.
3. Remove it from the code and history as your lead directs.
4. If Gitleaks missed it, tell the standards owner so the pattern is added for every project (the project's `.gitleaks.toml` is managed by the standards).

Deleting the line in a new commit is **not** enough: the secret stays in history.
