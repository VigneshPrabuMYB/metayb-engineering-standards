# ERROR-HANDLING.md · Errors

Errors are typed, handled in one place, and never leak internals. All error types and the one global handler live in `src/core/errors`.

## Rules

1. **Throw typed errors** from `src/core/errors`, never raw `Error`, strings or framework exceptions with custom text.
2. **One global handler** turns every error into the standard response (see `API-DESIGN.md`) and logs it once with an `errorId`.
3. **Never return internals:** no stack traces, exception messages, SQL, file paths, library names or server versions in any environment except local development.
4. **Never swallow errors.** An empty `catch`, or a `catch` that only logs and continues as if nothing happened, is not allowed. Either handle it meaningfully, or rethrow / wrap it.
5. **Don't catch what you can't handle.** Let it reach the global handler.

## Error types

| Type | Status | `code` | Use when |
|---|---|---|---|
| `ValidationError` | 400 | `invalid_request` | Input failed the schema |
| `UnauthenticatedError` | 401 | `unauthenticated` | No or invalid credentials |
| `ForbiddenError` | 403 | `forbidden` | Role not allowed (existence may be revealed) |
| `NotFoundError` | 404 | `not_found` | Not found **or not yours** |
| `ConflictError` | 409 | `conflict` | Duplicate or version mismatch |
| `BusinessRuleError` | 422 | entry-specific | Valid input refused by a rule |
| `RateLimitedError` | 429 | `rate_limited` | Limit exceeded |
| `DependencyError` | 503 | `dependency_unavailable` | Outbound service or DB unavailable |
| anything else | 500 | `internal_error` | Unexpected; generic message only |

Codes used by an API are listed in its `APPLICATION.md` entry.

## Throw or return?

- **Throw** for anything that ends the request with an error response.
- **Return** a result (e.g. `{ ok: false, reason }`) only for expected outcomes inside the domain that the caller decides about, such as "slot already taken, offer the next one".
- Never use exceptions for normal control flow.

## Not found vs not yours

When a caller asks for a record they are not allowed to see, throw `NotFoundError`, exactly as if it did not exist (the scoped repository query simply finds no row; see `AUTHORIZATION.md`). The response, and as far as reasonable the timing, must be identical. This prevents ID probing.

## Wrapping lower-level errors

```ts
try {
  return await this.notes.findOwned(scope, id);
} catch (err) {
  if (isUniqueViolation(err)) throw new ConflictError('note_title_taken', { cause: err });
  throw err; // unexpected: let the global handler log it with an errorId
}
```

- Keep the original error as `cause` so the log has the full story.
- The response only ever shows the typed error's safe message.

## Outbound and database errors

- Timeouts and connection failures become `DependencyError` (503) after the retries defined in `src/core/http` or `src/core/db`.
- Database constraint violations map to `ValidationError` or `ConflictError`, never leak constraint names to clients.

## Tests

Every entry's `errors` boundary is tested: correct status and `code`, generic message, `errorId` present, no internal detail in the body.
