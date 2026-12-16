# structure.md · Project layout

Every express-react project has this shape: npm workspaces, the API in `apps/api` (Express) and the web app in `apps/web` (Vite + React). The **standard fixes where each concern lives**; the project writes its own code in each folder, with **any library it chooses**. Libraries named below are the template's defaults, not requirements (`guidelines/STANDARDS.md`, "Rules, not libraries").

```
<project>/
├── APPLICATION.md            living spec: APIs, pages, jobs, data changes, integrations (guidelines/APPLICATION-MD.md)
├── REVIEW.md                 what failure looks like here (guidelines/REVIEW.md)
├── AGENTS.md  CLAUDE.md  .cursor/  .codex/  .agents/skills/  .metayb/ai-kit/   AI tool rules, commands, guards
├── .metayb.yml               project file (metayb-yml.md)
├── package.json              workspaces; root scripts run in every workspace (npm run verify, lint, test)
├── eslint.config.mjs         one lint config for every workspace
├── docker-compose.yml        PostgreSQL + fake login service (local/test)
├── test-auth/                fake OIDC issuer (local and tests only)
├── apps/
│   └── api/
│       ├── env.example       every env variable, safe example values
│       ├── prisma/           template default ORM; another ORM keeps its schema + migrations where it expects them
│       │   ├── schema.prisma tables + DB constraints
│       │   └── migrations/   one migration per schema change
│       ├── src/
│       │   ├── main.ts       starts the server, stops it cleanly
│       │   ├── app.ts        the list of features and machine callers; createApp(config)
│       │   ├── core/         the ONLY place each concern lives; managed by the standards (sync), except config/project.ts
│       │   │   ├── index.ts      public entry: everything outside core imports core only from here
│       │   │   ├── auth/         OIDC/JWT verifier, Actor, roles, authorize(), policies, ownerFilter, machine callers
│       │   │   ├── security/     headers, cookies, CORS, CSRF, rate + request limits
│       │   │   ├── config/       the only code that reads env; validated at startup
│       │   │   ├── logging/      the one logger + redaction + request log
│       │   │   ├── errors/       typed errors + the one error handler
│       │   │   ├── db/           the database client (default: Prisma), ScopedAccess
│       │   │   ├── http/         outbound client: timeouts, retries, URL allowlist
│       │   │   ├── routing/      defineFeature, route(), the route table and its startup checks
│       │   │   └── validation/   strict input schemas, unknown fields rejected
│       │   ├── health/       the public health check
│       │   ├── modules/
│       │   │   └── <feature>/    created by the generator
│       │   └── shared/       pure helpers only
│       └── test/
│           ├── app/          app-level boundary tests, [app][auth|limits|errors|abuse] (TDD.md)
│           ├── smoke/        end-to-end smoke test of the request chain (untagged)
│           └── setup/        createTestApp(), test-only probe features, seeded-user tokens
│   └── web/
│       ├── env.example       every VITE_ variable; all PUBLIC (built into the bundle), never secrets
│       ├── index.html  vite.config.ts  vitest.config.ts  .dependency-cruiser.cjs
│       └── src/
│           ├── main.tsx      starts React with loadWebConfig()
│           ├── app.tsx       wires the sign-in and the API client, lists the pages
│           ├── sign-in.ts    THE PROJECT'S SIGN-IN CHOICE: returns its AuthClient adapter
│           ├── core/         the web app's concerns, managed like the API's (config/project.ts is the project's); features import only core/index.ts
│           │   ├── index.ts      public entry
│           │   ├── auth/         AuthClient interface, AuthProvider/useAuth, localDevAuth (local/tests only)
│           │   ├── api/          createApiClient: token, no cookies, Zod-checked responses, ApiError
│           │   └── config/       the only code that reads import.meta.env
│           ├── features/
│           │   └── <feature>/    pages and components; tests in test/
│           └── test/         app-level component tests
└── reports/                  git-ignored: coverage, zap, review
```

