# Dependency checks (express-react)

Run by `npm run verify` before every PR. The scripts live in `guardrails/checks/` and are copied into each project as `.metayb/checks/`.

| Check | Script | Fails when |
|---|---|---|
| Pinned versions | `check:pinned` | A dependency in the root or any workspace `package.json` (`apps/*`) uses a range (`^`, `~`, `*`, `latest`, `1.x`, a Git URL), or no lockfile is committed |
| Audit | `check:audit` | `npm audit` reports a **high or critical** vulnerability, or the audit cannot run (no network counts as a failure, not a pass) |
| Licences | `check:licences` | A **production** dependency (the tree under `dependencies`, resolved from `package-lock.json` like Node does) has a licence not on `.metayb/licences.yml`, or none, and no entry in `.metayb/licence-exceptions.yml` |
| Dependency policy | `check:deps-policy` | A package on the banned list or below a floor in `.metayb/dependency-policy.yml`, anywhere in the installed tree; or a direct dependency named like a Node built-in. Exceptions with a reason in `.metayb/dependency-exceptions.yml`. A policy vetted more than 90 days ago gives a warning |
| TLS settings | `check:tls` | `NODE_TLS_REJECT_UNAUTHORIZED=0` or `strict-ssl=false` in a tracked `package.json`, `.npmrc`, env example, Docker or YAML file |

## Licence policy (decided 2026-12-09)

- **Allow-list**, from `guardrails/dependencies/licences.yml`: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0, Unlicense, BlueOak-1.0.0, CC-BY-4.0, Python-2.0.
- **Production dependencies only.** Dev tools (compilers, linters, the Prisma CLI) are not shipped, so their licences do not bind client deliverables.
- SPDX expressions: `A OR B` passes if either is allowed; `A AND B` needs both; `A WITH exception` is judged on `A`.
- **Exceptions:** a `licence:<package>` entry in `.metayb/exceptions.yml` with `licence` exactly as declared, approved by a pod lead and a standards-group member, at most 90 days (`governance/exceptions.md`). It stops matching when the package changes its licence. Banned or below-floor packages: a `package:<name>` entry.

## Adding a dependency

1. Run the `vet-dependency` command on it (security area 12).
2. Ask the pod lead (AGENTS.md rule 6).
3. `npm install --save-exact <package> -w apps/api` (or `-D` for a dev tool; root-level tools without `-w`). Versions younger than 15 days are not installed (`.npmrc`). If npm reports an install script not covered by `allowScripts`, the pod lead decides; approve it with `npm approve-scripts <package>` (pinned to the version, so each upgrade is approved again).
4. `npm run verify` and fix what `check:audit`, `check:licences` or `check:deps-policy` reports.
