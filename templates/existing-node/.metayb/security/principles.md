# Secure-development principles

Eleven principles behind Metayb's security guidance. Every guideline, check, test and area page in `guidelines/security/` serves one or more of them. In a project, these pages are copied to `.metayb/security/` (`principles.md` and `areas/`).

Each principle has four parts: what it says, how the industry does it, what testers find when it's missing, and where our template does it. The principles describe outcomes, not tools. Where a library helps, it's an option, not a requirement: the template's libraries are defaults, and a project may swap any of them as long as the rules and checks still hold (`STANDARDS.md`, R14).

Paths below are inside the template's API, `apps/api/`. Core code lives in `src/core/<concern>/`; features live in `src/modules/<feature>/`.

---

## 1. Deny by default

**Every endpoint is closed unless we explicitly open it, by marking it public or by naming who may call it.**

Callers that aren't people, such as schedulers, webhook senders and other services, are named too, and must prove who they are. Having no user never makes an endpoint public.

**How the industry does this:**
- OWASP's authorisation guidance treats "deny by default" as a core rule.
- Frameworks enforce it with a global guard. NestJS's authorisation module, for example, refuses any handler that doesn't declare a rule.
- In Express, an authentication middleware is mounted before every route, and public routes are listed explicitly.
- Forgetting then means "nobody can call it", not "everybody can".

**What testers find when it's missing:**
- Endpoints that work without logging in.
- Ordinary users calling admin actions.
- Scheduler and webhook endpoints that anyone can call.

**In our template:**
- Features declare their routes in a table with `defineRoutes`. Each route names either an action (`'<feature>.<action>'`) or `public: '<reason>'`. Core mounts the table (`src/core/routing/`) and runs login and the policy check before the handler.
- The app refuses to start if a route was added any other way, or if an action has no policy row.
- Unknown routes answer 401 without a valid login and 404 with one, so anonymous callers can't map the API.
- The app-level route test holds the explicit `PUBLIC_ROUTES` list and fails if any other route skips login.
- See [who may call an endpoint](areas/03-who-may-call-an-endpoint.md) and `AUTHORIZATION.md`.

## 2. Authorise every record

**Being allowed to call an endpoint doesn't mean you may see every record it returns. Each request checks that this user may access this specific record or file.**

Who the user is comes from the verified login (token or session). An ID the client sends only selects which record is being asked for. Work that runs with no user, such as a scheduled job, states whose data it may touch: one tenant, or all of them on purpose.

**How the industry does this:**
- The failure is known as insecure direct object reference (IDOR), or broken object-level authorisation. It is the first item in the OWASP API Security Top 10.
- Teams prevent it with a data-access layer that always filters by owner or tenant. Next.js's data-security guide recommends exactly this.
- Some teams use database row-level security instead.
- It's tested by requesting user A's record while logged in as user B.

**What testers find when it's missing:**
- Changing `/orders/42` to `/orders/43` shows someone else's order.
- This is the most common VAPT finding.

**In our template:**
- Each feature's policy (`<feature>.policy.ts`, `definePolicy`) grants each role `own`, `tenant` or `any` for each action.
- Repositories take the resulting `Scope` first and go through `ScopedAccess`, which filters with `ownerFilter(scope)`. A record outside the scope returns the same 404 as a record that doesn't exist.
- Jobs run as an explicit system actor with their own policy rows.
- Tested per operation by `[<feature>.<action>][data-owner]`: `test-user-b` asks for `test-user-a`'s record and gets 404.
- See [reading and writing records](areas/04-reading-and-writing-records.md).

## 3. Authentication meets one standard, however it's built

**Whether a project uses a library, an identity provider or its own code, login, sessions, tokens and password reset must meet the same checklist. There are no shared or master passwords: admin access to another user's account is personal, time-limited and recorded.**

**How the industry does this:**
- OWASP's Authentication, Password Storage, Session Management, Forgot Password and OAuth2 cheat sheets define the checklist:
  - passwords hashed with Argon2id or scrypt;
  - the same response whether or not an account exists;
  - sessions that rotate on login and end on the server at logout;
  - reset links that are single-use and expire;
  - refresh tokens that rotate.
- Teams meet it with a maintained library such as better-auth, with an identity provider such as Microsoft Entra ID or Keycloak, or by hand against the checklist.
- Admin "log in as user" is done through impersonation sessions that record who started them.
- Callers that aren't people meet a standard too: webhooks are verified by signature (OWASP Webhook Security cheat sheet), and job triggers and services use their own credentials.

**What testers find when it's missing:**
- Account enumeration.
- Unlimited password guessing.
- Sessions that survive logout.
- Reusable reset links.
- Tokens kept in browser storage.