## A feature module

Every module has the same parts. The template's `notes` module is the complete worked example. The generator (`npm run gen -- <id>`) creates the feature and schemas files of a new feature, and one boundary test file per operation with a pending, tagged test for each boundary in its entry; the service and repository are written in the Green step, following `notes`.

```
apps/api/src/modules/notes/
├── notes.feature.ts          defineFeature: name, policy rows (API id × role → own | tenant | any), routes; listed in src/app.ts
├── notes.schemas.ts          Zod schemas: params, query, body, headers (z.strictObject); the response view
├── notes.service.ts          business rules; passes Scope on; no role or ID checks by hand; no DB client
├── notes.repository.ts       all DB access for this feature; every method takes Scope first, through ScopedAccess
├── notes.cursor.ts           (notes only) the opaque list cursor
└── test/
    ├── notes.get.boundary.spec.ts      one file per API id, tagged tests (real app + PostgreSQL)
    └── notes.fixture.ts                shared set-up: fresh users per file, clean-up
```

The generator's code templates are in `generator/templates/` and belong to the project: a project that swaps a library edits them (PLAN R14).

A route in the table:

```ts
route({
  method: 'GET',
  path: '/notes/:id',                       // mounted under /v1
  action: 'notes.get',                      // or public: '<reason>', or caller: '<machine caller>' + action
  params: z.strictObject({ id: z.uuid() }), // also query, body, headers; strict = unknown fields → 400
  rateLimit: { limit: 5 },                  // optional, on top of the global limit
  handler: ({ params }, { scope }) => notes.get(scope, params.id),
});
```

Core runs, for every route: route rate limit → login (401) → policy (403) → validation (400) → handler. A handler returns the response body (200, or 201 for POST; nothing → 204) or throws a typed error from core.

## Dependency rules

| From | May import | May not import |
|---|---|---|
| `modules/<a>/` | `src/core/index.ts`, `src/shared/`, its own files, `zod` | `src/core/<x>/` internals, `modules/<b>/`, `express`, banned libraries |
| `health/`, `app.ts`, `main.ts` | `src/core/index.ts`, features | `src/core/<x>/` internals |
| `core/<x>/` | other `core/` folders, `src/shared/`, allowed libraries | `modules/`, `health/`, `app.ts` |
| `shared/` | `shared/` only | `core/`, `modules/`, any I/O, config or logging |

**Banned outside `src/core/`, by concern:** JWT, session and password-hashing libraries; `process.env`; HTTP clients (`fetch`, `axios`, …); any ORM, query builder or database driver; setting headers, CORS or cookies; `express` itself in features. The lint rule lists every common package for each concern (e.g. `@prisma/client`, `typeorm`, `drizzle-orm`, `sequelize`, `knex`, `mongoose`, `pg`, `mysql2`), so a project that swaps a library inside `src/core/` does not have to change it. Inside `src/core/` any library may be used.

Checked by ESLint (`no-restricted-imports`, `no-restricted-syntax`) and dependency-cruiser (`npm run lint`, `npm run arch`).

## Layer responsibilities

| Layer | Does | Never |
|---|---|---|
| Policy | One row per API id: role → `own` / `tenant` / `any` | Logic, conditions, I/O |
| Route (in the feature) | Method, path, `action` or `public` reason, Zod schemas, a one-line handler that calls one service method with the `Scope` | Business rules, DB access, role checks, `req`/`res`, try/catch for flow |
| Service | Business rules, transactions via core/db; passes `Scope` to the repository; `authorize(actor, action, resource)` only for records loaded another way | Read raw request, call DB client directly, check roles or compare user IDs |
| Repository | Queries with `ownerFilter(scope)` (through `ScopedAccess`) + soft-delete filters; sets owner fields from `scope.actor` | Business rules, HTTP, unscoped queries on owned tables |
