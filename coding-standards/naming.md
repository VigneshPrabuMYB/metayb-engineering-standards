# naming.md · Names and size limits

## Files and folders

| Thing | Convention | Example |
|---|---|---|
| Folders | kebab-case | `order-items/` |
| Files | kebab-case with a role suffix | `notes.controller.ts`, `notes.service.ts`, `notes.repository.ts`, `create-note.dto.ts`, `note.response.ts` |
| Boundary tests | `<feature>.<action>.boundary.spec.ts` | `notes.get.boundary.spec.ts` |
| Unit tests | `<file>.spec.ts` next to the module's `test/` | `notes.service.spec.ts` |

## Code

| Thing | Convention | Example |
|---|---|---|
| Classes, types, interfaces, enums | PascalCase | `NotesService`, `NoteResponse` |
| Functions, methods, variables | camelCase, verbs for functions | `findOwned`, `createNote` |
| Booleans | `is` / `has` / `can` prefix | `isArchived`, `canEdit` |
| Constants | UPPER_SNAKE_CASE | `MAX_TITLE_LENGTH` |
| Env variables | UPPER_SNAKE_CASE, app prefix | `APP_DATABASE_URL` |
| API ids | `<feature>.<action>` | `notes.get`, `notes.create` |
| Error codes | snake_case | `not_found`, `note_title_taken` |
| JSON fields | camelCase | `createdAt` |
| DB tables / columns | snake_case (see `guidelines/DATA-AND-DATABASE.md`) | `notes.owner_id` |

- Names say what something is, not how it works: `findOwnedNote`, not `queryHelper2`.
- No abbreviations except well-known ones (`id`, `url`, `dto`, `http`).
- No `I` prefix on interfaces; no `Impl` suffix.

## Size and complexity limits (ESLint)

| Limit | Value | ESLint rule |
|---|---|---|
| Lines per function | ≤ 60 | `max-lines-per-function` |
| Lines per file | ≤ 300 | `max-lines` |
| Cyclomatic complexity per function | ≤ 10 | `complexity` |

Counts skip blank lines and comments. Test files are exempt from the file-length limit only. Breaking a limit means splitting the code, not disabling the rule; a real need goes through an exception (`governance/exceptions.md`).
