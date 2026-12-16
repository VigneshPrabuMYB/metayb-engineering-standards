# Pillar 1 · Guidelines

**What to do, and why.** The rules that developers, pod leads and AI tools follow on every new Metayb project. Guidelines say *what* and *why*; the other pillars make them easy (harness), catch mistakes (guardrails), fix the exact format (coding standards) and own changes (governance).

## Files

| File | Covers | Read by |
|---|---|---|
| `AGENTS.md` | Rules for every AI tool: spec first, draft mode, use `core/`, tests first, never write secrets | Claude Code, Cursor, Codex (copied into every project) |
| `STANDARDS.md` | One owner per concern (`src/core/*`), deny by default, `authorize()`, secure defaults | Everyone |
| `APPLICATION-MD.md` | How to write an `APPLICATION.md` entry for each kind of work (API, page, job, data change, integration): fields, boundary tags, one spec PR per feature, draft mode, lite tier | Developers, pod leads, AI tools |
| `AUTHORIZATION.md` | Deny by default; per-feature policy (action × role → own/tenant/any); scoped repositories; audited wider access; how `roles` and `data-owner` tests use it | Developers, pod leads, AI tools |
| `TDD.md` | Specify → approve → red → green → refactor; app-level vs per-operation boundary tests; tagged test names; test-first evidence | Developers, AI tools |
| `API-DESIGN.md` | REST naming, versioning, pagination, filtering, status codes, error response shape | Developers, AI tools |
| `LOGGING-AND-PII.md` | What to log and never log, PII classification, levels, correlation IDs, redaction | Developers, AI tools |
| `ERROR-HANDLING.md` | Typed errors, throw vs return, generic messages, error IDs, no swallowed errors | Developers, AI tools |
| `DATA-AND-DATABASE.md` | Migrations, naming, soft delete, audit columns, transactions, indexes, constraints in the DB | Developers, AI tools |
| `GIT-AND-SECRETS.md` | Meaningful commit messages (what changed and why, never vague); never commit `.env`, tokens, keys or credentials | Everyone |
| `REVIEW.md` | Template for each project's `REVIEW.md`: what failure looks like per area, for reviewers and `pre-pr-review` | Pod leads, AI review command |

## Decisions

### Spec approval: one spec PR per feature
- New or changed API entries go in a **spec PR**, one per feature (it may hold every operation of the feature).
- The pod lead approves the spec PR on GitHub. **The GitHub review is the proof of approval**; `approved_by` / `approved_on` in the entry must match it.
- The spec PR is merged before the code PR can merge.

### Draft mode (AI tools and developers)
When asked to build an API that has no approved entry, the AI tool:
1. drafts the entry with `status: draft` (using the `write-spec` command) and opens the spec PR;
2. may continue with tests and code on the feature branch, marked DRAFT;
3. the code PR **cannot merge until the spec PR is approved and merged**. If the lead changes the spec, the tests and code are updated to match before merge.

Enforced before CI by: the PR template checklist ("spec PR merged: link"), the pod lead's sign-off, and the generator (it accepts `status: draft` entries only with an explicit draft flag, and writes a DRAFT banner into generated tests).

### Tiers
`tier: standard | lite` in `.metayb.yml`. Lite (internal tools and prototypes, no client or personal data): per operation only `data-owner` and `inputs` required, entries may be in the code PR, `pre-pr-review` and ZAP optional. Details in `STANDARDS.md`.

### Boundaries, at two levels
App level, tested once in `test/app/`: `auth` (login required unless public), `limits` (global), `errors` (format), `abuse` ("not found" = "not yours").
Per operation, always: `data-owner`, `roles`, `inputs`, `edge-cases`, `response`. Plus `auth`, `limits`, `errors`, `abuse` only where the operation differs from the app default.
When relevant: `db-schema`, `integrations` (outbound calls: services, timeouts, retries, allowlisted URLs, failure behaviour), `uploads` (types, size, scanning, storage, download access), `audit` (which actions, what is recorded, who can read it), `pii` (personal fields, masking in responses and logs, retention).
If a "when relevant" boundary does not apply, the entry says why in one line.

### Git and secrets
- Commit messages describe the actual work done: what changed and why. Vague messages ("fix", "update", "changes", "wip") are not allowed.
- `.env` files, tokens, API keys, passwords and certificates are never committed. Config comes from `env.example` + the environment.
- Enforcement lives in other pillars: format in `coding-standards/git.md`, checks in `guardrails/` (commitlint, Gitleaks, banned files).
