# metayb-yml.md · The project file

Every project has `.metayb.yml` at its root. It records which standards version and stack the project follows and how to run its local checks. People, the AI commands and the Lefthook hooks read it.

**It is not a CI contract.** This repo makes no CI decisions; DevOps may use the file or not.

```yaml
standards: 0.1.0            # version of metayb-engineering-standards the project follows
stack: node-nestjs          # template it was created from
ticket_pattern: TODO        # regex for the ticket key; TODO(decide), e.g. '[A-Z]+-[0-9]+'
commands:
  install: npm ci
  lint: npm run lint        # ESLint: banned imports, no lint-disable, size/complexity, no skipped tests
  arch: npm run arch        # dependency-cruiser architecture rules
  test: npm test            # Jest, 80% coverage threshold; needs docker compose up
  scan: npm run scan        # local ZAP scan, with and without login
api_spec: APPLICATION.md
```

| Key | Required | Used by |
|---|---|---|
| `standards` | yes | Upgrades: bumped when the project applies a new release (`governance/RELEASING.md`) |
| `stack` | yes | Commands and docs that differ per stack |
| `ticket_pattern` | yes | Branch-name check in `pre-push`; commit footer |
| `commands.*` | yes | AI commands and hooks run these, so the same instructions work on every stack |
| `api_spec` | yes | AI commands find the spec here |

Changes to `.metayb.yml` need two pod-lead approvals (CODEOWNERS).
