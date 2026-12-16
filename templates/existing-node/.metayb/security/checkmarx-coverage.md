# Checkmarx SAST coverage map

**End goal:** no SAST finding at the Checkmarx gate is new to the project. Every query relevant to the stack is caught earlier: by a safe default in `apps/api/src/core`, by a fixed check on the developer's machine (lint, tests, `.metayb/checks/`, Gitleaks), or by `pre-pr-review`'s judgement. Over time, queries move from judgement to fixed checks wherever a check can decide.

**Layers:**
- **Spec:** the `write-api-spec` command's security self-check, while a feature's `APPLICATION.md` entries are drafted.
- **Core:** the template's `apps/api/src/core` (auth, security, config, db, errors, http, logging, validation, routing). Routes are declared with `defineRoutes`; core runs rate limit → login (401) → policy (403) → strict Zod validation (400) → handler, and a route added any other way stops the app at startup.
- **Tests:** app-level boundary tests in `apps/api/test/app/` (`[app][auth|limits|errors|abuse]`) and per-operation boundary tests (`[<feature>.<action>][<tag>]`), run by `npm run verify`.
- **Local checks:** the template's lint and architecture rules (staged files in `pre-commit`, everything in `pre-push`); Gitleaks in each developer's `pre-commit`; the scripts in `.metayb/checks/` run by `npm run verify` (`check:audit`, `check:deps-policy`, `check:tls`, `check:pinned`, `check:licences`). DevOps may run `npm run verify` in their CI; this standard writes none. The AI commands aren't part of these checks.
- **ZAP:** the local scan, `npm run scan`, with and without login.
- **Reviewer:** `pre-pr-review` (security section) before every PR (optional in the lite tier), using this map as a reference: "which of these queries would Checkmarx flag in this change?" The weekly `security-audit` command checks the whole project the same way.
- **DevOps:** handled on DevOps's side, such as the front-end host or the edge.

A reviewer finding the developer says is wrong is logged in `docs/security/false-positives.md`. A finding that is right but can't be acted on is an accepted risk, recorded as a security ADR in `docs/adr/` (`type: security`).

**Source:** Checkmarx's v9.6.4 "All Vulnerability Queries" list, plus later renames and additions (the MYB Secure Development Toolkit's research R-001). Checkmarx One runs SAST 9.8.0 (research R-003). This list is the stack-relevant subset, not every query. Severities are Checkmarx defaults; from 9.7.1 several moved to Critical.

Checkmarx's JavaScript framework list names Express and React, the template's frameworks. Code in frameworks not on the list, such as Next.js or NestJS, is scanned as generic Node and TypeScript, so the reviewer matters more there.

Area numbers refer to the pages in [`areas/`](areas/).

## Critical and high

