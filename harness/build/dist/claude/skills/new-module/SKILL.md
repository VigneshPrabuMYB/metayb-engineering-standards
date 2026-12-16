---
name: new-module
description: From an APPLICATION.md entry of any kind (API, page, job, data change, integration), generate one pending, tagged boundary test per boundary, plus the module skeleton for a new API feature. Use after write-spec; never hand-build a module.
---

# new-module · Generate the module

**Step:** Generate. **Output:** the entry's boundary test file (`apps/web/src/features/<feature>/test/<id>.boundary.spec.tsx` for a page, `apps/api/src/modules/<feature>/test/<id>.boundary.spec.ts` for every other kind) and, for an API in a new feature, `apps/api/src/modules/<feature>/<feature>.feature.ts` and `.schemas.ts`. The generator never overwrites a file. Projects made from the template only; an existing project (`stack: existing-node`) goes straight to `write-boundary-tests`.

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
4. If the generator refuses, show its message (it names the missing field, a tag that doesn't fit the kind, or the draft problem) and stop. Fix the entry with `write-spec`; don't work around the generator.
5. Show the files created and the pending tests, one per boundary in the entry. For a new API feature, add `<feature>Feature` to `FEATURES` in `apps/api/src/app.ts` as the generator says; for a new page, its code goes in `apps/web/src/features/<feature>/` and is listed in the web app's features. App-level boundaries (`auth`, `limits`, `errors`, `abuse` when not in an API entry) get no per-operation test: they are covered once in `test/app/`.

## Don't

- Don't create or edit module files by hand to "save time".
- Don't fill in the pending tests here; that is `write-boundary-tests`.

## Finish with

The files created and the next step: `write-boundary-tests <id>`.
