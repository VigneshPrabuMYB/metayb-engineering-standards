# Front-end work

Principles: [5](../principles.md#5-validate-all-input-at-the-boundary) validate all input at the boundary, [7](../principles.md#7-secrets-stay-server-side) secrets stay server-side, [10](../principles.md#10-the-server-is-the-authority) the server is the authority.

This page is for anyone writing React code in `apps/web` (Vite + React + TypeScript): showing content, building links, keeping state, and deciding what the interface shows.

## Major changes from current practice

- **The interface restricts nothing on its own.** Hiding a page, menu or button is for display only. Every restriction also exists in `apps/api`, as a policy row checked by core (see [who may call an endpoint](03-who-may-call-an-endpoint.md) and `AUTHORIZATION.md`).
- **Tokens are kept in memory only, never in `localStorage` or `sessionStorage`** (see [login and sessions](02-login-and-sessions.md)).
- **No secrets in front-end environment variables.** Vite's docs say variables prefixed `VITE_` *"will be exposed in client-side source code"* and *"should not contain sensitive information such as API keys."* The same applies to any framework's public prefix, such as Next.js's `NEXT_PUBLIC_`.

## Recommended setup

These are recommendations. The project team decides.

**The API is the authority**
- **The interface never decides who someone is or what they may do.** It shows what the API allows, and the API checks every call: login, then the policy row, then the data owner.
- **Everything in the front-end build is public.** Anyone who opens the app can read the JavaScript bundle.

**Tokens and sign-in**
- **Keep tokens in memory only.** Never write them to `localStorage` or `sessionStorage`, where any script on the page can read them.
- **The template ships no sign-in method** (decided 2026-12-14): projects sign in with single sign-on, their own OTP or password login, or both. The project writes one adapter for the `AuthClient` interface in `apps/web/src/core/auth` and returns it from `apps/web/src/sign-in.ts`; the rules are on the [login page](02-login-and-sessions.md). Many OIDC client libraries keep tokens in `sessionStorage` by default, so set the library to an in-memory store.
- **The API is called only through `createApiClient`** (`apps/web/src/core/api`): it adds the access token, never sends cookies (`credentials: 'omit'`), and checks every response against its Zod schema before a page uses it.

**Data from the API**
- **Validate every response from the API or any outside API with its Zod contract** before using it. See the strict-contract rules on the [input page](05-handling-input.md).

**Showing user content**
- **Show user content through React's normal rendering.** React escapes it automatically, so injected markup appears as text instead of running.
- **Pass only sanitised HTML to `dangerouslySetInnerHTML`.** React's docs say it *"should be used with extreme caution!"*, because untrusted HTML risks XSS. Run rich text through **DOMPurify** first: `DOMPurify.sanitize(html)`. It's the standard sanitiser and works in all modern browsers.
- **Sanitise rich text when it's displayed, and in most apps when it's saved too.**
  - Sanitising on display protects every screen, including data saved before the rule existed.
  - Sanitising on save also protects anything else that reads the stored text, such as emails, exports and PDFs.
  - Some apps must keep stored content exactly as written, such as document templates. Those sanitise on display only.

**Links**
- **User-supplied links allow `http:` and `https:` only.** A `javascript:` link runs code when clicked, and React's docs don't promise to block it. Validate links with Zod, as on the [input page](05-handling-input.md).
- **Links with `target="_blank"` also get `rel="noopener noreferrer"`.** Modern browsers already apply `noopener` (MDN), but Checkmarx still reports the missing attribute (`Unsafe_Use_Of_Target_blank`), and adding it costs nothing.

**Build output**
- **No public source maps in production.** Vite's `build.sourcemap` is `false` by default. Keep that default; turning it on publishes your source code.

## What the project decides

- Which sign-in method and library `apps/web` uses (its `AuthClient` adapter), as long as tokens stay in memory.
- Whether it needs rich text, and which HTML tags and attributes it allows.
- Whether rich text is sanitised on save as well as on display.
- Which kinds of link users may add.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] User content is rendered as text, or as HTML only after sanitising.
- [ ] User-supplied links are limited to `http` and `https`.
- [ ] Every restriction in the interface also exists in the API.
- [ ] Tokens are kept in memory, never in browser storage.
- [ ] No secrets in `VITE_` variables, or anywhere in the bundle.
- [ ] No source maps are served in production.

## Checks and tests

- **Lint (the template's front-end rules for `apps/web`):**
  - `dangerouslySetInnerHTML` only with sanitised input (a `*.sanitize(...)` call);
  - no tokens written to `localStorage` or `sessionStorage` (keys or values named like tokens);
  - no `VITE_` or `NEXT_PUBLIC_` variable named like a secret;
  - `rel` on links with `target="_blank"`;
  - `import.meta.env` read only in `apps/web/src/core/config`; `fetch` and HTTP libraries only in `apps/web/src/core/api` (and sign-in adapters in `core/auth`);
  - features import the web core only from `apps/web/src/core/index.ts` (lint and dependency-cruiser).
- **Gitleaks** in each developer's `pre-commit` catches secret values committed anywhere, including `.env.example` files.
- **Reviewed by `pre-pr-review`** (security section): other browser-storage writes the lint rule can't name, source-map settings, and the list of allowed HTML tags.
- **Tests:** the API's `[<feature>.<action>][roles]` and `[<feature>.<action>][data-owner]` tests call the API directly, so they prove the server refuses what the interface hides. `[app][auth]` proves every non-public route needs a login.
