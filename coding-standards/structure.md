# structure.md · Project layout

Every node-nestjs project has this shape. The **standard fixes where each concern lives**; the project writes its own code in each folder, with **any library it chooses**. Libraries named below are the template's defaults, not requirements (`guidelines/STANDARDS.md`, "Rules, not libraries").

```
<project>/
├── APPLICATION.md            living API spec (guidelines/APPLICATION-MD.md)
├── REVIEW.md                 what failure looks like here (guidelines/REVIEW.md)
├── AGENTS.md  CLAUDE.md  .cursor/  .codex/  .agents/skills/  .metayb/ai-kit/   AI tool rules, commands, guards
├── .metayb.yml               project file (metayb-yml.md)
├── env.example               every env variable, safe example values
├── docker-compose.yml        app + PostgreSQL + fake login service (local/test)
├── prisma/                   template default ORM; another ORM keeps its schema + migrations where it expects them
│   ├── schema.prisma         tables + DB constraints
│   └── migrations/           one migration per schema change
├── src/
│   ├── main.ts               bootstrap: applies core/security once
│   ├── app.module.ts
│   ├── core/                 the ONLY place each concern lives
│   │   ├── index.ts          public entry: features import core only from here
│   │   ├── auth/             OIDC/JWT verifier, Actor, roles, guards, authorize(), definePolicy, ownerFilter
│   │   ├── security/         headers, cookies, CORS, CSRF, rate + request limits
│   │   ├── config/           the only code that reads env; validated at startup
│   │   ├── logging/          the one logger + redaction
│   │   ├── errors/           typed errors + the one global handler
│   │   ├── db/               the database client (default: Prisma), transactions, parameterised helpers
│   │   ├── http/             outbound client: timeouts, retries, URL allowlist
│   │   └── validation/       input schemas, unknown fields rejected
│   ├── modules/
│   │   └── <feature>/        created by the generator
│   └── shared/               pure helpers only
├── test/
│   ├── app/                  app-level boundary tests, [app][auth|limits|errors|abuse] (TDD.md)
│   ├── smoke/                end-to-end smoke test of the request chain (untagged)
│   └── setup/                createTestApp(), test-only probe routes, seeded-user tokens
└── reports/                  git-ignored: coverage, zap, review
```

## A feature module

The generator creates every module with the same parts:

```
src/modules/notes/
├── notes.module.ts
├── notes.policy.ts           action (API id) × role → grant own | tenant | any
├── notes.controller.ts       routes only: @Action(<id>) → validate → call service with Scope → map response
├── notes.service.ts          business rules; passes Scope on; no role or ID checks by hand; no DB client
├── notes.repository.ts       all DB access for this feature; every method takes Scope first
├── dto/
│   ├── create-note.dto.ts    input schemas (unknown fields rejected)
│   └── note.response.ts      output shape: only fields allowed by the entry
└── test/
    ├── notes.get.boundary.spec.ts      one file per API id, tagged tests
    └── notes.service.spec.ts           unit tests
```

## Dependency rules

| From | May import | May not import |
|---|---|---|
| `modules/<a>/` | `src/core/index.ts`, `src/shared/`, its own files | `src/core/<x>/` internals, `modules/<b>/`, banned libraries |
| `core/<x>/` | other `core/` folders via their index, `src/shared/`, allowed libraries | `modules/` |
| `shared/` | `shared/` only | `core/`, `modules/`, any I/O, config or logging |

**Banned outside `src/core/`, by concern:** JWT, session and password-hashing libraries; `process.env`; HTTP clients (`fetch`, `axios`, …); any ORM, query builder or database driver; setting headers, CORS or cookies. The lint rule lists every common package for each concern (e.g. `@prisma/client`, `typeorm`, `drizzle-orm`, `sequelize`, `knex`, `mongoose`, `pg`, `mysql2`), so a project that swaps a library inside `src/core/` does not have to change it. Inside `src/core/` any library may be used.

Checked by ESLint (`no-restricted-imports`, `no-restricted-syntax`) and dependency-cruiser (`npm run lint`, `npm run arch`).

## Layer responsibilities

| Layer | Does | Never |
|---|---|---|
| Policy | One row per API id: role → `own` / `tenant` / `any` | Logic, conditions, I/O |
| Controller | Route, `@Action(<id>)`, validation DTO, call one service method with the `Scope`, map to response DTO | Business rules, DB access, role checks, try/catch for flow |
| Service | Business rules, transactions via core/db; passes `Scope` to the repository; `authorize(actor, action, resource)` only for records loaded another way | Read raw request, call DB client directly, check roles or compare user IDs |
| Repository | Queries with `ownerFilter(scope)` + soft-delete filters; sets owner fields from `scope.actor` | Business rules, HTTP, unscoped queries on owned tables |
