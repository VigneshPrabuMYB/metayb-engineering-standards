# API-DESIGN.md · REST conventions

Every Metayb API looks the same, so clients, testers and reviewers know what to expect.

## URLs

- Base path with a major version: `/v1/...`. A breaking change gets `/v2`; non-breaking changes stay on the same version.
- Resources are **plural nouns** in kebab-case: `/v1/notes`, `/v1/order-items`.
- IDs in the path: `/v1/notes/{id}`. IDs are UUIDs, never sequential integers (prevents enumeration).
- Nesting at most one level: `/v1/notes/{id}/comments`. Deeper relations use filters.
- Actions that are not CRUD use a verb sub-resource: `POST /v1/notes/{id}/archive`.
- No verbs in resource paths (`/getNotes` is wrong).

## Methods

| Method | Use | Success status |
|---|---|---|
| `GET` | Read; never changes data | 200 |
| `POST` | Create, or a non-CRUD action | 201 (create, with `Location`), 200/202 (action) |
| `PATCH` | Partial update | 200 |
| `PUT` | Full replace (only when really needed) | 200 |
| `DELETE` | Delete (soft delete by default) | 204 |

`GET`, `PUT` and `DELETE` must be idempotent. For `POST` operations that must not run twice (payments, orders), accept an `Idempotency-Key` header and say so in `APPLICATION.md`.

## Request and response bodies

- JSON only, `Content-Type: application/json`; other content types are rejected (except declared upload endpoints).
- Field names in `camelCase`. Dates in ISO 8601 UTC (`2026-12-08T10:15:00Z`).
- Unknown fields are rejected (400). Read-only fields (`id`, `createdAt`, owner) in a request are rejected.
- Responses return only the fields listed in the entry's **Response**; never internal IDs, owner IDs (unless specified), flags or secrets.
- Single resource: the object itself. Lists: an envelope.

```json
{
  "data": [ { "id": "…", "title": "…" } ],
  "page": { "limit": 20, "nextCursor": "eyJpZCI6…" }
}
```

## Pagination, filtering, sorting

- Every list endpoint is paginated. Default `limit` 20, maximum 100 (or as the entry says).
- Prefer **cursor** pagination (`?limit=20&cursor=…`); offset pagination only for small, bounded lists.
- Filters as query params with allowlisted names: `?status=active&createdAfter=2026-01-01T00:00:00Z`.
- Sorting with an allowlisted field: `?sort=createdAt` or `?sort=-createdAt` (descending).
- Unknown filter or sort fields → 400.

## Status codes

| Code | When |
|---|---|
| 200 / 201 / 202 / 204 | Success, as above |
| 400 | Invalid input (validation) |
| 401 | Not logged in, or token invalid/expired. Also any unknown route without a valid login |
| 403 | Logged in but role not allowed (when revealing existence is acceptable) |
| 404 | Not found **or not yours** (same response) |
| 409 | Conflict (duplicate, version mismatch) |
| 413 | Body too large |
| 415 | Unsupported content type |
| 422 | Valid input, but a business rule refuses it |
| 429 | Rate limited (with `Retry-After`) |
| 500 | Unexpected error (generic body + error ID) |
| 503 | Dependency unavailable |

## Error response shape

All errors use one shape, produced only by the global handler in `core/errors` (see `ERROR-HANDLING.md`):

```json
{
  "error": {
    "code": "not_found",
    "message": "The requested resource was not found.",
    "errorId": "e7b1c2d4-…",
    "details": [ { "field": "title", "issue": "too_long" } ]
  }
}
```

- `code`: stable, snake_case, listed in the entry's **Errors**.
- `message`: generic and safe; never exception text, SQL, paths or stack traces.
- `errorId`: matches the server log line, so support can trace it.
- `details`: only for validation errors; field names and issue codes, never the rejected value.

## Documentation

- Every endpoint appears in the generated OpenAPI spec, generated from the route table and its Zod schemas, never written by hand (the generator is built with the ZAP scan, R17 phase D).
- The OpenAPI spec and `APPLICATION.md` must agree; `pre-pr-review spec` reports drift.
