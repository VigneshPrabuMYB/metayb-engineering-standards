# Dependency checks (node-nestjs)

Run by `npm run verify` before every PR. The scripts live in `guardrails/checks/` and are copied into each project as `.metayb/checks/`.

| Check | Script | Fails when |
|---|---|---|
| Pinned versions | `check:pinned` | A dependency uses a range (`^`, `~`, `*`, `latest`, `1.x`, a Git URL), or no lockfile is committed |
| Audit | `check:audit` | `npm audit` reports a **high or critical** vulnerability, or the audit cannot run (no network counts as a failure, not a pass) |
| Licences | `check:licences` | A **production** dependency (the tree under `dependencies`, resolved from `package-lock.json` like Node does) has a licence not on `.metayb/licences.yml`, or none, and no entry in `.metayb/licence-exceptions.yml` |

## Licence policy (decided 2026-12-09)

- **Allow-list**, from `guardrails/dependencies/licences.yml`: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0, Unlicense, BlueOak-1.0.0, CC-BY-4.0, Python-2.0.
- **Production dependencies only.** Dev tools (compilers, linters, the Prisma CLI) are not shipped, so their licences do not bind client deliverables.
- SPDX expressions: `A OR B` passes if either is allowed; `A AND B` needs both; `A WITH exception` is judged on `A`.
- **Exceptions:** the project adds `package`, `licence` (exactly as declared) and `reason` to `.metayb/licence-exceptions.yml`; the pod lead approves the PR. An exception stops matching when the package changes its licence.

## Adding a dependency

1. Ask the pod lead (AGENTS.md rule 6).
2. `npm install --save-exact <package>` (or `-D` for a dev tool).
3. `npm run verify` and fix what `check:audit` or `check:licences` reports.
