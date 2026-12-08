# LOGGING-AND-PII.md · Logging and personal data

Logs help us operate and investigate. They must never become a leak. All logging goes through the one logger in `src/core/logging`, which redacts automatically; features never use `console.log` or another logger.

## Never log

- Passwords, password hashes, OTPs, PINs
- Tokens: access, refresh, ID, API keys, session IDs, `Authorization` and `Cookie` headers
- Secrets and connection strings
- Full request or response bodies
- Payment data (card numbers, CVV, bank details)
- Personal data beyond what is classified as loggable below

If in doubt, don't log it.

## Personal data (PII) classification

| Class | Examples | In logs | In responses |
|---|---|---|---|
| **Restricted** | Government IDs, health data, payment data, passwords, precise location | Never | Only if the entry says so, masked where possible |
| **Personal** | Name, email, phone, address, date of birth, IP address | Never in clear; masked (`j***@example.com`) or omitted | Only to the owner or roles listed in the entry |
| **Internal** | User ID (UUID), tenant ID, role | Allowed | Only if listed in the entry's Response |
| **Public** | Product names, public content | Allowed | Allowed |

Each `APPLICATION.md` entry that handles personal data has a `pii` boundary: which fields, how they are masked, and how long they are kept.

## What to log

| Event | Level | Fields |
|---|---|---|
| Request completed | `info` | method, route template (`/v1/notes/:id`, not the raw URL), status, duration, correlation ID, user ID |
| Validation rejected | `info` | route, error code, field names (never values) |
| Access denied / not yours | `warn` | route, user ID, resource type (never the probed ID values in bulk) |
| Login failed / locked out | `warn` | user ID or masked identifier, reason code, IP (masked) |
| Rate limited | `warn` | route, user ID or masked IP |
| Unexpected error | `error` | error ID, error type, stack trace (logs only, never responses), correlation ID |
| Outbound call failed | `warn`/`error` | service name, status, duration, attempt |
| Audited action | `info` (audit logger) | as defined in the entry's `audit` boundary |

## Levels

- `error`: something failed that needs attention.
- `warn`: unexpected but handled (denied, rate limited, retried).
- `info`: normal business events and request summaries.
- `debug`: local development only; disabled in production by config.

## Format

- Structured JSON, one event per line, UTC timestamps.
- Every line carries the **correlation ID** from the incoming request (or a new one), passed on to outbound calls in a header.
- Every error response's `errorId` appears in exactly one `error` log line.

## Redaction

`src/core/logging` masks known sensitive keys (e.g. `password`, `token`, `authorization`, `cookie`, `secret`, `email`, `phone`) at any depth before writing. Adding a new sensitive field means adding it to the redaction list, not masking by hand in a feature.

## Retention

Log retention follows the project's data policy. Personal data retention is stated per entry (`pii` boundary).
