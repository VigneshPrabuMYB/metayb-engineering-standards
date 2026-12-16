# Security guidance

Merged from the MYB Secure Development Toolkit (PLAN R17). Where it differs from the rest of the standards, the standards win: `AGENTS.md`, `AUTHORIZATION.md`, `API-DESIGN.md`, `LOGGING-AND-PII.md` and the PLAN revisions.

In a project these files are copied to `.metayb/security/`. Do not edit them there; changes come from the standards.

- [principles.md](principles.md): the 11 principles every rule comes from.
- `areas/`: one page per thing a developer does (below). Each has the recommended setup, the company defaults, what the project decides, a checklist in two tiers (**Must** and **Foundation**), and how it is checked.
- [checkmarx-coverage.md](checkmarx-coverage.md): the Checkmarx queries that matter for this stack, and what in the template catches each.

Library choices on these pages are defaults, never requirements (R14). The checklists hold whatever library a project picks.

## Areas

| # | Area | Covers | Principles |
|---|---|---|---|
| 01 | [App setup and logging](areas/01-app-setup-and-logging.md) | Security headers, CORS, error handler, body limit, rate limit; safe logging and security events | 4, 8, 11 |
| 02 | [Login and sessions](areas/02-login-and-sessions.md) | Login, SSO, tokens, sessions, password reset, impersonation instead of master passwords | 3, 7, 8, 11 |
| 03 | [Who may call an endpoint](areas/03-who-may-call-an-endpoint.md) | Public and protected routes, actions and policies, role management | 1, 10 |
| 04 | [Reading and writing records](areas/04-reading-and-writing-records.md) | Ownership and tenant scope, shaping responses | 2, 6 |
| 05 | [Handling input](areas/05-handling-input.md) | Validation, queries, redirects, mass assignment | 5 |
| 06 | [Front-end work](areas/06-front-end-work.md) | Showing user content safely, where tokens are kept, rules that exist only in the UI | 5, 7, 10 |
| 07 | [Files](areas/07-files.md) | Uploads, downloads, spreadsheet imports | 2, 5, 8 |
| 08 | [Calling external services](areas/08-calling-external-services.md) | Outbound calls, vendor data, trusting responses | 4, 5, 7, 8, 11 |
| 09 | [Jobs and machine callers](areas/09-jobs-and-machine-callers.md) | Scheduled jobs, webhooks, device agents: callers with no user | 1, 2, 3, 5, 6, 8 |
| 10 | [Sending data out](areas/10-sending-data-out.md) | Emails, exports, reports | 2, 5, 6, 8, 11 |
| 11 | [Secrets and environment settings](areas/11-secrets-and-environment-settings.md) | Environment variables, the config module, build output | 7, 11 |
| 12 | [Adding a dependency](areas/12-adding-a-dependency.md) | Vetting, waiting period, install scripts, pinning, licences | 9 |
| 13 | [Business rules](areas/13-business-rules.md) | Prices, workflow steps, admin actions and limits enforced on the server | 10, 2, 8 |

## Who uses what

| Command | Reads |
|---|---|
| `write-api-spec` | The areas the feature touches, for its security self-check |
| `pre-pr-review` (security section) | The areas the change touches, the coverage rows for them, security ADRs, the false-positive log |
| `security-audit` (weekly) | All areas that apply to the project; writes `docs/security/audits/YYYY-MM-DD.md` |
| `vet-dependency` | Area 12 and `.metayb/dependency-policy.yml` |

## Accepted risks and false positives

- **Accepted risk** (the finding is right, the project can't act on it now): a security ADR in `docs/adr/` with `type: security` in its frontmatter, approved by the pod lead and a standards-group member. The reviewers list it and don't report it again.
- **False positive** (the finding is wrong): one line appended to `docs/security/false-positives.md`, written by the AI tool when the developer says a finding is wrong. Format:

  ```markdown
  # False positives

  | Date | Command | Area · item | Where | What was claimed | Developer's reason |
  |---|---|---|---|---|---|
  | 2026-12-08 | pre-pr-review | 03 · every route declares an action | apps/api/src/modules/reports/reports.routes.ts:12 | No action on GET /v1/reports | Route is public with a reason |
  ```

  A reason is optional (`not given`); never press for one. Append only; never edit or remove earlier lines. Every line silences a pattern for the reviewers, so the weekly audit lists new ones.

When a **check** blocks (a locked lint rule, a ZAP finding, a licence or package), the false positive or accepted risk is an exception in `.metayb/exceptions.yml`, cited where the check runs (the standards' `governance/exceptions.md`). The log above is only for the AI reviewers' findings, which block nothing.
