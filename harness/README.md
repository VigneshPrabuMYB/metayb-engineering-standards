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
| 1 | `write-spec` | Specify | Drafts the feature's `APPLICATION.md` entries (`status: draft`), one per API, page, job, data change and integration, for one spec PR |
| 2 | `new-module` | Generate | Runs the generator: module + pending tagged tests |
| 3 | `write-boundary-tests` | Red | Turns pending tests into real failing tests from the entry; `test:` commit |
| 4 | `pre-pr-review` | Self-review / lead sign-off | One review in four sections: spec drift, standards, security, VAPT checklist. `pre-pr-review <section>` runs one section while coding |
| 5 | `pr-description` | PR | Fills the PR template: entries, spec PR link, `test:` commit SHA, `verify` result, review summary |

**Check output:** `pre-pr-review` writes one report, `reports/review/pre-pr-review.md` (a table per section: finding, `file:line`, fix; one result per section and overall). `pr-description` puts the summary in the PR; the pod lead reads the report at sign-off. `reports/` is git-ignored. Lite tier: `pre-pr-review` is optional.

The four separate review commands of M1 (`sync-spec`, `standards-check`, `security-review`, `vapt-check`) were merged into `pre-pr-review` (PLAN R3): four overlapping reports per PR got skimmed.

## Decisions

- **Developers use Windows and macOS.** Every script (guards, build, generator, acceptance runner) is **Node.js / TypeScript**, never bash, so it runs the same on both. Node is already installed for the stack.
- **Generator: plain TypeScript script**, no generator framework. It refuses entries with missing fields; it runs on `status: draft` entries only with `--draft` and then writes a DRAFT banner into the tests.
- **One source, per-tool builds.** Commands are written once and become skills everywhere: the Claude Code plugin (`/metayb:<command>`), and `.agents/skills/<command>/SKILL.md` in every project, which Cursor and Codex both read. The Markdown is also copied to `.metayb/ai-kit/commands/` so any tool can follow it directly.
- **Guards run in every tool's pre-edit hook:** Claude Code plugin `hooks/hooks.json` (`Edit|Write`), Cursor `.cursor/hooks.json` (`preToolUse` on `Write`/`Delete`, fail closed), Codex `.codex/hooks.json` (`apply_patch|Edit|Write`). The scripts ship in the plugin and in `.metayb/ai-kit/guards/`.
- **Cursor is now Grok Build** (renamed 2026-11-30); it still uses the `.cursor/` paths.
- **One template, `express-react`** (PLAN R17): npm workspaces with the Express API in `apps/api` and the React app in `apps/web`. The NestJS template was removed after the Express API passed the same tests (2026-12-14); it remains in Git history.
