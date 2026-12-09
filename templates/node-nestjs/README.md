# Service name

One line on what this service does and who uses it.

Built from the Metayb `node-nestjs` template. The rules for people and AI tools are in [`AGENTS.md`](AGENTS.md); the API spec is [`APPLICATION.md`](APPLICATION.md).

## Requirements

- Node.js 24.9 or later (LTS)
- Docker (PostgreSQL and the fake login service for local work and `npm run verify`)
- Gitleaks 8.19 or later, for the `pre-commit` secret scan: `winget install Gitleaks.Gitleaks` (Windows) or `brew install gitleaks` (macOS). Commits fail without it.

`npm ci` also installs the Git hooks (Lefthook). Before the first push, the pod lead sets `ticket_pattern` in `.metayb.yml`; branch names are checked against it.

## Start

```
npm ci
cp env.example .env          # local values only; never commit .env
docker compose up -d         # PostgreSQL + fake OIDC issuer (localhost only)
npm run build && npm start   # http://localhost:3000/v1/health
```

Get a local token for a seeded user (`test-user-a`, `test-user-b`, `test-admin`):

```
curl -s -X POST localhost:4010/token -H 'content-type: application/json' -d '{"username":"test-user-a"}'
```

## Commands

| Command                         | Does                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run test:unit`             | Unit tests, no Docker (also run by `pre-push`)                                                                                                                                       |
| `npm test`                      | All tests                                                                                                                                                                            |
| `npm run lint` / `npm run arch` | Lint rules / architecture rules (also run by `pre-push`)                                                                                                                             |
| `npm run format`                | Format every file with Prettier                                                                                                                                                      |
| `npm run verify`                | Everything, before every PR: types, lint, architecture, formatting, all tests with coverage ≥ 80%, no pending tests, pinned versions, audit, licences. Paste its summary into the PR |
| `npm run db:migrate`            | Create and apply a migration (local)                                                                                                                                                 |
| `npm run auth:dev`              | Fake OIDC issuer without Docker                                                                                                                                                      |

## Layout

```
src/
  core/        security, auth, config, db, errors, http, logging, validation (owned by the standards group)
  modules/     one folder per feature: controller, service, repository, policy, DTOs, tests
  shared/      pure helpers only
test/
  app/         app-level boundary tests ([app][auth|limits|errors|abuse])
  smoke/       the whole request chain, end to end
  setup/       createTestApp(): the real app + the fake issuer; probe.ts: test-only routes
test-auth/     fake OIDC issuer (local and tests only)
prisma/        schema and migrations
```

Every route needs login unless marked `@Public()`; every other route needs `@Action('<api id>')` and a policy row. The app refuses to start otherwise (see `docs/` in the standards repo, `AUTHORIZATION.md`).
