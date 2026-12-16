# Secrets and environment settings

Principles: [7](../principles.md#7-secrets-stay-server-side) secrets stay server-side, [11](../principles.md#11-safe-useful-logs) safe, useful logs.

This page is for anyone adding a setting, a key or a connection string, or changing how an app is configured per environment. What may never be committed, and what to do when a secret was, is in `GIT-AND-SECRETS.md`.

Paths below are inside `apps/api/` unless they start at the repository root.

## Major changes from current practice

- **No `.env` files with real deployed-environment secrets on developer machines or in repositories.** A per-environment `.env.prod` file on a laptop is a production secret outside the secret store.
- **Configuration is validated when the app starts,** so a missing or malformed setting stops the app at startup instead of failing at runtime.

## Recommended setup

The one config module and the ban on `process.env` elsewhere are standard rules (`AGENTS.md` §3). The libraries and stores named here are template defaults or examples (R14).

- **One config module: `src/core/config`** (the project's own variables in its `project.ts`, validated with core's). It reads every setting once at startup and validates it with a strict schema (Zod, the template default). The rest of the code imports typed values from it and never reads `process.env` directly; lint fails on `process.env` anywhere else. A bad deployment then fails immediately and visibly, naming the variable but never its value.
- **Deployed environments get secrets from the infrastructure's secret store,** such as Azure Key Vault, or the platform's own secret settings.
- **Prefer identity-based access over stored keys** where the platform supports it, such as Azure managed identities. A secret that doesn't exist can't leak.
- **Local development uses `.env`:**
  - git-ignored (the template's `.gitignore` ignores `.env` and `.env.*`, except `env.example`);
  - holding development values only;
  - with a committed `env.example` at the repository root that lists every setting the app reads, with a safe local example value and a comment, never a real one.
- **Every environment has its own secrets.** Development never uses production keys.
- **Every secret can be rotated without a code change.** Code reads the current value from the store. A leaked secret is rotated, not just deleted, because it stays in Git history.
- **Each credential has the smallest scope the service allows.**
- **Front-end builds contain only values meant to be public,** such as `VITE_` variables in `apps/web` (see the [front-end area](06-front-end-work.md)).
- **Settings and secrets are never logged,** including at startup (see principle 11). `src/core/logging` redacts known sensitive keys; a new sensitive setting is added to its redaction list.

## What the project decides

- Its settings and their validation.
- Where each secret is stored in each environment, based on what the infrastructure provides.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] Deployed secrets come from a secret store or platform settings, never from files in the repository.
- [ ] `.env` is git-ignored and never committed; `env.example` holds names and safe example values only.
- [ ] Each environment has separate secrets.
- [ ] No settings or secrets appear in logs or the front-end bundle.

**Foundation**

- [ ] All settings are read and validated once, at startup, in `src/core/config`.
- [ ] Secrets can be rotated without a code change.

## Checks and tests

- **Secret scanning:** Gitleaks runs in each developer's `pre-commit` hook on the staged changes, and the hook fails if Gitleaks isn't installed. The AI tools' `block-secrets` guard refuses edits that add secrets or touch `.env` files, as an early warning.
- **`pre-commit` staged-files check (`.metayb/checks/`):** `.env` files of any kind (except `env.example`) are blocked.
- **Lint (the template's rules):**
  - no `process.env` outside `src/core/config` (and test setup);
  - no secret-looking `VITE_` variable names in `apps/web`; Gitleaks covers secret values.
- **Unit tests** in `src/core/config`: the app refuses to start with missing or invalid settings, naming the variables but never their values.
- **Reviewed by `pre-pr-review`** (security section): settings logged at startup, secrets in the front-end bundle, credentials broader than needed.
