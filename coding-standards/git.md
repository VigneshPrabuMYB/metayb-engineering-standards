# git.md · Branches, commits and PRs

The *why* is in `guidelines/GIT-AND-SECRETS.md`. This file fixes the formats that the hooks check.

## Branches

| Pattern | For |
|---|---|
| `feature/<TICKET>-<slug>` or `feat/<TICKET>-<slug>` | New behaviour (`feat/` matches the commit type; both accepted from v0.1.2) |
| `fix/<TICKET>-<slug>` | Bug fixes |
| `chore/<slug>` | Tooling, config, dependencies, docs |
| `spec/<TICKET>-<slug>` | Spec PRs (`APPLICATION.md` only) |

- `<slug>`: lowercase kebab-case, 3–40 characters.
- `<TICKET>`: matches `ticket_pattern` in `.metayb.yml`. **Each project must set it** (the pod lead, at creation, in quotes, e.g. `ticket_pattern: '[A-Z][A-Z0-9]+-[0-9]+'`); until it is set, `pre-push` fails for every branch.
- Also allowed: `main`, `develop`, `release/<version>` (decided 2026-12-09).
- Checked by the Lefthook `pre-push` hook (fast: branch name, lint, arch, unit tests).

## Commit messages (commitlint)

```
<type>(<scope>): <subject>

<body: why, when not obvious>

Refs: <TICKET>          (optional; when present it must match ticket_pattern)
```

| Rule | Value |
|---|---|
| Types | `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`, `build`, `ci`, `style`, `revert` |
| Scope | optional; feature or area, kebab-case (`notes`, `core-auth`, `spec`) |
| Subject length | 10–72 characters |
| Subject case | lower case start, imperative, no trailing period |
| Banned subjects | `fix`, `fixes`, `update`, `updates`, `changes`, `wip`, `minor`, `misc`, `stuff`, `done`, `final`, `temp` (alone or with only filler words) |
| Body line length | ≤ 100 |

Checked by the Lefthook `commit-msg` hook.

## Pull requests

- **One spec PR per feature** (`spec/…` branch, `APPLICATION.md` only; it may hold every operation of the feature), then the **code PR**. Lite tier: the entries may be in the code PR.
- Keep PRs small: one feature or fix.
- The failing boundary tests are committed with type `test:` before any implementation commit.
- The PR template (`pr-template/pull_request_template.md`) must be filled in completely; `pr-description` does most of it, including the spec PR link and the `test:` commit SHA (kept in the PR body so the evidence survives a squash merge).
- Before merging, the pod lead checks the PR's commit list: the `test:` commit comes before the code.
- Never approve your own PR. Changes under `src/core/**`, guardrail configs and `.metayb.yml` need **1 pod lead + 1 standards-group member** (`governance/sensitive-paths.md`; DevOps set up the enforcement in GitHub).
