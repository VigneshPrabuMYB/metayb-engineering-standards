# Pillar 2 · Guardrails

**What stops mistakes before a PR.** Checks and safe defaults that run on the developer's laptop and inside AI tools. Everything here is local; CI is owned by DevOps, and this pillar makes no CI decisions.

## Files

| Path | What it does |
|---|---|
| `hooks/lefthook.yml` | All local Git hooks, run by **Lefthook** (one binary, any stack) |
| `guards/block-secrets.mjs` | AI guard: refuses edits that add secrets or touch `.env` |
| `guards/protect-files.mjs` | AI guard: AI may not edit lockfiles, `.github/`, guardrail configs, AI-tool settings (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.metayb/`), `AGENTS.md`/`CLAUDE.md`/`REVIEW.md` or CODEOWNERS without the developer. Claude Code asks; Cursor and Codex deny (no enforced "ask") |
| `guards/lib/` | Shared guard code: hook input for all three tools, secret patterns, protected paths |
| `guards/test/` | `node:test` tests for both guards in Claude, Cursor and Codex input shapes (`npm test`) |
| `lint/<stack>/` | Banned imports + no lint-disable for security/architecture rules |
| `arch/<stack>/` | Architecture rules (dependency-cruiser for node-nestjs) |
| `dependencies/<stack>/` + `licences.yml` | Dependency audit, pinned versions, licence allow/block list |
| `secure-defaults/<stack>/` | Starter code for `src/core/security`: headers, cookies, CORS, rate and request limits, CSRF, generic errors |
| `test-auth/` | Local fake OIDC/JWT token issuer + seeded test users, for boundary tests and the ZAP scan |
| `zap/` | Local ZAP scan rules (`rules.tsv`) and `npm run scan` |

## Decisions

### Hooks: Lefthook, split fast / slow

```
pre-commit   (seconds, staged files only)
  • Gitleaks: no secrets
  • lint + format staged files (incl. banned imports, no lint-disable)
  • block .env, build output, files over 5 MB

commit-msg
  • commitlint: Conventional Commit that describes the actual work (no vague messages)

pre-push     (a minute or two)
  • branch name: feature/<TICKET>-<slug>, fix/<TICKET>-<slug>, chore/<slug>
  • full lint + architecture rules
  • unit + boundary tests
  • dependency audit: high/critical fail; lockfile present; exact pinned versions
  • licence check: blocked licences fail

manual, before opening a PR
  • npm run scan   (ZAP, see below)
```

Hooks can be skipped with `--no-verify`; that is why the PR template asks for them and the pod lead checks. CI repeats checks only if DevOps decides so.

### Extra guardrails
- **Dependency audit:** `npm audit` at high/critical fails pre-push; lockfile required; exact versions only.
- **No lint-disable:** `eslint-disable` / `@ts-ignore` for security or architecture rules is blocked, unless the line is listed in the project's exceptions log.
- **AI edit guards:** AI tools may not change lockfiles, `.github/`, guardrail configs, AI-tool settings or CODEOWNERS unless the developer confirms. An AI tool must never be able to switch off its own guards.
- **Licence check:** dependencies with blocked licences (e.g. GPL/AGPL for client work) fail pre-push. List in `dependencies/licences.yml`.

### Template default auth and database
The template must run its own tests and scans, so it ships a working default that each project can replace:
- **Auth: OIDC/JWT.** `src/core/auth` is an interface with a JWT/OIDC token verifier. Locally, a **fake token issuer** (`test-auth/`) runs in docker-compose and issues tokens for seeded test users (`test-user-a`, `test-user-b`, `test-admin`). Projects swap in Entra ID, Keycloak or their own login behind the same interface. The fake issuer is never used outside local and test.
- **Database: PostgreSQL**, in docker-compose. `db-schema` tests run against it, never against mocks. Projects may swap the database; the rule "db-schema tests use a real database" stays.

### Local ZAP scan (why it is here)
VAPT testers test the running app from outside; ZAP does the same before the PR.
- Runs **twice**: without login (every protected API must answer 401) and **logged in** as a test user (real responses: headers, cookies, no stack traces). Without login ZAP only sees the 401 page and gives false comfort.
- Baseline (passive) + API scan from the OpenAPI spec. Rules in `zap/rules.tsv`: short FAIL list (security headers, cookie flags, stack traces, server banners, open endpoints), everything else WARN.
- ZAP proves the secure defaults still work. Logic problems (data owner, roles) are covered by boundary tests, not ZAP.
