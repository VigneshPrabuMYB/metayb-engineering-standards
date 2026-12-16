# metayb-yml.md · The project file

Every project has `.metayb.yml` at its root. It records which standards version, stack and tier the project follows and how to run its local checks. People, the AI commands and the Lefthook hooks read it.

**It is not a CI contract.** This repo makes no CI decisions; DevOps may use the file or not.

```yaml
standards_version: 0.1.0    # release of metayb-engineering-standards the project's assembled files come from
stack: express-react        # template it was created from
tier: standard              # standard | lite. Set at creation by the pod lead + a standards-group member
ticket_pattern: TODO        # each project sets it, e.g. '[A-Z][A-Z0-9]+-[0-9]+'; pre-push fails until set
commands:
  install: npm ci
  lint: npm run lint        # ESLint: banned imports, no lint-disable, size/complexity, no skipped tests
  arch: npm run arch        # dependency-cruiser architecture rules
  test_unit: npm run test:unit  # unit tests, no Docker (pre-push)
  test: npm test            # all tests; needs docker compose up
  verify: npm run verify    # all tests + coverage >= 80%, dependency audit, licence check (before a PR)
  scan: npm run scan        # local ZAP scan, with and without login
spec_file: APPLICATION.md
```

| Key | Required | Used by |
|---|---|---|
| `standards_version` | yes | Upgrades: `npm run standards:sync -- <version>` (built in M3) refreshes the assembled files from that release and updates this value. See `governance/VERSIONING.md` |
| `standards_repo` | yes | Where the standards come from, e.g. `github:VigneshPrabuMYB/metayb-engineering-standards`. `npm run standards:sync -- <version>` runs that release's `sync`. |
| `stack` | yes | Commands and docs that differ per stack. `existing-node`: a project that got the standards with `metayb add`; `sync` updates it from the existing-project kit |
| `tier` | yes | `standard` or `lite` (see `guidelines/STANDARDS.md`). Lite: only `data-owner` and `inputs` required per operation; entries may be in the code PR; `pre-pr-review` and ZAP optional. A lite project moves to standard before its first client release |
| `ticket_pattern` | yes | Branch-name check in `pre-push`; commit footer |
| `project_owned` | no | Folders inside `apps/api/src/core/` or `apps/web/src/core/` the project took over to swap a library (R14), e.g. `- apps/api/src/core/db/`. `npm run standards:sync` skips them and lists what it skipped; they stop getting standards fixes. Never `core/security/`. The weekly security audit lists them |
| `commands.*` | yes | AI commands and hooks run these, so the same instructions work on every stack |
| `spec_file` | yes | AI commands find the spec here (every kind of work, not only APIs). Called `api_spec` in projects set up before 2026-12-16; commands still read the old name |

Changes to `.metayb.yml` need **1 pod lead + 1 standards-group member** (`governance/sensitive-paths.md`). AI tools may not edit it (protect-files guard).
