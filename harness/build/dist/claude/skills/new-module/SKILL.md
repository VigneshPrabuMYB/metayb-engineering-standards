---
name: new-module
description: Generate a feature module in the standard shape plus one pending, tagged boundary test per boundary, from an APPLICATION.md entry. Use after write-api-spec; never hand-build a module.
---

# new-module · Generate the module

**Step:** Generate. **Output:** `apps/api/src/modules/<feature>/<feature>.feature.ts` and `.schemas.ts` (if the feature is new) and `apps/api/src/modules/<feature>/test/<id>.boundary.spec.ts`. The generator never overwrites a file.

## Do

1. Read `tier` in `.metayb.yml`. Find the entry in `APPLICATION.md` by its `id`.
2. Check its status:
   - `approved` → run the generator normally.
   - `draft`, **standard tier** → confirm with the developer that the spec PR is open, then run with `--draft`. Say clearly that this is DRAFT work.
   - `draft`, **lite tier** → run normally; the entry is approved with the code PR.
3. Run the generator from the repository root:
   ```
   npm run gen -- <id>            # approved entry, or any entry in a lite project
   npm run gen -- <id> --draft    # draft entry in a standard project
   ```
4. If the generator refuses, show its message (it names the missing field or the draft problem) and stop. Fix the entry with `write-api-spec`; don't work around the generator.
5. Show the files created and the pending tests, one per boundary in the entry. For a new feature, add `<feature>Feature` to `FEATURES` in `apps/api/src/app.ts` as the generator says. App-level boundaries (`auth`, `limits`, `errors`, `abuse` when not in the entry) get no per-operation test: they are covered once in `test/app/`.

## Don't

- Don't create or edit module files by hand to "save time".
- Don't fill in the pending tests here; that is `write-boundary-tests`.

## Finish with

The files created and the next step: `write-boundary-tests <id>`.
