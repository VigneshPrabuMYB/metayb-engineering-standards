# Service name

One line on what this service does and who uses it.

Built from the Metayb `express-react` template. The rules for people and AI tools are in [`AGENTS.md`](AGENTS.md); the API spec is [`APPLICATION.md`](APPLICATION.md).

## Requirements

- Node.js 24.9 or later (LTS), npm 11.10 or later
- Docker (PostgreSQL and the fake login service for local work and `npm run verify`)
- Gitleaks 8.20 or later (8.19.x finds nothing in staged changes), for the `pre-commit` secret scan: `winget install Gitleaks.Gitleaks` (Windows) or `brew install gitleaks` (macOS). Commits fail without it.

`npm ci` also installs the Git hooks (Lefthook). Before the first push, the pod lead sets `ticket_pattern` in `.metayb.yml`; branch names are checked against it.

`.npmrc` makes npm wait 15 days before installing a newly published version. A security fix that cannot wait: see the comment in `.npmrc`.

## Start

```
npm ci
cp apps/api/env.example apps/api/.env   # local values only; never commit .env
docker compose up -d                    # PostgreSQL + fake OIDC issuer (localhost only)
npm run db:deploy -w apps/api           # create the tables; again after pulling new migrations
npm run dev:api                         # http://localhost:3000/v1/health
cp apps/web/env.example apps/web/.env.local
npm run dev:web                         # http://localhost:5173, sign in as a seeded test user
```

The web app signs in through one interface, `AuthClient`. The template ships only `localDevAuth` (seeded test users from the fake issuer; refused in a production build). Each project writes its own adapter, for single sign-on or its own OTP or password login, in `apps/web/src/sign-in.ts`, following security area 02.

Get a local token for a seeded user (`test-user-a`, `test-user-b`, `test-admin`):

```
curl -s -X POST localhost:4010/token -H 'content-type: application/json' -d '{"username":"test-user-a"}'
```

## Commands

Run them from the repository root; they run in every workspace (`apps/api` and `apps/web`).

| Command                          | Does                                                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run test:unit`              | Unit tests, no Docker (also run by `pre-push`)                                                                                                                                                               |
| `npm test`                       | All tests                                                                                                                                                                                                    |
| `npm run lint` / `npm run arch`  | Lint rules / architecture rules (also run by `pre-push`)                                                                                                                                                     |
| `npm run format`                 | Format every file with Prettier                                                                                                                                                                              |
| `npm run verify`                 | Everything, before every PR: types, lint, architecture, formatting, all tests with coverage ≥ 80%, no pending tests, pinned versions, audit, licences, dependency policy, TLS. Paste its summary into the PR |
| `npm run gen -- <api id>`        | Generate a module and its pending boundary tests from an approved `APPLICATION.md` entry (`--draft` for a draft entry)                                                                                       |
| `npm run scan`                   | Local ZAP scan before a PR, without and with login; fails on High or Medium findings. Needs Docker; reports in `reports/zap/`                                                                                |
| `npm run db:migrate -w apps/api` | Create and apply a migration (local)                                                                                                                                                                         |
| `npm run auth:dev`               | Fake OIDC issuer without Docker                                                                                                                                                                              |

## Layout

```
apps/api/
  src/
    core/        security, auth, config, db, errors, http, logging, routing, validation (owned by the standards group)
    modules/     one folder per feature: <feature>.feature.ts (routes + policy), service, repository, schemas, tests
    health/      the public health check
    shared/      pure helpers only
    app.ts       the list of features; main.ts starts the server
  test/
    app/         app-level boundary tests ([app][auth|limits|errors|abuse])
    smoke/       the whole request chain, end to end
    setup/       createTestApp(): the real app + the fake issuer; probe.ts: test-only features
  prisma/        schema and migrations
apps/web/
  src/
    core/        auth (AuthClient, useAuth), api (createApiClient), config (owned by the standards group)
    features/    one folder per feature: pages, components, tests
    sign-in.ts   the project's sign-in adapter choice
    app.tsx      wires sign-in and the API client; main.tsx starts React
test-auth/       fake OIDC issuer (local and tests only)
```

Features declare their routes as data with `route()` from `src/core`. Every route either names an action (`action: '<api id>'`, with a row in the feature's `policy`) or states why it is public (`public: '<reason>'`, also justified in `APPLICATION.md`). Core runs login, the policy check and input validation before the handler; the app refuses to start if a route breaks these rules (see `AUTHORIZATION.md` in the standards repo).