**In our template:**
- The default login is OIDC: the web app sends a bearer access token, and `src/core/auth` verifies it (template default: `jose`). Microsoft Entra ID is the identity provider in production. Locally and in tests, a fake OIDC issuer (`test-auth/`) signs tokens for seeded users, one per role.
- Sessions with cookies (better-auth or similar) are a documented alternative with their own extra rules.
- See [login and sessions](areas/02-login-and-sessions.md).

## 4. Secure configuration, minimal disclosure

**Every response carries the standard security headers and safe cookie settings, cross-origin access is limited to known sites, and errors tell users what they need without revealing anything about how the system is built.** Validation errors about the user's own input are fine to return. Stack traces, database errors and "user not found" messages are not.

**How the industry does this:**
- Header middleware such as helmet sets the standard headers in one call, including Content-Security-Policy and Strict-Transport-Security.
- Cookies are set `HttpOnly`, `Secure` and `SameSite`.
- CORS uses an explicit allow-list.
- A central error handler logs the detail and returns a generic message with a reference ID.

**What testers find when it's missing:**
- Missing security headers.
- Cookies without flags.
- CORS open to any site.
- Stack traces and database errors in responses.
- Framework versions in headers.

**In our template:**
- `src/core/security` sets the headers (template default: helmet), the CORS allow-list from `CORS_ORIGINS`, safe cookie settings and `Cache-Control: no-store`.
- `src/core/errors` is the one error handler. It returns `{ error: { code, message, errorId, details? } }` and logs the detail under the same `errorId`.
- See [app setup and logging](areas/01-app-setup-and-logging.md), `ERROR-HANDLING.md` and `API-DESIGN.md`.

## 5. Validate all input at the boundary

**Data from outside, such as request bodies, query strings, headers, uploaded files, webhook payloads and responses from other systems, is rejected unless it matches a schema we defined. It is never concatenated into anything another program will interpret: database queries, shell commands, HTML (pages, emails, PDFs), spreadsheet cells, file paths or URLs.**

**How the industry does this:**
- Schema validation at every entry point, such as Zod or NestJS's ValidationPipe.
- Parameterised queries or an ORM instead of building SQL from strings.
- The framework's own escaping for HTML, such as React's.
- Allow-lists for redirects and outbound URLs.

**What testers find when it's missing:**
- SQL and NoSQL injection.
- Cross-site scripting.
- Mass assignment, such as sending `"role": "admin"`.
- Path traversal.
- Open redirects.
- Server-side request forgery.
- Formulas injected into exported spreadsheets, and HTML injected into emails.

**In our template:**
- Every route in the route table declares Zod schemas (template default) for its `params`, `query` and `body`. Core validates them before the handler.
- Schemas are **strict**: unknown or read-only fields are rejected with 400, not stripped. Owner fields such as `ownerId` are always rejected.
- See [handling input](areas/05-handling-input.md).

## 6. Minimal data out

**Endpoints return only the fields the screen needs, never whole database records. The same holds for everything else that leaves the application: exports, reports and emails carry only what their reader needs.**

**How the industry does this:**
- Responses are shaped explicitly, by selecting named fields or mapping to a response object, rather than returning the database row.
- OWASP's API Security Top 10 lists excessive data exposure under broken object property-level authorisation.
- Next.js's data-security guide recommends data-access functions that return minimal objects.

**What testers find when it's missing:**
- Password hashes, internal IDs, other users' details or admin flags in API responses, even when the screen never shows them.
- Personal data in exports and emails that their readers don't need.

**In our template:**
- Each `APPLICATION.md` entry lists its **Response** fields. Responses return only those, and the `[<feature>.<action>][response]` test checks it.
- See [reading and writing records](areas/04-reading-and-writing-records.md) and [sending data out](areas/10-sending-data-out.md).

## 7. Secrets stay server-side

**Keys, passwords and tokens never appear in source code or the repository, and the application's own secrets never reach the browser. They are read from the environment in one place on the server.**

**How the industry does this:**
- Secret scanners such as Gitleaks run before commit, and can scan git history too.
- Configuration is loaded and validated in one server-only module.
- Public environment-variable prefixes, such as `NEXT_PUBLIC_` and `VITE_`, are kept for values that are genuinely public.
- A leaked secret is rotated, not just deleted, because it stays in git history.

**What testers find when it's missing:**
- Hard-coded API keys.
- Keys inside the JavaScript bundle.
- Credentials in the repository's history.

**In our template:**
- Gitleaks runs in each developer's `pre-commit` hook, and the commit fails if Gitleaks isn't installed.
- `src/core/config` is the only code that reads `process.env`; lint blocks it anywhere else. Every variable is listed in `env.example` with a safe example value.
- See [secrets and environment settings](areas/11-secrets-and-environment-settings.md) and `GIT-AND-SECRETS.md`.

