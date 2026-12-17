# Pillar 2 · Guardrails

**What stops mistakes before a PR.** Checks and safe defaults that run on the developer's laptop and inside AI tools. Everything here is local; CI is owned by DevOps, and this pillar makes no CI decisions.

## Files

| Path | What it does |
|---|---|
| `hooks/lefthook.yml` | All local Git hooks, run by **Lefthook** (one binary, any stack) |
| `checks/` | Node scripts the hooks and `npm run verify` call (branch name, staged files, Gitleaks wrapper, pinned versions, audit, licences, dependency policy, TLS settings, pending tests, the verify runner). Copied into each project as `.metayb/checks/`; tests in `checks/test/` |
| `guards/block-secrets.mjs` | AI guard: refuses edits that add secrets or touch `.env` |
| `guards/protect-files.mjs` | AI guard: AI may not edit lockfiles, `.github/`, guardrail configs, AI-tool settings (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.metayb/`), `AGENTS.md`/`CLAUDE.md`/`REVIEW.md` without the developer. Claude Code asks; Cursor and Codex deny (no enforced "ask") |
| `guards/lib/` | Shared guard code: hook input for all three tools, secret patterns, protected paths |
| `guards/test/` | `node:test` tests for both guards in Claude, Cursor and Codex input shapes (`npm test`) |
| `lint/<stack>/` | Banned imports + no lint-disable for security/architecture rules |
| `arch/<stack>/` | Architecture rules (dependency-cruiser for the express-react API) |
| `dependencies/<stack>/` + `licences.yml` | Dependency audit, pinned versions, licence allow-list (production dependencies only) |
| `secure-defaults/<stack>/` | Starter code for `src/core/security`: headers, cookies, CORS, rate and request limits, CSRF, generic errors |
| `test-auth/` | Local fake OIDC/JWT token issuer + seeded test users, for boundary tests and the ZAP scan |
| `zap/` | Local ZAP scan rules (`rules.tsv`) and `npm run scan` |

## Decisions

### Hooks: Lefthook (fast), full check in `npm run verify`

```
pre-commit   (seconds, staged files only)
  • Gitleaks: no secrets (fails if Gitleaks is not installed)
  • block .env, build output, generated code, node_modules, files over 5 MB
  • format staged files (Prettier, re-staged) + lint them (banned imports, no lint-disable, no skipped/focused tests)

commit-msg
  • commitlint: Conventional Commit that describes the actual work (no vague messages)

pre-push     (target ≤ 60 s, no Docker; the jobs run in parallel)
  • branch name: feature|fix|spec/<TICKET>-<slug>, chore/<slug>, main, develop, release/<version>
    (<TICKET> must match ticket_pattern in .metayb.yml; fails until the project sets it)
  • full lint (cached) + architecture rules
  • unit tests (npm run test:unit)

manual, before opening a PR
  • npm run verify (needs docker compose up)
      type check, lint, architecture, formatting
      all tests incl. app-level and per-operation boundary tests and db-schema on PostgreSQL
      coverage ≥ 80%; no pending (it.todo) tests
      dependency audit: high/critical fail; lockfile present; exact pinned versions (incl. overrides)
      licences: production dependencies on the allow-list or excepted
      dependency policy: no banned packages, none below a known-problem floor, none shadowing a Node built-in
      TLS: certificate checking never switched off in scripts, env examples, Docker, YAML or .npmrc
      → prints a PASS/FAIL summary to paste into the PR
  • npm run scan   (ZAP, see below; optional in lite tier)
```

A slow, Docker-dependent `pre-push` gets skipped, so it stays fast. `npm run verify` is a local command; DevOps may call it from CI, but this repo writes no CI workflow.

Hooks can be skipped with `--no-verify`; that is why the PR template asks for the `verify` result and the pod lead checks. CI repeats checks only if DevOps decides so.

### Extra guardrails
- **Dependency audit:** `npm audit` at high/critical fails `npm run verify`; lockfile required; exact versions only.
- **No lint-disable:** `eslint-disable` for security, architecture and size rules is blocked; blanket `eslint-disable` (no rule named) is blocked. A locked rule may be disabled only on a line citing a live exception from `.metayb/exceptions.yml` (`-- EX-001`, rule `metayb/locked-disable`; `governance/exceptions.md`, decided 2026-12-15). `verify` fails on an expired or invalid entry (`check:exceptions`).
- **AI edit guards:** AI tools may not change lockfiles, `.github/`, guardrail configs, AI-tool settings unless the developer confirms. An AI tool must never be able to switch off its own guards. **Frozen at M1 scope** (bug fixes only): writes through shell commands bypass them anyway, so Gitleaks in `pre-commit` is the primary secret net and the guards are an early warning. Empty or invalid hook input is allowed (decided).
- **Security lint rules (R17, from the MYB Secure Development Toolkit):** CSP off, body limit of 1 MB or more, `trust proxy` true, MD5/SHA-1, `Math.random`, string-built queries, `sql.raw` with values, multer without limits or mounted globally, TLS checking off, session advisory locks, the request's Host header, `process.env` destructuring; plus `eslint-plugin-security` (regex from input) and `eslint-plugin-regexp` (ReDoS). Each message names its security area page. They are locked: inline disables fail lint.
- **Dependency policy (R17):** `dependencies/policy.yml` (copied as `.metayb/dependency-policy.yml`) lists banned packages, version floors and names that shadow Node built-ins: problems `npm audit` cannot see. Checked across the whole installed tree. A dated snapshot: older than 90 days gives a warning to re-vet. Project exceptions: a `package:<name>` entry in `.metayb/exceptions.yml`.
- **Package settings (R17):** `dependencies/npmrc` (copied as `.npmrc`): new versions wait 15 days (`min-release-age`, npm 11.10+), exact saves. Install scripts only for the packages in `package.json` `allowScripts`, pinned to the version (5 in the template: lefthook, prisma, @prisma/engines, @swc/core, @parcel/watcher; decided 2026-12-14).
- **Licence check:** an **allow-list** (`dependencies/licences.yml`), checked for **production dependencies only**. Anything else needs a `licence:<package>` entry in the project's `.metayb/exceptions.yml` (decided 2026-12-09, register 2026-12-15). Details: `dependencies/express-react/README.md`.

### Setup facts
- **Gitleaks** is installed by each developer (`winget install Gitleaks.Gitleaks` / `brew install gitleaks`, 8.20 or newer: 8.19.x finds nothing in staged changes). `pre-commit` fails without it (decided 2026-12-09). Projects get `hooks/gitleaks.toml` as `.gitleaks.toml`: Gitleaks' own rules plus one allowed file, `.metayb/managed.json`, whose SHA-256 values look like API keys (v0.1.1). It is managed and protected from AI edits; a false alarm goes to the standards owner. Gitleaks is in maintenance mode; Betterleaks is its successor, to be reviewed later.
- **Lefthook installs itself** on `npm install` (its postinstall runs `lefthook install`). In this standards repo, install the template's packages with `CI=true LEFTHOOK=0` (Lefthook's install script skips only when both are set) so no hooks land in this repo's `.git/hooks`; `checks/test/repo-safety.test.mjs` fails if they do.
- **Line endings:** the template ships `.gitattributes` (`* text=auto eol=lf`) so Prettier and the hooks see LF on Windows too.

### Template default auth and database
The template must run its own tests and scans, so it ships a working default that each project can replace:
- **Auth: OIDC/JWT.** `src/core/auth` is an interface with a JWT/OIDC token verifier. Locally, a **fake token issuer** (`test-auth/`) runs in docker-compose and issues tokens for seeded test users (`test-user-a`, `test-user-b`, `test-admin`). Projects swap in Entra ID, Keycloak or their own login behind the same interface. The fake issuer is never used outside local and test.
- **Database: PostgreSQL**, in docker-compose. `db-schema` tests run against it, never against mocks. Projects may swap the database; the rule "db-schema tests use a real database" stays.

### Local ZAP scan (why it is here)
VAPT testers test the running app from outside; ZAP does the same before the PR.
- Runs **twice**: without login (every protected API must answer 401) and **logged in** as a test user (real responses: headers, cookies, no stack traces). Without login ZAP only sees the 401 page and gives false comfort.
- Baseline (passive) + API scan from the OpenAPI spec. Rules in `zap/rules.tsv`: short FAIL list (security headers, cookie flags, stack traces, server banners, open endpoints), everything else WARN.
- ZAP proves the secure defaults still work. Logic problems (data owner, roles) are covered by boundary tests, not ZAP.
