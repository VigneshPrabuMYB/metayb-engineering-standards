# git.md · Branches, commits and PRs

The *why* is in `guidelines/GIT-AND-SECRETS.md`. This file fixes the formats that the hooks check.

## Branches

| Pattern | For |
|---|---|
| `feature/<TICKET>-<slug>` | New behaviour |
| `fix/<TICKET>-<slug>` | Bug fixes |
| `chore/<slug>` | Tooling, config, dependencies, docs |
| `spec/<TICKET>-<slug>` | Spec PRs (`APPLICATION.md` only) |

- `<slug>`: lowercase kebab-case, 3–40 characters.
- `<TICKET>`: **format TODO(decide)**; read from `ticket_pattern` in `.metayb.yml`. Until decided, any `[A-Z]+-[0-9]+` or digits are accepted.
- Checked by the Lefthook `pre-push` hook.

## Commit messages (commitlint)

```
<type>(<scope>): <subject>

<body: why, when not obvious>

Refs: <TICKET>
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

- Two PRs per new API: the **spec PR** (`spec/…` branch, `APPLICATION.md` only) first, then the **code PR**.
- Keep PRs small: one feature or fix.
- The PR template (`pr-template/pull_request_template.md`) must be filled in completely; `pr-description` does most of it.
- Never approve your own PR. Changes under `src/core/**`, guardrail configs and `.metayb.yml` need two pod-lead approvals (CODEOWNERS).
