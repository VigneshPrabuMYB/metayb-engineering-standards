# sensitive-paths.md · Paths that need a standards-group review

**For DevOps**, who own each project's GitHub settings, CODEOWNERS and branch protection (decided 2026-12-09). The standards decide *what* needs the extra review; DevOps decide *how* GitHub enforces it. This repo ships no CODEOWNERS file in the template.

## The rule (PLAN R11)

Changes to these paths need **1 pod lead + 1 standards-group member**:

| Path in a project | What it is |
|---|---|
| `src/core/**` | Auth, security defaults, config, db, errors, HTTP, logging, validation |
| `.metayb.yml` | Standards version, tier, ticket pattern, commands |
| `.metayb/**` | Assembled checks and AI kit; the exceptions register `.metayb/exceptions.yml`; `managed.json` |
| `lefthook.yml`, `eslint.config.mjs`, `.dependency-cruiser.cjs`, `commitlint.config.js`, `vitest.config.ts`, `.prettierrc`, `.prettierignore`, `.gitattributes` | Guardrail and format configs |
| `.claude/**`, `.cursor/**`, `.codex/**`, `.agents/**`, `AGENTS.md`, `CLAUDE.md`, `REVIEW.md` | AI-tool settings and rules |
| `zap/**` | Local ZAP scan rules |

## Fact DevOps may need

GitHub's CODEOWNERS accepts approval from **any one** listed owner. Listing a pod-lead team and the standards group on the same path therefore does **not** require both. Whatever enforcement DevOps choose, it has to require both roles for the paths above.
