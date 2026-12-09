# Secure defaults · node-nestjs

The source of `src/core/security/` in the node-nestjs template. The build copies `security/` there (tests included). Edit here, run `npm run build`; never edit the template copy.

Features never set headers, CORS, cookies or limits themselves (AGENTS.md rule 3). Changes here need an approved exception: 1 pod lead + 1 standards-group member.

| File | What it does | VAPT findings it prevents |
|---|---|---|
| `headers.ts` | Helmet: CSP `default-src 'none'`, `frame-ancestors 'none'`, HSTS 1 year, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, CORP/COOP same-origin, no `X-Powered-By`. `noStore`: `Cache-Control: no-store` on every API response | Missing security headers, clickjacking, MIME sniffing, server disclosure, sensitive data cached |
| `cors.ts` | Allowlist from `CORS_ORIGINS` only (empty = no browser origin), no credentials | Permissive CORS, reflected origin |
| `cookies.ts` | `SECURE_COOKIE`: `httpOnly`, `secure`, `sameSite: strict`. Use it for every cookie | Cookie without Secure / HttpOnly / SameSite |
| `csrf.guard.ts` | A state-changing request that carries a cookie must come from an allowed `Origin`/`Referer`. Bearer-token requests are not affected | CSRF |
| `rate-limit.ts` | Global limit `RATE_LIMIT_PER_MINUTE` per client IP as **middleware before routing**, so it counts every request (anonymous, unknown routes, refused logins); 429 + `Retry-After`. In memory, per instance. `@RouteRateLimit(limit, perSeconds)` for a stricter limit on one route (e.g. login), via `@nestjs/throttler` (decided 2026-12-09) | Missing rate limiting, brute force, route scanning |
| `security.ts` | `applySecurity(app, config)`: trust proxy, the above, the global rate limit, body size limits (`BODY_LIMIT`). `SecurityModule`: the CSRF guard and the throttler behind `@RouteRateLimit()` | Large-payload DoS |

Generic error responses are in `src/core/errors` (no stack traces or exception text; one error shape). Unknown routes answer 401 without a valid login and 404 with one; `installFallbacks()` gives paths outside `/v1` the same JSON errors instead of Express's HTML page.

Tests: `security/test/*.spec.ts` (unit); the template's `test/app/limits.spec.ts` (`[app][limits]`) and `test/smoke/startup.spec.ts` (headers on the running app).
