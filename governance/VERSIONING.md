# VERSIONING.md · How the standards are versioned

The standards use **semantic versioning**, `MAJOR.MINOR.PATCH`, for the whole repository: guidelines, guardrails, AI kit, template and CLI move together. A release is a Git tag `vX.Y.Z` on `main`; the version is also in `package.json` and in each project's `.metayb.yml` (`standards_version`).

## What changes the version

| Change | Version | Examples |
|---|---|---|
| A rule becomes **blocking** that was a warning, or a check is removed or renamed in a way projects must react to | **MAJOR** (before 1.0: MINOR) | A lint warning turned into an error; `.metayb.yml` gets a required key |
| A **new rule as a warning**, a new check, command, guideline or template feature | **MINOR** | A new lint rule at `warn`; a new `verify` step that only prints notes |
| A fix that makes an existing rule do what it already says, docs, false-positive fixes | **PATCH** | A lint rule that wrongly flagged valid code |

**New blocking rules warn first.** A new rule ships as a warning (lint `warn`, a check that prints instead of failing) for at least one release, then becomes blocking in the next. Projects see the warnings in their own code before anything fails. A security fix for an actively exploited problem may skip the warning release; the CHANGELOG says so.

Before 1.0 (the pilot period), breaking changes go in MINOR releases, as semver allows for `0.x`.

## In a project

- `standards_version` in `.metayb.yml` says which release the managed files came from. Only `npm run standards:sync` changes it.
- `.metayb/managed.json` lists the managed files with the hash each had in that release; `sync` uses it to find local edits. Managed: the assembled files (rules, checks, hooks, AI kit, lint and test configs) and all of `apps/*/src/core/` with its tests, except the settings files `src/core/config/project.ts` (decided 2026-12-15). Also the scripts the standards define in `package.json` (root and both apps), each one on its own: `sync` adds, updates and removes them and stops on one the project edited; the project's own scripts, dependencies and the rest of `package.json` stay the project's, so a release that needs a new dependency lists it as an upgrade step.
- Folders listed under `project_owned` in `.metayb.yml` (a library swap inside `src/core`) are skipped and stop getting fixes; `sync` lists what it skipped.
- A project upgrades when it chooses, normally within one MINOR release of the latest. The security-audit report flags a project two or more MINOR releases behind.
- Skipping versions is fine: `sync` compares the project's files with the target release directly. Upgrade steps for project-owned files from every skipped release still apply (`CHANGELOG.md`).
