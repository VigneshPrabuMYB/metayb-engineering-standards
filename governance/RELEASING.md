# RELEASING.md · How to release a version, and how projects upgrade

## Release (a standards-group member)

1. **Changelog.** Every merged change already has its entry under `## [Unreleased]` in `CHANGELOG.md`. Rename that heading to `## [X.Y.Z] - YYYY-MM-DD` (`VERSIONING.md` says which number) and add a new empty `[Unreleased]`.
2. **Upgrade steps.** If the release changes anything a project owns (`package.json` scripts or dependencies, `.metayb.yml` keys, `APPLICATION.md` format, `src/` outside `core/security`), the entry has an **Upgrade steps** list: exact, in order, testable. `sync` never changes these files itself.
3. **Version.** Set `version` in `package.json` and `harness/kit.json` to `X.Y.Z`, and `standards_version` in both kits' `.metayb.yml` (`templates/*/.metayb.yml`, written by hand; a test checks it). Then run `npm run build`: the kits' `.metayb/managed.json` picks it up. Change the `#vX.Y.Z` in the commands of the user docs to the new tag: `README.md` (also its "current" version), `docs/START-A-PROJECT.md`, `docs/ADD-TO-A-PROJECT.md`, `docs/SUPPORT.md` (and its "Current release" line), and the usage comments in `harness/cli/metayb.mjs` and `harness/cli/add.mjs`.
4. **Checks**, all on a clean checkout:
   - `npm test` and `npm run check` in this repository, with Gitleaks installed (or `GITLEAKS` set to its binary) so the secret-scan test runs over both kits instead of being skipped;
   - in `templates/express-react` (installed with `CI=true LEFTHOOK=0 npm ci`): `npm run verify` (all PASS) and `npm run scan` (no FAIL);
   - `node harness/cli/metayb.mjs create release-check` in a scratch folder: hooks installed, `npm run verify` passes;
   - `sync` on a project made with the previous release: the plan lists the expected files, `--apply` gives a project that passes `npm run verify`.
5. **Merge and tag.** Merge the release PR (one pod lead approves, `standards-group.md`), then tag the merge commit `vX.Y.Z` and push the tag. Tags are never moved or reused.
6. **Tools.** Update the `ref` in `ai-admin-settings/claude-managed-settings.json` to the new tag and ask the Claude admin to apply it (the plugin then updates for everyone). Cursor and Codex read the project's own copies, which `sync` updates.
7. **Announce** in the engineering channel: version, the CHANGELOG link, the upgrade command, and any new warnings that will block in the next release.

A broken release is fixed by a new PATCH release, never by moving a tag.

**One recorded exception.** On 2026-12-16 the `v0.1.0` tag was moved, the same day it was first pushed, to include the change that lets every kind of work be specified (PLAN R23). The standards owner approved it as a one-off: the release had only just gone to the pod leads. The rule above applies to every later release.

## Upgrade a project (the developer, not an AI tool)

```
git switch -c chore/standards-X-Y-Z
npm run standards:sync -- X.Y.Z            # shows what would change; writes nothing
npm run standards:sync -- X.Y.Z --apply    # writes it
```

1. Read the plan. **skipped** lines are changes in folders the project owns (`project_owned`): apply any fix there by hand. **CONFLICT** lines are managed files this project edited: move the local change elsewhere (or into an approved exception), or re-run with `--apply --overwrite` once you know what will be lost.
2. Do the **Upgrade steps** from `CHANGELOG.md` for every release since the project's `standards_version` (dependencies to add or change, project-owned files). Scripts need no step: `sync` handles them.
3. `npm ci` if dependencies changed, then `npm run verify`.
4. Commit (`chore: update the standards to X.Y.Z`) and open a PR. The change touches protected paths, so a pod lead and a standards-group member review it.
