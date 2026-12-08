# Pillar 3 · Harness

**Makes the right way the easy way.** The generic AI kit (commands any AI tool can run), the module generator, and the build that packages the kit for each tool and assembles the project templates.

## Files

| Path | What it does |
|---|---|
| `kit.json` | Generic AI kit manifest: rules (`guidelines/AGENTS.md`), commands, guards (`guardrails/guards/`), version |
| `commands/` | Plain Markdown commands any AI tool can run (list below) |
| `tools/` | The few per-tool files: `claude/CLAUDE.md` (imports `AGENTS.md`), `cursor/metayb.mdc` (always-on rule) |
| `generator/<stack>/generate.ts` | APPLICATION.md entry → `src/modules/<feature>/` + tagged boundary tests |
| `build/assemble.mjs` | Deterministic build: kit → `build/dist/<tool>/`; pillar files → `templates/<stack>/`. `npm run build` writes, `npm run check` fails if anything is out of date |
| `build/test/` | Tests for the build (`npm test`) |
| `build/dist/claude|cursor|codex/` | GENERATED per-tool packages. Never edit by hand |

## Commands (the TDD flow, in order)

| # | Command | Step | Output |
|---|---|---|---|
| 1 | `write-api-spec` | Specify | Drafts the `APPLICATION.md` entry (`status: draft`), opens the spec PR |
| 2 | `new-module` | Generate | Runs the generator: module + pending tagged tests |
| 3 | `write-boundary-tests` | Red | Turns pending tests into real failing tests from the entry |
| 4 | `sync-spec` | Check | Lists where code and `APPLICATION.md` disagree |
| 5 | `standards-check` | Self-review | Structure, `core/` use, coding standards |
| 6 | `security-review` | Self-review | Injection, auth bypass, data exposure, misuse of `core/` |
| 7 | `vapt-check` | Self-review / lead sign-off | Each API against its entry and common VAPT findings |
| 8 | `pr-description` | PR | Fills the PR template from the diff, entries, spec PR link and report summaries |

**Check output:** commands 4–7 write `reports/review/<command>.md` (table: rule, pass/fail, `file:line`, fix). The developer pastes the summary into the PR (`pr-description` does it); the pod lead reads the reports at sign-off. `reports/` is git-ignored.

## Decisions

- **Developers use Windows and macOS.** Every script (guards, build, generator, acceptance runner) is **Node.js / TypeScript**, never bash, so it runs the same on both. Node is already installed for the stack.
- **Generator: plain TypeScript script**, no generator framework. It refuses entries with missing fields; it runs on `status: draft` entries only with `--draft` and then writes a DRAFT banner into the tests.
- **One source, per-tool builds.** Commands are written once and become skills everywhere: the Claude Code plugin (`/metayb:<command>`), and `.agents/skills/<command>/SKILL.md` in every project, which Cursor and Codex both read. The Markdown is also copied to `.metayb/ai-kit/commands/` so any tool can follow it directly.
- **Guards run in every tool's pre-edit hook:** Claude Code plugin `hooks/hooks.json` (`Edit|Write`), Cursor `.cursor/hooks.json` (`preToolUse` on `Write`/`Delete`, fail closed), Codex `.codex/hooks.json` (`apply_patch|Edit|Write`). The scripts ship in the plugin and in `.metayb/ai-kit/guards/`.
- **Cursor is now Grok Build** (renamed 2026-11-30); it still uses the `.cursor/` paths.
- **React front-end template: later**, after node-nestjs (see `docs/ADD-A-STACK.md`).
