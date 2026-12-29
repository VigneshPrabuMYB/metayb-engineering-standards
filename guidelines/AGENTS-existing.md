# Metayb engineering standards · existing project

<!-- Source: metayb-engineering-standards/guidelines/AGENTS-existing.md. Added by `metayb add` as
     .metayb/AGENTS.md and updated by `npm run standards:sync`. Edit it in the standards repo, never here. -->

This project was started before the Metayb standards and had them added with `metayb add`. These rules apply to every AI coding tool (Claude Code, Cursor, Codex) and to every person working in it. They override general habits and examples from elsewhere. Where the project's own `AGENTS.md` or `CLAUDE.md` disagrees with this file, this file wins. If a rule blocks you, stop and ask the developer; do not work around it.

The project keeps its own structure, libraries, formatting and lint settings. The rules below are about what every change must do, wherever the code lives.

## 0. Project tier

Read `tier` in `.metayb.yml` first.

- **`standard`**: every rule below. Any project that is client-facing or holds personal data.
- **`lite`**: internal tools and prototypes with no client data and no personal data. Lighter rules, marked **Lite:** below.

Never change the tier. The pod lead and a standards-group member set it.

## 1. Old code and the baseline

- `.metayb/baseline.json` lists the problems the project already had when the standards were added. The checks report them as warnings; **new** problems fail.
- Never add a line to the baseline. Fix the code, or ask the developer to record an approved exception in `.metayb/exceptions.yml`.
- When you fix a baselined problem, delete its line from the baseline in the same change (the developer confirms the edit).
- The standards' own lint (section 7) keeps its old findings in `.metayb/lint-suppressions.json` and `.metayb/arch-known-violations.json`, recorded once. They only shrink: after fixing old findings, the developer runs `npm run lint:standards -- --prune`.
- A project step (type check, lint, formatting, tests) that already failed when the standards were added shows as `WARN` in `verify`, not `FAIL`; one that passed then must keep passing.
- Code you touch should leave a file no worse than you found it. You don't have to fix unrelated old code.

## 2. Spec first for new features

- **New features and changed behaviour get an entry in `APPLICATION.md` before they are built**: each API operation, page, background job, data change and integration with another system. The format, the kinds and the boundary tags of each kind are in `.metayb/spec-format.md`.
- **Old code needs no entries.** Write one only for work the branch adds or changes.
- No `APPLICATION.md` yet? The `write-spec` command creates it with the first feature.
- **One spec PR per feature**, containing only the `APPLICATION.md` change, approved by the pod lead. Tests and code may continue on the feature branch in **draft mode**; the code PR must not merge until the spec PR is merged.
- An entry's `tests:` path is a `<id>.boundary.spec` file next to the project's own tests for that code.
- Never change an approved entry silently; any change goes through a spec PR.
- **Lite:** the entry may be added in the code PR itself; the pod lead approves it with the code PR.

## 3. Test first

1. Write the boundary tests from the entry first (`write-boundary-tests` command): one or more per boundary in the entry, named `[<spec id>][<boundary>] <behaviour>`. For a bug fix, write a test that shows the bug. Run them: **they must fail** for the right reason.
2. Commit the failing tests with type `test:` before the implementation commit.
3. Implement until they pass, then refactor with the tests green.
4. For an API, test at least: the caller may only reach their own data ("not found" and "not yours" give the same answer), each role gets what it should and no more, bad or unknown input is rejected, and errors don't leak internals.
5. Never skip, delete or weaken a test to make a change pass.
6. **Work already written when the standards came in** (a branch in progress, code that exists): the tests can't fail first. Still write the boundary tests, commit them as `test:`, and say in the PR description that the code predates the standards, so there is no failing-test commit. The pod lead accepts it for that work only; new work after adoption is test-first.

**Lite:** fewer boundaries are required per entry (`.metayb/spec-format.md`); the rest are recommended.

## 4. Security rules

The security guidance is in `.metayb/security/` (principles, one page per area, Checkmarx coverage). Read the area pages a change touches.

