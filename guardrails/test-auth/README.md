# Test auth (local and tests only)

A fake OIDC issuer. It signs real RS256 JWTs for three seeded users, so the app's real token verifier (`src/core/auth/token-verifier.ts`) runs unchanged in tests, local development and the ZAP scan. **It refuses to start when `NODE_ENV=production`.**

The build copies this folder into each template as `test-auth/` (the `*.test.mjs` files stay here). Do not edit the template copy; edit this folder and run `npm run build`.

## Seeded users

| Username | `oid` (the user ID the API uses) | `sub` | Roles |
|---|---|---|---|
| `test-user-a` | `00000000-0000-4000-8000-0000000000a1` | `sub-test-user-a` | `user` |
| `test-user-b` | `00000000-0000-4000-8000-0000000000b2` | `sub-test-user-b` | `user` |
| `test-admin` | `00000000-0000-4000-8000-0000000000ad` | `sub-test-admin` | `admin` |

Tokens carry both claims, with different values, as Microsoft Entra ID does (`sub` differs per app there). The API reads the user ID from `AUTH_USER_ID_CLAIM`, default `oid` (decided 2026-12-14).

`test-user-a` and `test-user-b` exist to test data ownership: B must never see A's records.

## Use

**In tests** (in-process, no Docker): `test/setup/test-app.ts` starts an issuer on a free port and points the app at it.

```ts
const t = await createTestApp();
await t.http().get('/v1/notes/123').set(t.auth('test-user-b')).expect(404);
// Bad tokens for auth tests:
t.auth('test-user-a', { ttlSeconds: -120 });      // expired
t.auth('test-user-a', { audience: 'other-api' }); // wrong audience
t.auth('test-user-a', { foreignKey: true });      // signed by an unknown key
```

**As a service** (local development, ZAP): `docker compose up -d test-auth` or `npm run auth:dev`, then:

```
POST http://localhost:4010/token   {"username": "test-user-a"}   ->  {"access_token": "...", "token_type": "Bearer", "expires_in": 900}
```

Settings (`server.cjs`): `PORT` (4010), `HOST` (127.0.0.1; 0.0.0.0 inside docker-compose), `ISSUER_URL` (must equal the app's `AUTH_ISSUER`), `AUDIENCE` (`metayb-api`, must equal `AUTH_AUDIENCE`).

## Endpoints

| Path | Returns |
|---|---|
| `GET /.well-known/openid-configuration` | Discovery document (issuer, `jwks_uri`, token endpoint) |
| `GET /jwks` | The public signing key |
| `POST /token` | A token for a seeded user: body `{"username": "<seeded user>"}`. For bad tokens use `tokenFor()` overrides in tests |

The signing key is created fresh at every start and never written to disk. There are no secrets in this folder.

## Tests

`node --test guardrails/test-auth/test/` (part of `npm test` in this repo).
