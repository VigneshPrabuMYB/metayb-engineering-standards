# Secure defaults · express-react

The source of `apps/api/src/core/security/` in the express-react template. The build copies `security/` there (tests included). Edit here, run `npm run build`; never edit the template copy.

Features never set headers, CORS, cookies or limits themselves (AGENTS.md rule 3). Changes here need an approved exception: 1 pod lead + 1 standards-group member.

| File | What it does | VAPT findings it prevents |
|---|---|---|
| `headers.ts` | Helmet: CSP `default-src 'none'`, `frame-ancestors 'none'`, HSTS 1 year, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, CORP/COOP same-origin, no `X-Powered-By`. `noStore`: `Cache-Control: no-store` on every API response | Missing security headers, clickjacking, MIME sniffing, server disclosure, sensitive data cached |
| `cors.ts` | Allowlist from `CORS_ORIGINS` only (empty = no browser origin), no credentials. A header a route declares must be in `allowedHeaders` | Permissive CORS, reflected origin |
| `cookies.ts` | `SECURE_COOKIE`: `httpOnly`, `secure`, `sameSite: strict`, for every cookie. `SESSION_COOKIE` (`sameSite: lax`) only for the session cookie of a project that uses server sessions, so it survives the sign-in redirect (decided 2026-12-14) | Cookie without Secure / HttpOnly / SameSite |
| `csrf.ts` | A state-changing request that carries a cookie must come from an allowed `Origin`/`Referer`. Bearer-token requests are not affected | CSRF |
| `rate-limit.ts` | Global limit `RATE_LIMIT_PER_MINUTE` per client IP as **middleware before routing**, so it counts every request (anonymous, unknown routes, refused logins); 429 + `Retry-After`. In memory, per instance. A route's `rateLimit: { limit, perSeconds }` option sets a stricter limit on that route (e.g. login), counted before login | Missing rate limiting, brute force, route scanning |
| `security.ts` | `applySecurity(app, config)`: proxy trust as a hop count (`TRUST_PROXY_HOPS`, default 0; never `true`), the above, body size limits (`BODY_LIMIT`), and the raw JSON body kept for webhook signature checks | Large-payload DoS, IP spoofing past the rate limit |

Generic error responses are in `src/core/errors` (no stack traces or exception text; one error shape, for every path including those outside `/v1`). Unknown routes answer 401 without a valid login and 404 with one.

Tests: `security/test/*.spec.ts` (unit); the template's `apps/api/test/app/limits.spec.ts` (`[app][limits]`) and `apps/api/test/smoke/startup.spec.ts` (headers on the running app).