| Query | Severity (CWE) | Area | Caught by |
|---|---|---|---|
| SQL_Injection, Second_Order_SQL_Injection | Critical (89) | 5 | Lint (`sql.raw` with non-constants, string-built queries); database clients imported only in `core/db` and repositories (lint, dependency-cruiser); Reviewer (data flow) |
| MongoDB_NoSQL_Injection | Critical (89) | 5 | Reviewer |
| Command_Injection | Critical (77) | 5 | Lint (`eslint-plugin-security` `detect-child-process`); Reviewer |
| Code_Injection, Stored_Code_Injection | Critical (94) | 5 | Lint (`no-eval`, `no-implied-eval`, `no-new-func`); Reviewer |
| Stored_XSS | Critical (79) | 5, 6, 10 | Reviewer |
| Reflected_XSS | High (79) | 5, 6 | Reviewer |
| Client_DOM_XSS, Client_DOM_Stored_XSS | High (79) | 6 | Lint (`dangerouslySetInnerHTML` without a sanitiser, in `apps/web`); Reviewer |
| Client_DOM_Code_Injection | High (94) | 6 | Lint (`no-eval`, `no-new-func`); Reviewer |
| Prototype_Pollution | High (1321) | 5, 12 | Core: strict Zod schemas on every route's params, query and body (unknown keys → 400); Reviewer (code); `check:audit` and `check:deps-policy` (libraries) |
| Deserialization_of_Untrusted_Data | High (502) | 5 | Reviewer |
| Insecure_Direct_Object_References | High | 4 | Core: per-feature policy (`definePolicy`, grants `own`/`tenant`/`any`), repositories through `ScopedAccess`, not yours = 404; tests: `[app][abuse]`, per-operation `[<feature>.<action>][data-owner]` and `[roles]`; Reviewer |
| JWT_No_Signature_Verification | High (287) | 2 | Core: `core/auth` token verifier (signature checked against the issuer's keys) and its unit tests; token libraries imported only in `core/auth` (lint); Reviewer |
| JWT_Use_Of_None_Algorithm | Low, reviewed to High (287) | 2 | Core: the verifier's algorithm allow-list; a unit test rejects an unsigned (`alg: none`) token |
| SSRF | Medium; Checkmarx says treat as High (918) | 8 | Core: outbound calls only through `core/http` (HTTP clients banned elsewhere by lint), which calls only the hosts in its allow-list setting; Reviewer |

## Medium

| Query | Severity (CWE) | Area | Caught by |
|---|---|---|---|
| Absolute_Path_Traversal, Relative_Path_Traversal, Stored_Path_Traversal | Medium (36, 23, 22) | 7 | Reviewer |
| Unsafe_Object_Binding (mass assignment) | Medium (915) | 5 | Core: strict Zod schemas reject unknown and read-only fields (400); tests: `[<feature>.<action>][inputs]`, and `[data-owner]` (a body with `ownerId` is rejected); Reviewer |
| CSRF | Medium (352) | 2 | Template default: bearer tokens, not session cookies; Reviewer (cookie sessions, data-changing routes registered as GET) |
| Excessive_Data_Exposure | Medium (201) | 4, 10 | Tests: per-operation `[<feature>.<action>][response]` against the entry's **Response**; Reviewer |
| JWT_Lack_Of_Expiration_Time, JWT_No_Expiration_Time_Validation | Medium (613) | 2 | Core: the verifier requires `exp` and checks it; Reviewer |
| ReDoS_From_Regex_Injection, Client_ReDoS_* | Medium (400) | 5 | Lint (`eslint-plugin-regexp`; `eslint-plugin-security` `detect-non-literal-regexp`); Reviewer |
| SSL_Verification_Bypass | Medium (599) | 8 | Lint (`rejectUnauthorized: false` in code); `check:tls` in `npm run verify` (`NODE_TLS_REJECT_UNAUTHORIZED=0` and `strict-ssl=false` in `package.json` scripts, `.npmrc`, env examples, Docker and YAML files) |
| HTTP_Response_Splitting | Medium (113) | 5, 10 | Reviewer |
| Client_Potential_XSS | Medium (79) | 6 | Reviewer |
| Client_HTML5_Store_Sensitive_data_In_Web_Storage | Medium (312) | 2, 6 | Lint (token-like keys and values in `localStorage` and `sessionStorage`); Reviewer (other data) |
| JWT_Use_Of_Hardcoded_Secret | Medium (798) | 11 | Gitleaks (`pre-commit`); the AI `block-secrets` guard |
| JWT_Sensitive_Information_Exposure | Medium (201) | 2 | Reviewer |
| Missing_HSTS_Header | Medium (346) | 1 | Core: `core/security` headers; ZAP (security headers); Reviewer (app); DevOps (edge) |
| Insecure_Value_of_the_SameSite_Cookie_Attribute_in_Code | Medium (1275) | 2 | Cookie settings only in `core/security`; ZAP (cookie flags); Reviewer |
| Unchecked_Input_for_Loop_Condition | — | 5, 8 | Reviewer |

## Low

| Query | Severity (CWE) | Area | Caught by |
|---|---|---|---|
| Open_Redirect, Client_DOM_Open_Redirect | Low (601) | 5 | Reviewer |
| Overly_Permissive_Cross_Origin_Resource_Sharing_Policy | Low (346) | 1 | Core: CORS only in `core/security`, from an allow-list setting (empty = none); Reviewer |
| Missing_CSP_Header, Permissive_Content_Security_Policy, Missing_Framing_Policy | Low (346) | 1 | Core: `core/security` headers; Lint (CSP switched off in helmet); ZAP (security headers); Reviewer (app); DevOps (front-end host) |
| Potential_Clickjacking_on_Legacy_Browsers | Low (693) | 1 | DevOps (front-end host) |
| Information_Exposure_Through_an_Error_Message | Low (209) | 1 | Core: `core/errors` returns a generic error with an `errorId`; test: `[app][errors]`; ZAP (stack traces); Reviewer |
| HttpOnly_Cookie_Flag_Not_Set | Low (614) | 2 | Cookie settings only in `core/security`; ZAP (cookie flags); Reviewer |
| Dangerous_File_Size_Upload | Low (434) | 7 | Lint (multer without limits, or mounted globally); Core: global body limit, test `[app][limits]` |
| Log_Forging | Low (117) | 1 | Core: `core/logging` writes structured JSON, one event per line; Reviewer |
| Use_Of_Hardcoded_Password | Low (259) | 11 | Gitleaks (`pre-commit`, partly); the AI `block-secrets` guard; Reviewer |
| Unsafe_Use_Of_Target_blank | Low (1022) | 6 | Lint (`target="_blank"` without `rel`) |

## Added in 9.7.1

| Query | Area | Caught by |
|---|---|---|
| Secret_Leak | 11 | Gitleaks (`pre-commit`); the AI `block-secrets` guard |
| Secret_Leak_in_* (logs, URLs, error messages, JWT) | 1, 11 | Core: `core/logging` redaction, `core/errors` generic errors; Reviewer |
| Privacy_Violation_in_*, PCI_Data_Exposure | 1, 6, 10 | Core: `core/logging` redaction; tests: `[<feature>.<action>][pii]` where the entry handles personal data; Reviewer |

## Summary

- **Fixed checks on the developer's machine** catch hard-coded secrets (Gitleaks in `pre-commit`), vulnerable and banned libraries (`check:audit`, `check:deps-policy`), TLS checking switched off in settings files (`check:tls`), and the pattern queries in the template's lint rules: string-built SQL and `sql.raw`, `eval` and `new Function`, shell commands (`detect-child-process`), unsafe or input-built regular expressions, unsanitised `dangerouslySetInnerHTML`, TLS checking switched off in code, tokens in web storage, CSP switched off, multer without limits, and `target="_blank"` without `rel`.
- **The core and the boundary tests** carry the access-control queries a lint rule can't see: IDOR (policy, `ScopedAccess`, `[data-owner]` and `[roles]` tests), mass assignment (strict schemas, `[inputs]` tests), excessive data exposure (`[response]` tests), JWT verification (`core/auth` unit tests) and error-message exposure (`[app][errors]`).
- **Candidates for fixed checks:** Mongoose `sanitizeFilter` switched on, and no data-changing route registered as GET. These need research into free static rules for JavaScript first.
- **Needs judgement for good:** SSRF beyond the host allow-list, business logic, and whether a response holds more than the reader needs. These stay with `pre-pr-review`, with the boundary tests as a second catch.
