# structure.md · Project layout

Every node-nestjs project has this shape. The **standard fixes where each concern lives**; the project writes its own code in each folder.

```
<project>/
├── APPLICATION.md            living API spec (guidelines/APPLICATION-MD.md)
├── REVIEW.md                 what failure looks like here (guidelines/REVIEW.md)
├── AGENTS.md  CLAUDE.md  .cursor/rules/  .metayb/ai-kit/   AI tool rules + commands
├── .metayb.yml               project file (metayb-yml.md)
├── env.example               every env variable, safe example values
├── docker-compose.yml        app + PostgreSQL + fake login service (local/test)
├── prisma/
│   ├── schema.prisma         tables + DB constraints
│   └── migrations/           one migration per schema change
├── src/
│   ├── main.ts               bootstrap: applies core/security once
│   ├── app.module.ts
│   ├── core/                 the ONLY place each concern lives
│   │   ├── index.ts          public entry: features import core only from here
│   │   ├── auth/             auth interface + OIDC/JWT verifier, guards, authorize()
│   │   ├── security/         headers, cookies, CORS, CSRF, rate + request limits
│   │   ├── config/           the only code that reads env; validated at startup
│   │   ├── logging/          the one logger + redaction
│   │   ├── errors/           typed errors + the one global handler
│   │   ├── db/               Prisma client, transactions, parameterised helpers
│   │   ├── http/             outbound client: timeouts, retries, URL allowlist
│   │   └── validation/       input schemas, unknown fields rejected
│   ├── modules/
│   │   └── <feature>/        created by the generator
│   └── shared/               pure helpers only
├── test/                     cross-feature and app-level tests (e2e setup, fixtures)
└── reports/                  git-ignored: coverage, zap, review
```

## A feature module

The generator creates every module with the same parts:

```
src/modules/notes/
├── notes.module.ts
├── notes.controller.ts       routes only: validate → call service → map response
├── notes.service.ts          business rules; calls authorize(); no DB client
├── notes.repository.ts       all DB access for this feature; ownership filters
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

**Banned outside `src/core/`:** JWT, hashing and session libraries; `process.env`; HTTP clients (`fetch`, `axios`, …); the Prisma client and database drivers; setting headers, CORS or cookies.

Checked by ESLint (`no-restricted-imports`, `no-restricted-syntax`) and dependency-cruiser (`npm run lint`, `npm run arch`).

## Layer responsibilities

| Layer | Does | Never |
|---|---|---|
| Controller | Route, validation DTO, call one service method, map to response DTO | Business rules, DB access, try/catch for flow |
| Service | Business rules, `authorize()`, transactions via core/db | Read raw request, call DB client directly |
| Repository | Queries with ownership + soft-delete filters | Business rules, HTTP |
