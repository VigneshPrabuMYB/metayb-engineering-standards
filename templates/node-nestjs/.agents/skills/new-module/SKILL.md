---
name: new-module
description: Generate a feature module in the standard shape plus one pending, tagged boundary test per boundary, from an APPLICATION.md entry. Use after write-api-spec; never hand-build a module.
---

# new-module · Generate the module

**Step:** Generate. **Output:** `src/modules/<feature>/` (if new) and `src/modules/<feature>/test/<id>.boundary.spec.ts`.

## Do

1. Find the entry in `APPLICATION.md` by its `id`.
2. Check its status:
   - `approved` → run the generator normally.
   - `draft` → confirm with the developer that the spec PR is open, then run with `--draft`. Say clearly that this is DRAFT work.
3. Run the generator (see the project README for the exact script):
   ```
   npm run gen -- <id>            # approved entry
   npm run gen -- <id> --draft    # draft entry
   ```
4. If the generator refuses, show its message (it names the missing field or the draft problem) and stop. Fix the entry with `write-api-spec`; don't work around the generator.
5. Show the files created and the pending tests, one per boundary.

## Don't

- Don't create or edit module files by hand to "save time".
- Don't fill in the pending tests here; that is `write-boundary-tests`.

## Finish with

The files created and the next step: `write-boundary-tests <id>`.
