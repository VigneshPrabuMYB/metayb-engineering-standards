# App setup and logging

Principles: [4](../principles.md#4-secure-configuration-minimal-disclosure) secure configuration, [8](../principles.md#8-explicit-limits) explicit limits, [11](../principles.md#11-safe-useful-logs) safe, useful logs.

This page is for anyone starting or changing how the API is set up: its middleware, limits, error handling and logging. The template already builds the recommended setup in `apps/api/src/core/`. A project keeps it. Changing a security default means changing `src/core/security` with an approved exception (pod lead + standards-group member); a feature never sets headers, CORS, cookies or limits itself.

Paths below are inside `apps/api/`.

## Major changes from current practice

- **The app limits request rates itself.** A global per-IP rate limit runs in the app, before routing. Limits at the edge, run by DevOps, may exist in addition, but the app doesn't rely on them.
- **Unknown routes don't reveal the API.** Without a valid login they answer 401, like every protected route; with one they answer 404.

## Recommended setup

The recommended setup, in one place at app start (`src/core/security`, `src/core/errors`, `src/core/logging`):

- **Security headers** (template default: helmet), including a Content-Security-Policy, and no `X-Powered-By`.
- **CORS** with an explicit allow-list of origins, read from the environment (`CORS_ORIGINS`; empty means no browser origin).
- **A global rate limit per client IP,** as middleware before routing (`RATE_LIMIT_PER_MINUTE`). It counts every request, including anonymous ones and unknown routes, and answers 429 with `Retry-After`. It is kept in memory, per instance. A route that needs a stricter limit, such as login, sets it with a route option in its route table.
- **A JSON body limit** of 100 KB (`BODY_LIMIT`, default `100kb`). Larger bodies get 413. Files are handled separately; see the [files area](07-files.md).
- **One fallback for unknown routes,** inside or outside `/v1`: 401 without a valid login, 404 with one. Both use the standard JSON error shape, never Express's HTML page.
- **A central error handler** in `src/core/errors`. It returns a generic message with a reference ID (`errorId`) and logs the full detail under the same ID. Validation errors about the user's own input go back as field names and issue codes, never the rejected value. The shape is in `API-DESIGN.md`; the error types are in `ERROR-HANDLING.md`.
- **Logging through one logger** in `src/core/logging` (template default: pino):
  - request bodies are never logged;
  - sensitive fields are replaced with a placeholder, and personal fields are masked, at any depth, before anything is written;
  - every request gets an ID (a well-formed incoming `x-request-id`, or a new one). It is echoed in the `x-request-id` response header and appears on every log line. Each error response's `errorId` appears in the matching log line, so a user's reference leads to the request.
- **`Cache-Control: no-store` on API responses,** set in `src/core/security`. Helmet doesn't set it. OWASP: *"Use `Cache-Control: no-store` on responses containing session identifiers or sensitive session data."* The template sets it on every API response.
- **API documentation (such as Swagger UI) is off in production,** or behind login. It's just a mounted route, so it's served to anyone unless the app stops it.
- **A security-event function, such as `securityEvent()`,** in `src/core/logging`: one function that records security events the same way everywhere, through the logger.

## Company defaults

- **CSP on the API:** the template's API sends only JSON, so its policy is `default-src 'none'` with `frame-ancestors 'none'`. Other headers: HSTS for one year, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, same-origin resource and opener policies. Details: `guardrails/secure-defaults/` README.
- **Body limit:** 100 KB.
- **Global rate limit:** `RATE_LIMIT_PER_MINUTE` per client IP; the template's example value is 120.
- **Redaction list** (in `src/core/logging`):
  - the `Authorization`, `Cookie` and `Set-Cookie` headers;
  - any field named like a password, token, secret, API key, private key, connection string or OTP;
  - personal fields such as email, phone, address and date of birth are masked (`j***@example.com`), as `LOGGING-AND-PII.md` sets out.

  An HTTP logger logs every header by default, so the header entries matter.
- **Security events always recorded:**
  - failed logins;
  - access denials;
  - password changes and resets;
  - impersonation starting and stopping;
  - admin actions;
  - wider access: an `any` or `tenant` grant used on a record the caller doesn't own (written to the audit channel automatically; see `AUTHORIZATION.md`).

  Each event carries the user and the request ID. Levels and fields are in `LOGGING-AND-PII.md`.

## What the project decides

- **Your CSP sources for the web app.** List every outside domain the web app (`apps/web`) uses, such as Microsoft sign-in, Azure Blob storage, fonts and APIs. Keep the list current, so it's ready for whoever sets the CSP on the front-end host.
  - Start in report-only mode: the browser reports what it would block without blocking it.
  - Add what the reports show, then enforce.
  - Your coding agent can list your app's outside domains to start from.
- **Allowed origins** for each environment (`CORS_ORIGINS`).
- **The global rate limit** for each environment, and stricter limits on the routes that need them.
- **Larger body limits** on the specific routes that need them.
- **Extra redaction fields** that are sensitive in your domain. Add them to the redaction list in `src/core/logging`; never mask by hand in a feature.
- **Extra security events** that matter in your domain.

## Not covered here

- **Edge traffic limits.** DevOps may also limit traffic at the edge, before it reaches the app. That is in addition to the app's own global limit, not instead of it.
- **The front-end host.** In most projects, nginx serves the React app's built files, and DevOps writes and maintains its configuration. The page's own headers (CSP, anti-framing, `nosniff`, HSTS, version banner) come from there, and testers report them. These standards don't maintain that file. If it's in the repository and missing headers, `pre-pr-review` still raises it, so the finding can go to whoever maintains it.
- **Login, OTP and reset limits** are covered in the [login area](02-login-and-sessions.md).
- **Limits on expensive or paid operations** are covered in the [external services](08-calling-external-services.md) and [business rules](13-business-rules.md) areas.
- **TLS versions and allowed HTTP methods** are handled by DevOps at the edge. The API also sends HSTS itself.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly audit.

**Must**

- [ ] Standard security headers are set, including a Content-Security-Policy, and `X-Powered-By` is removed, on every response the app serves itself.
- [ ] CORS lists allowed origins explicitly. There's no wildcard, and request origins are never reflected back.
- [ ] API responses send `Cache-Control: no-store` (at least every authenticated response).
- [ ] API documentation isn't public in production.
- [ ] A global per-IP rate limit runs before routing and answers 429 with `Retry-After`.
- [ ] Errors never return stack traces, database errors or internal paths, only a generic message and a reference ID.
- [ ] Unknown routes answer 401 without a valid login and 404 with one, in the standard JSON error shape.
- [ ] Request bodies aren't logged.
- [ ] Authorization headers, cookies, passwords and tokens are redacted.
- [ ] Logged values are written as structured fields, not pasted into the message text.
- [ ] The security events listed above are recorded, with the user and the request ID.

**Foundation**

- [ ] A request body limit is set.
- [ ] Every request has an ID that appears on its log lines, and every error response has an `errorId` that appears in the matching log line.
- [ ] Headers, CORS, cookies and limits are set only in `src/core/security`; logging goes only through `src/core/logging`.

## Checks and tests

- **App-level tests** in `apps/api/test/app/` (run by `npm run verify`):
  - `[app][limits]`: the global rate limit (429 with `Retry-After`, counting unknown routes too) and the body limit (413);
  - `[app][errors]`: the error shape, a generic message, an `errorId`, and no internal detail;
  - `[app][auth]`: unknown routes answer 401 without a valid login and 404 with one.
- **Unit tests** for `src/core/security` and `src/core/logging` (headers, CORS, redaction), and a smoke test that checks the headers on the running app.
- **Per-operation tests** only when an operation differs from the app default: its own limit (`[<feature>.<action>][limits]`) or its own error (`[<feature>.<action>][errors]`).
- **Local ZAP scan** (`npm run scan`, with and without login): fails on missing security headers, cookie flags, stack traces and server banners.
- **The template's lint rules and `.metayb/checks/`:**
  - header, CORS, rate-limit and logging libraries are imported only in their own `src/core/` folder;
  - `console` is banned; logging goes through `src/core/logging`;
  - CSP isn't switched off, and body limits aren't oversized.
- **Reviewed by `pre-pr-review`** (security section): the app setup is in place, request bodies aren't logged, new sensitive fields are on the redaction list, and the front-end host's headers if its configuration is in the repository.
