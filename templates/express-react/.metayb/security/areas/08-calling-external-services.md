# Calling external services

Principles: [4](../principles.md#4-secure-configuration-minimal-disclosure) minimal disclosure, [5](../principles.md#5-validate-all-input-at-the-boundary) validate all input at the boundary, [7](../principles.md#7-secrets-stay-server-side) secrets stay server-side, [8](../principles.md#8-explicit-limits) explicit limits, [11](../principles.md#11-safe-useful-logs) safe, useful logs.

This page is for anyone writing code that calls another system: Microsoft Graph, a CRM, a security tool's API, a client's API, or any vendor data is pulled from. Webhooks that call your app are covered in the [jobs and machine callers](09-jobs-and-machine-callers.md) area.

## Major changes from current practice

- **Every outbound call goes through `HttpClient` in `apps/api/src/core/http`.** Global `fetch` and HTTP client libraries such as axios are banned by lint everywhere else.
- **Every integration has a Zod contract.** Responses from other systems are validated before use, just like user input. A vendor can be compromised, change its format or return something unexpected. OWASP's API Security Top 10 calls this "unsafe consumption of APIs".
- **TLS certificate checking is never switched off** to make a connection work.

## Recommended setup

These are recommendations. The project team decides. The template's `HttpClient` already does the first four.

**`HttpClient` (template default)**
- **Only hosts on the allow-list.** `HTTP_ALLOWED_HOSTS` lists every host the app may call. Any other host is refused before a request is sent.
- **https only.** Plain http is allowed only for `localhost` outside production. URLs with a user name or password in them are refused.
- **Every call has a timeout.** `HTTP_TIMEOUT_MS` sets it, 5 seconds by default; a call may pass a shorter one. Neither `fetch` nor axios has one by default.
- **Redirects are never followed.** A redirect fails the call, so a vendor or attacker can't bounce the request to another host.
- **Failures become a `DependencyError` (503)** after a small number of retries for `GET` calls (`ERROR-HANDLING.md`). Each failed attempt is logged by core with the host, method and attempt.

**Your integration code**
- **Validate every response with a Zod contract** before using or storing it: typed, not strict (unknown fields dropped, never passed on; decided 2026-12-14). Use precise types; make a field optional only when it genuinely can be missing. See the strict-contract rules on the [input page](05-handling-input.md).
- **Limit what comes back:** response size, pages pulled and records per sync.
- **Keep vendor credentials in the environment or Key Vault,** read only through `apps/api/src/core/config`, with the smallest scope the vendor allows. Never put them in code or logs.
- **Don't pass vendor errors through to users.** They can contain keys, internal URLs or account details. Core logs them, redacted, and the user gets the generic `dependency_unavailable` error.
- **Never call a vendor inside a database transaction.** Make the call first, then open the transaction and write the results (`DATA-AND-DATABASE.md`).
- **Add a per-route rate limit only to protect a call from abuse,** such as a paid API or an expensive operation a user can trigger repeatedly. The global rate limit covers the rest.
- **If users can supply a URL that the server then calls,** for example a webhook target or "import from URL":
  - its host must still be on `HTTP_ALLOWED_HOSTS`;
  - block internal addresses, such as `localhost`, private network ranges and cloud metadata.

  Links that users store and the server never calls are covered on the [front-end page](06-front-end-work.md).
- **Scheduled syncs** also follow the [jobs and machine callers](09-jobs-and-machine-callers.md) area: they run as a system actor and state whose data they touch.

## If you use axios inside `core/http`

A project may swap `fetch` for axios inside `HttpClient` (`STANDARDS.md`: libraries are defaults). Then:

**Must**

- [ ] **Version 1.21.0 or later.** Earlier versions are affected by advisories published in November 2026, including one that forwards `Authorization` and `Cookie` headers to subdomains on redirect.

**Foundation**

- [ ] **`timeout` is set** on every client; its README says *"Set a `timeout` in production."*
- [ ] **`maxContentLength` and `maxBodyLength` are set,** because the defaults are unlimited.
- [ ] **`maxRedirects: 0`,** so `HttpClient` still never follows redirects.
- [ ] **`allowAbsoluteUrls: false`** on clients with a `baseURL`, unless absolute URLs are genuinely needed.

## What the project decides

- Which hosts go in `HTTP_ALLOWED_HOSTS`.
- Timeouts and limits for each vendor.
- Which calls count as expensive or abusable.
- Whether users can supply URLs for the server to call.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] Every outbound call goes through `core/http`, to an allow-listed host.
- [ ] Vendor credentials come from the environment or a vault, with the least scope.
- [ ] TLS verification is never disabled.
- [ ] Vendor errors aren't shown to users.
- [ ] User-supplied URLs that the server calls are allow-listed, and internal addresses are blocked.

**Foundation**

- [ ] Every outbound call has a timeout and follows no redirects.
- [ ] Every response is validated against a contract before use.
- [ ] No outside call runs inside a database transaction.

## Checks and tests

- **Lint (the template's rules):**
  - global `fetch` and HTTP client libraries are banned outside `apps/api/src/core/http`;
  - no `rejectUnauthorized: false` and no `NODE_TLS_REJECT_UNAUTHORIZED=0` in code;
  - no `process.env` outside `core/config`.
- **TLS check** in `.metayb/checks/`, run by `npm run verify`: no `NODE_TLS_REJECT_UNAUTHORIZED=0` or `strict-ssl=false` in `package.json` scripts, `.npmrc`, environment examples, Docker files or other YAML files.
- **Dependency-policy check** in `.metayb/checks/`, run by `npm run verify`: axios at or above 1.21.0 where a project uses it.
- **Reviewed by `pre-pr-review`** (security section): every vendor response passes through a schema; response size and paging limits; no outside call inside a transaction.
- **Tests:**
  - `core/http` unit tests: a host not on the list is refused, a redirect is not followed, a slow call times out;
  - `[<feature>.<action>][integrations]`: timeouts, retries, failure behaviour and only allow-listed URLs called (`TDD.md`); a malformed vendor response is refused, and no vendor detail reaches the response;
  - where a feature takes a URL for the server to call, requests to internal addresses are refused.