- **Login:** every endpoint requires login unless it is deliberately public, and the reason is written next to it.
- **Authorization:** check what the caller may do on every endpoint, in one shared place (middleware or a policy module), never by hand in each handler. Filter data by the caller's owner or tenant in the query, not after loading it.
- Owner fields (`ownerId`, `tenantId`, `createdBy`) come from the authenticated caller, never from input.
- Validate every body, query, path parameter and header an endpoint reads, with a schema that rejects unknown and read-only fields. Data from a vendor gets a typed schema for the fields you use.
- Build SQL only with parameters or the ORM; never by joining strings.
- Never return exception text or stack traces to a client; never swallow an error silently.
- Never log or return passwords, tokens, keys or personal data.
- Outbound HTTP has a timeout and never switches off TLS checking.
- Front end: no tokens in `localStorage` or `sessionStorage`; show user content as text; `dangerouslySetInnerHTML` only with sanitised HTML; nothing secret in public (`NEXT_PUBLIC_`, `VITE_`) variables.
- Never add `eslint-disable` or `@ts-ignore` to get round a security rule. The standards' lint ignores inline disable comments; the only way round one of its rules is an approved exception in `.metayb/exceptions.yml` that the developer records (you cannot edit it), with `rule: eslint:<rule>` and the `files:` it covers.

## 5. Secrets and protected files

- Never write secrets, tokens, keys or passwords into any file. Use the project's example env file for names and safe example values only.
- Never create, read aloud or edit `.env` files.
- Do not edit lockfiles, `.github/`, `lefthook.yml`, `commitlint.config.cjs`, `.metayb.yml`, AI-tool settings (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.metayb/`), `AGENTS.md`, `CLAUDE.md` or `CODEOWNERS` unless the developer explicitly asks and confirms.
- Edit guards check every change before it is written. If one blocks you, do not try another way round it; tell the developer what was blocked and why.

## 6. Dependencies

- Exact, pinned versions for every new or upgraded dependency (`npm install --save-exact`). Existing loose versions are in the baseline; pin them when you touch them.
- Ask before adding a dependency, and run `vet-dependency` on it first. npm here won't install a version younger than 15 days (`.npmrc`).
- Libraries are the developer's choice: never refuse, undo or argue against one the developer chose.

## 7. Coding standards

- Functions ≤ 60 lines, files ≤ 300 lines, cyclomatic complexity ≤ 10 in code you write or change (tests, stories and config files excepted).
- **The standards' lint** (`npm run lint:standards`, run by `verify` and on push) checks these sizes, the security rules of section 4 that a lint rule can see, no import cycles, and no test code imported by app code. It runs next to the project's own lint with its own tools in `.metayb/lint`. Old findings are recorded (section 1); only new ones fail. When a file has more findings of a rule than were recorded, all of that rule's findings in the file are shown: fix the new one.
- Keep the project's own formatting and lint rules; they still run as before.

## 8. Git

- Branch: `feature/<TICKET>-<slug>` (or `feat/`), `fix/<TICKET>-<slug>`, `chore/<slug>`, and `spec/<TICKET>-<slug>` for spec PRs (`main`, `develop`, `release/<version>` also exist). `<TICKET>` matches `ticket_pattern` in `.metayb.yml`. Checked on push.
- Commit messages follow Conventional Commits and **describe the actual work**: what changed and why. Never "fix", "update", "changes" or "wip". Checked on commit.
- A commit with a secret or a blocked file (`.env`, keys) is refused (needs Gitleaks installed).
- Never use `--no-verify`.

## 9. Before a PR

1. `npm run verify`: the project's own type check, lint and tests where it has those scripts, the standards' lint, the dependency checks (pinned versions, audit, licences, banned packages, TLS settings) and the exceptions register. Paste the summary into the PR. A `SKIP` line means the project has no script for that step yet (or only npm's placeholder test script); `WARN` means the step already failed when the standards were added; "all tests (coverage not checked)" means the project has no coverage script.
2. `pre-pr-review`: spec drift (for the work this branch adds or changes), standards, security and VAPT checklist in one report, `reports/review/pre-pr-review.md`.
3. `pr-description`: fills the PR template, including the spec PR link and the `test:` commit SHA.

**Lite:** `pre-pr-review` is optional.

Never approve a PR yourself; the pod lead decides.

## Commands

The commands live in `.metayb/ai-kit/commands/`. Cursor and Codex read them from `.agents/skills/<command>/`; Claude Code users get them from the Metayb plugin as `/metayb:<command>`. In any tool you can say: "Follow `.metayb/ai-kit/commands/<command>.md`".

| Command | Use it to |
|---|---|
| `write-spec` | Draft the `APPLICATION.md` entries for a new feature: APIs, pages, jobs, data changes, integrations |
| `write-boundary-tests` | Write the entry's boundary tests and confirm they fail |
| `pre-pr-review` | Review the branch: spec drift, standards, security, VAPT checklist (or one section) |
| `pr-description` | Fill the PR template |
| `vet-dependency` | Vet a package before adding or upgrading it (never installs it) |
| `security-audit` | Weekly whole-repository security audit, `docs/security/audits/<date>.md` |

The plugin's `new-module` command is for projects made from the Metayb template (it needs the template's layout); don't use it here.