## 8. Explicit limits

**Anything that can be repeated, uploaded or made large has a limit sized to what the feature needs: request rates, login attempts, upload size and type, payload size, and expensive operations.**

**How the industry does this:**
- Traffic volume can be stopped at the edge, by the infrastructure DevOps runs, before it reaches the application.
- The application limits what needs its own knowledge: login, OTP and reset attempts per account, and expensive or paid operations. Middleware such as express-rate-limit does this, with a shared store when there's more than one server.
- Body-size and upload limits set in the framework.
- File type checked by content, not just by extension.
- Lint rules that catch regular expressions vulnerable to denial of service.

**What testers find when it's missing:**
- Brute-forceable login and OTP endpoints.
- No rate limiting.
- Oversized or dangerous uploads.
- Requests that tie up the server.

**In our template:**
- A global per-IP rate limit runs as app middleware before routing (`RATE_LIMIT_PER_MINUTE`). It counts every request, unknown routes included, and answers 429 with `Retry-After`. Edge limits run by DevOps may exist in addition; the app doesn't rely on them.
- Stricter limits for one route, such as login, are set with a route option in the route table.
- The JSON body limit is `BODY_LIMIT`, default 100kb; larger bodies get 413.
- Tested once by `[app][limits]`.
- See [app setup and logging](areas/01-app-setup-and-logging.md), [login and sessions](areas/02-login-and-sessions.md) and [files](areas/07-files.md).

## 9. Controlled dependencies

**The project team chooses each package deliberately, with an agent's help to vet it. Versions are locked, new releases are installed only after a waiting period, install scripts are blocked unless allowed, and known vulnerabilities are fixed promptly.**

**How the industry does this:**
- Lockfiles are committed.
- Package managers support a minimum release age and script blocking: pnpm's `minimumReleaseAge` and `strictDepBuilds`, and npm's `min-release-age` and `ignore-scripts`.
- Dependency audits run before every merge.
- Renovate or Dependabot open update requests after a cooldown period.

**What testers find when it's missing:**
- Outdated components with published vulnerabilities.
- Packages hijacked or impersonated by attackers.

**In our template:**
- The `vet-dependency` command helps the team vet a new package before it is added.
- Exact, pinned versions and a committed lockfile. `npm run verify` runs the dependency audit (high and critical fail), the pinned-version check and the licence check. DevOps may run `npm run verify` in their CI.
- See [adding a dependency](areas/12-adding-a-dependency.md).

## 10. The server is the authority

**Business rules, prices, workflow steps and restrictions are enforced on the server. The interface may hide a button, but the server must refuse the action.**

**How the industry does this:**
- The server recalculates totals.
- It checks that each step of a workflow happens in order.
- It applies every permission and limit itself, whatever the client sends.
- Testers bypass the interface entirely and call the API directly, so anything enforced only in the browser is not enforced.

**What testers find when it's missing:**
- Changed prices accepted.
- Steps skipped.
- Coupons reused.
- Hidden admin actions that still work when called directly.

**In our template:**
- Every rule lives in `apps/api`. The web app (`apps/web`) may hide what a user can't do, but the API's policy, validation and business rules decide.
- See [who may call an endpoint](areas/03-who-may-call-an-endpoint.md) and [business rules](areas/13-business-rules.md).

## 11. Safe, useful logs

**Logs never contain secrets, and carry only the personal data needed to investigate a problem. Values from outside are written as data, never as raw text that could fake a log line. Security events, such as failed logins, access denials and admin actions, are always recorded with the user and a request ID.**

**How the industry does this:**
- OWASP's Logging cheat sheet and ASVS 5.0 (chapter 16) define the rules:
  - mask or leave out passwords, tokens, session IDs and personal data;
  - encode logged values so they can't inject fake entries;
  - record authentication and authorisation failures.
- Structured (JSON) loggers redact at the source. The app lists its sensitive fields once, and the logger replaces them with a placeholder before anything is written. pino's `redact` option does this.
- Request bodies are not logged by default.
- A request ID ties the reference shown in a user's error message to the matching log entry.

**What testers find when it's missing:**
- Passwords, tokens and personal data in log files, exposed through log viewers, support tickets or a breach.
- No record of failed logins or access denials when an incident has to be investigated.

**In our template:**
- `src/core/logging` is the one logger (template default: pino). It writes JSON lines, redacts secrets and masks personal fields at any depth, and tags every line with the request ID.
- Error responses carry an `errorId` that appears in the matching log line.
- Wider access (an `any` or `tenant` grant used on a record the caller doesn't own) is written to the audit channel automatically.
- See [app setup and logging](areas/01-app-setup-and-logging.md) and `LOGGING-AND-PII.md`.
