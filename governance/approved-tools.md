# approved-tools.md · AI coding tools

Approved: **Claude Code, Cursor and Codex**. Adding a tool is a standards change (`standards-group.md`), made only after its data terms are checked. Facts below were checked against each vendor's documentation on 2026-12-15; plans and features change, so re-check them at each renewal.

## Rules for every tool

1. **Company-managed accounts only**, on a business plan that excludes the company's data from model training. No personal accounts, personal API keys or free tiers for company code.
2. **No secrets, production data or client personal data in prompts**, files shared with the tool, or tool memory. Use the fake values in `env.example` and test data.
3. **The admin settings in `ai-admin-settings/` are applied** by each tool's admin before developers get access.
4. **The project rules are the same for every tool:** `AGENTS.md`, the commands in `.metayb/ai-kit/commands/` (also as skills in `.agents/skills/`), and the edit guards. A tool does not get looser rules because it lacks a feature; the Git hooks and `npm run verify` apply to all.
5. **The developer is responsible for the change**, whichever tool wrote it: they read it, test it and open the PR. AI tools never approve PRs.

## The tools

| Tool | Plan | Rules read | Edit guards | Admin enforcement | Notes |
|---|---|---|---|---|---|
| **Claude Code** | Claude Team or Enterprise | `CLAUDE.md` (imports `AGENTS.md`); commands from the Metayb plugin as `/metayb:<command>` | Plugin hooks before every `Edit`/`Write`; can block | Managed settings (server-managed in the admin console, or a file pushed by IT): plugin forced on, `.env` and key files unreadable, bypass-permissions mode off (`claude-managed-settings.json`) | Strongest central control of the three |
| **Cursor** | Teams or Enterprise | `AGENTS.md` natively; `.cursor/rules/metayb.mdc`; skills from `.agents/skills/` | `.cursor/hooks.json` `preToolUse` on `Write`/`Delete`, fail-closed. **Whether a deny stops the edit before it is written is not documented: test it in the pilot.** | Privacy Mode enforced for the team; model, MCP and run-mode controls need Enterprise (`cursor.md`) | **The vendor renamed the product on its site to "Grok Build" (found 2026-12-15).** Re-check the data processing terms and subprocessors before buying or renewing seats |
| **Codex** | ChatGPT Enterprise (or Business where it still includes Codex) | `AGENTS.md` natively; skills from `.agents/skills/` | `.codex/hooks.json` `PreToolUse` on `apply_patch`/`Edit`/`Write`; can block | `requirements.toml` from the admin console or pushed by IT: sandbox and approval modes, `.env`/key files unreadable, managed hooks pinned on (`codex.md`) | New ChatGPT Business plans cannot add Codex seats from 2026-06-24; plan purchases accordingly |

## What no tool can enforce

- Keeping secrets and personal data out of prompts: rule 2 is the developer's responsibility; the guards and Gitleaks catch some of it in files, none of it in chat.
- Reads through the terminal: a deny rule on `Read(.env)` does not stop a shell command reading it. Never keep real secrets in a project's `.env` on a machine where AI tools run; use local-only values.
- Personal accounts on company devices: Cursor's "Allowed Team IDs" device policy blocks them; Claude Code and Codex have no documented equivalent, so it stays a policy rule.
