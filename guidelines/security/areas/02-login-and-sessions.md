# Login and sessions

Principles: [3](../principles.md#3-authentication-meets-one-standard-however-its-built) authentication meets one standard, [7](../principles.md#7-secrets-stay-server-side) secrets stay server-side, [8](../principles.md#8-explicit-limits) explicit limits, [11](../principles.md#11-safe-useful-logs) safe, useful logs.

This page is for anyone building or changing how users sign in, how they stay signed in, and how they sign out.

Projects sign users in different ways: company single sign-on (Microsoft Entra ID or another identity provider), their own login (mobile or email OTP, email and password), or a mix. **The template ships no sign-in method** (decided 2026-12-14). It ships the interfaces every method plugs into, and this page sets the rules every method must meet.

Paths below are inside `apps/api/` unless they name `apps/web/`.

## Major changes from current practice

- **No master passwords, anywhere,** including local development. Developers test as different roles with seeded test users, one per role (`test-user-a`, `test-user-b`, `test-admin` from the fake issuer). Support staff use impersonation.
- **No tokens in `localStorage` or `sessionStorage`.** With the default bearer tokens, the web app keeps tokens in memory only. With sessions, the app's own session lives in an HttpOnly cookie.
- **The web app sends the API an access token issued for the API, never the ID token,** and the API checks that token's audience.
- **Who the user is comes only from the verified token or session,** never from an ID in the request body, query, headers or cookies.

## How the template fits any sign-in method

- **The web app** (`apps/web/src/core/auth`) defines one interface, `AuthClient`: sign in, sign out, the current user, and the access token for API calls. The project writes **one adapter** for its method (an SSO library, or calls to its own login routes); the rest of the web app uses only the interface. The template's only adapter is `localDevAuth`, which gets tokens for the seeded test users from the fake issuer (`test-auth/`). It is for local development and tests, and the app refuses to start with it in a production build.
- **The API** (`src/core/auth`) checks every request through the `TokenVerifier` interface. The template's verifier checks OIDC bearer access tokens (template default: `jose`), which also covers tokens from the fake issuer. A project with its own login either issues its own short-lived signed tokens and verifies them with its own `TokenVerifier`, or uses sessions (see below). Either way it plugs into the same interface, and nothing outside `src/core/auth` changes.
- **The project's own login routes** (request a code, verify a code, sign in, reset a password) are ordinary routes in the route table: `public` with a stated reason, with a stricter `rateLimit`, and with their own boundary tests (`[<feature>.<action>][abuse]`, `[...][limits]`).

## With single sign-on: OIDC bearer access tokens

- **The web app (`apps/web`) signs in with the identity provider** using the authorization code flow with PKCE, with `state` and `nonce` checked; never the implicit flow. The fake OIDC issuer (`test-auth/`, with seeded users) is used locally and in tests, never outside them.
- **The web app requests an access token for the API's own scope** and sends it in the `Authorization: Bearer` header. It keeps tokens in memory only.
- **The API verifies every token in `src/core/auth`** (template default: `jose`), the way the identity provider specifies:
  - the signature, against the issuer's published keys (found through OIDC discovery, or `AUTH_JWKS_URI`);
  - the issuer, which must be your tenant (`AUTH_ISSUER`);
  - the audience, which must be your API (`AUTH_AUDIENCE`);
  - the expiry.

  Use a maintained validation library. `passport-azure-ad` has been deprecated since 2023.
- **The API pins the accepted signing algorithm.** OWASP: *"hardcode the accepted algorithms"*, and never accept `alg: none`. `jose` rejects `none` always and takes an `algorithms` list.
- **Access tokens are short-lived.** Roles are read from the token's roles claim (`AUTH_ROLES_CLAIM`), so a role change takes effect when the user's next token is issued. If the identity provider can't carry the right roles, the project keeps them in its own database, and `src/core/auth` reads them when it builds the caller, so a change takes effect on the next request.
- **Users are matched by a stable ID claim** from the verified token (with Entra ID, the object ID `oid`), never by email: Microsoft's email claim isn't verified.
- **No cookies, so CSRF doesn't apply to the API.** The browser never attaches a bearer token by itself. `GET` requests still never change anything (`API-DESIGN.md`).
- **Sign-out** goes through the identity provider, and the web app drops the tokens it holds.

**In every setup** (bearer tokens or sessions):

- Sensitive actions, such as changing roles or exporting all data, ask the user to sign in again.
- **Impersonation** replaces master passwords:
  - a named admin starts a time-limited session as another user;
  - admins can't impersonate other admins;
  - every action taken during impersonation is recorded as "admin X acting as user Y" through the security-event function, such as `securityEvent()`, and appears in the activity log that way.

  better-auth's admin plugin provides this. Projects on the bearer default build it in `src/core/auth` to the same rules.

## Company defaults

- **Login method:** the project's choice (single sign-on, its own login, or both), meeting every rule on this page. The API accepts bearer access tokens through `src/core/auth` unless the project uses sessions.
- **Re-authentication** before sensitive actions.
- **Impersonation:** limited to named admins, time-limited and always recorded.
- **Session lifetime, if the project uses sessions:** 30 minutes idle, 8 hours maximum.

## If the project uses sessions instead (better-auth or similar)

A project may use server sessions in a cookie instead of bearer tokens. Everything above still holds, and these rules are added.

**Two ways to build it:**

- **better-auth runs the Microsoft sign-in.** The server runs the redirect flow with better-auth's Microsoft provider, so there's no MSAL in the web app. better-auth creates a session cookie, and the API checks it on every request. The user is matched by their Microsoft object ID (`oid`), not their email.
- **Hand-rolled: MSAL in the web app, then the API's own session.** The web app requests an access token for the API's own scope and sends it once. The API verifies it exactly as in the default setup above (signature, issuer, audience, pinned algorithm), then issues its own session, or its own JWT, in an HttpOnly cookie. With JWTs: access tokens are short-lived, refresh tokens rotate and can be revoked, and roles are read from the database so role changes take effect immediately. Every point is required, and `pre-pr-review` checks each one.

**Session rules:**

- **Sessions end after 30 minutes idle, and after 8 hours at most.** better-auth's default is 7 days, so set it explicitly.
- **Logout ends the session on the server.**
- **The session cookie** is set with the template's cookie settings in `src/core/security` (`SECURE_COOKIE`): `HttpOnly`, `Secure`, and `SameSite=Lax` for the session cookie, so it survives the redirect back from Microsoft sign-in (decided 2026-12-14). Other cookies stay `SameSite=Strict`.
- **A new session at login.** Every successful login issues a new session ID, so a session planted before login can't be reused (session fixation). OWASP: session ID regeneration *"is mandatory"*. With `express-session`, call `req.session.regenerate()` at login, as its own login example does. With better-auth, its docs don't state this, so the project confirms that the session token changes at sign-in.

**Cross-site request forgery (CSRF)**

Moving the session into a cookie protects it from theft by scripts, but the browser attaches cookies automatically. Another website can then make a signed-in user's browser send a request to your app, such as a hidden form that approves a request, and the app sees a valid session. Testers and Checkmarx both look for this.

- **The session cookie is `SameSite=Lax`, together with the Origin and CSRF checks below.** MDN: Lax blocks cross-site requests made with unsafe methods such as POST, and cross-site `fetch()`, images, scripts and iframes. It still sends the cookie when a user follows a link from another site.
- **GET requests never change anything.** Lax still sends the cookie on a link click, so a GET that approves, deletes or updates would be open to forgery.
- **Requests that change data check the `Origin` header** against the app's allowed origins (the same list as CORS in the [app setup area](01-app-setup-and-logging.md)), and are refused otherwise. The template's CSRF check in `src/core/security` does this for every state-changing request that carries a cookie.
- **The web app and the API are on the same site.** A site is the registrable domain; the port is ignored, and subdomains count as the same site (MDN). So:
  - `localhost:5173` and `localhost:3000` are the same site, and local development needs nothing different;
  - `app.metayb.com` and `api.metayb.com` are the same site;
  - `app.client.com` and `api.metayb.com` are different sites;
  - **Azure default domains are separate sites per app.** `azurewebsites.net` and `azurestaticapps.net` are on the Public Suffix List, so `myapp.azurewebsites.net` and `myapi.azurewebsites.net` are different sites.
- **Where an environment puts the web app and API on different sites** (usually QA or dev), the cookie needs `SameSite=None`, which removes Lax's protection. That environment also needs a CSRF token on requests that change data, or a shared domain for both. Production uses the same site.

**Behind a proxy with sessions:** better-auth reads the forwarded IP header by default, so configure its trusted proxies too.

## With the project's own login: OTP, email and password

The identity provider handles password guessing for single sign-on users. A project that signs users in itself takes that job on, and adds these rules.

**After sign-in:** tokens kept in memory are lost on a page reload, which would mean a new OTP or password every time. So an own login keeps the user signed in with **a session in an HttpOnly cookie** (see the sessions section below), or with a short-lived access token in memory plus a refresh token in an HttpOnly cookie that rotates and can be revoked. Never a long-lived token in the browser.

**One-time codes (mobile or email OTP):**

- **Generated with a cryptographic random source,** at least 6 digits.
- **Expire within 10 minutes** (NIST SP 800-63B for codes sent to a phone or email); 5 minutes is the recommended default.
- **Work once,** for one purpose (sign-in, reset, verify a number) and one account or phone number; a new code ends the old one.
- **Stored hashed,** like any token that is only compared, and compared in constant time.
- **A code is dead after 5 wrong tries;** the user requests a new one.
- **Sending is limited** per phone number or email address and per IP (for example 1 a minute and 5 an hour), so the app can't be used to flood someone's phone or run up the SMS bill.
- **The same response** whether or not the account or number exists.
- **Sent through `src/core/http`** to the SMS or email provider; the provider's credentials come from `src/core/config`. Locally and in tests, a fake sender records the code instead of sending it.
- **SMS codes are the weakest factor** (SIM swap, interception). Sensitive actions, such as changing the phone number or an admin role, need a second check.

**Passwords and every own login:**

- **Failed attempts are counted per account,** not only per IP. The global rate limit and better-auth both limit per IP only, so add a per-account counter.
- **The login, OTP and reset routes get a stricter rate limit** through their route option in the route table.
- **Lockout grows with each failure** instead of being a hard lock, and password reset still works while an account is locked. This stops attackers from locking real users out.
- **Reset links** work once and expire within an hour. Other sessions end after a reset, and the user is notified.
- **Login responses are the same** whether or not the account exists.

## Random values and hashing

Applies to anything the app generates or stores itself: reset tokens, OTPs, invite codes, API keys, session IDs and passwords.

- **Generate security values with a cryptographic random source:** Node's `crypto` module (`randomBytes`, `randomUUID`) or, in the browser, `crypto.getRandomValues()`. Never `Math.random()`: MDN says it *"does not provide cryptographically secure random numbers. Do not use them for anything related to security."*
- **Hash passwords with a slow password hash,** in OWASP's order: Argon2id, then scrypt, then bcrypt for legacy systems. Node has `crypto.scrypt` built in, and current versions also list `crypto.argon2`. Login libraries such as better-auth already do this. Hashing lives in `src/core/auth`.
- **Never use MD5, SHA-1 or plain SHA-256 for passwords.** OWASP: *"Fast hashing algorithms such as SHA-256 are not suitable for password storage."*
- **Store tokens hashed** where they're only compared, such as reset tokens and API keys, so a database leak doesn't hand them out.

## Behind a proxy

- Tell the app how many proxies sit in front of it: Express's `trust proxy` is set to a hop count, never `true`, through `src/core/config`. Otherwise anyone can fake their IP address, and per-IP limits, including the global rate limit, stop working.
- Attempt counters need a shared store when the app runs on more than one instance. (The global per-IP rate limit is kept in memory per instance.)

## What the project decides

- Which sign-in method or methods (single sign-on with which identity provider, mobile or email OTP, email and password), written as one `AuthClient` adapter in `apps/web` and, for an own login, its routes and verifier in `apps/api`.
- Whether to use sessions instead of bearer tokens, and if so, meeting every rule in that section.
- Whether roles come from the token or from the project's own database.
- Which actions count as sensitive and need re-authentication.
- Who may impersonate.
- Which SMS or email provider sends codes, after `vet-dependency` and the pod lead's approval.

## Checklist

Every app meets these, whichever login it uses. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly audit.

**Must**

- [ ] Only access tokens issued for your API are accepted, and their signature, issuer, audience and expiry are validated.
- [ ] The accepted token algorithm is pinned, and `none` is never accepted.
- [ ] No tokens are written to `localStorage` or `sessionStorage`.
- [ ] Identity comes only from the verified token or session, never from request input.
- [ ] Tokens, codes and IDs used for security come from a cryptographic random source, and passwords use a slow password hash.
- [ ] GET requests never change data.
- [ ] Roles come from the database, or from tokens short-lived enough that a role change takes effect quickly.
- [ ] There's no master password. Impersonation is personal, time-limited and recorded.
- [ ] Password and OTP logins count failures per account, and lockout can't be used to block real users.
- [ ] Single sign-on uses the authorization code flow with PKCE, never the implicit flow.
- [ ] Only `AuthClient` adapters talk to the sign-in method; the local-only adapter can't run in a production build.

**Must, if the project has its own OTP login**

- [ ] Codes come from a cryptographic random source, have at least 6 digits, expire within 10 minutes, work once and are stored hashed.
- [ ] A code is dead after 5 wrong tries, and sending is limited per phone number or email address and per IP.
- [ ] Responses are the same whether or not the account or number exists.
- [ ] The user stays signed in through an HttpOnly cookie, never a long-lived token in the browser.
- [ ] `trust proxy` is a hop count, never `true`.

**Must, if the project uses sessions**

- [ ] The session lives in an HttpOnly, Secure cookie with `SameSite=Lax` (never `None` outside a documented dev/QA setup).
- [ ] Requests that change data check the `Origin` header.
- [ ] Production serves the web app and API from the same site; any environment that doesn't also uses a CSRF token.
- [ ] Login issues a new session ID.
- [ ] Sessions have an idle timeout and a maximum lifetime, and end on the server at logout.

**Foundation**

- [ ] Token verification, sessions and hashing live only in `src/core/auth`; no token, session or hashing library is imported anywhere else.

## Checks and tests

- **App-level tests** in `apps/api/test/app/`, `[app][auth]`: missing, malformed, expired, forged and foreign tokens are refused with 401. An ID token must be refused too: its audience is the web app, not the API.
- **Per-operation tests** for login routes the project adds, tagged `[<feature>.<action>][abuse]` and `[<feature>.<action>][limits]`: repeated failed logins are slowed down, and responses are the same whether or not the account exists. With sessions or a password login, also: logout really ends the session, an expired or idle session is refused, and a reset link works only once.
- **The template's lint rules and `.metayb/checks/`:**
  - token, session and hashing libraries are imported only in `src/core/auth`;
  - no tokens written to `localStorage` or `sessionStorage` (front-end rules in `apps/web`);
  - `trust proxy` is never `true`;
  - no `Math.random()`, MD5 or SHA-1 in security code.
- **Reviewed by `pre-pr-review`** (security section): no identity read from the request, no route that changes data registered as a GET, no master-password pattern, and every rule of the hand-rolled session option when a project uses it.
