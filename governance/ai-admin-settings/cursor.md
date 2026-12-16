# Cursor · admin setup

Baseline (decided 2026-12-15): no training on company code enforced, secret files hidden from the AI, the project's rules and guards used as shipped; developers keep their other choices. Checked against the vendor's documentation on 2026-12-15.

> **Check first:** the vendor's site now presents the product as "Grok Build" (cursor.com redirects to docs.grok.com/build). Before buying or renewing seats, re-check the data processing agreement and the subprocessor list (`approved-tools.md`).

## What the project already ships

| File | Does |
|---|---|
| `AGENTS.md` | The rules; Cursor reads it natively |
| `.cursor/rules/metayb.mdc` | Points Cursor at `AGENTS.md` and the commands |
| `.agents/skills/<command>/SKILL.md` | The commands, run as `/<command>` |
| `.cursor/hooks.json` | `preToolUse` hooks on `Write` and `Delete` run the edit guards, fail-closed (a crashed guard blocks) |

## Admin steps (team dashboard)

1. **Privacy Mode: on and enforced** for the whole team, so members cannot switch it off. It means no training on the code and zero data retention with model providers. It does not cover requests made with a member's own API key, so personal API keys are not allowed (`approved-tools.md` rule 1).
2. **Leave models outside zero data retention unapproved** (the docs name some; check the list in the privacy settings).
3. **Run mode: Auto-review** (commands are checked before they run), not "Run Everything".
4. **Enterprise only:** restrict models to approved ones; set an MCP server allowlist (none needed by the standards).
5. **With device management:** push the "Allowed Team IDs" policy so only the company team can sign in on company devices.
6. **Optionally:** one enforced Team Rule: "Follow AGENTS.md in the repository root." Do not copy the rules themselves into Team Rules; they would drift from the project's `AGENTS.md`.

## Known gaps

- **Guards before writing:** the docs do not confirm that a `preToolUse` deny on `Write` stops the edit before the file is written (there is no `beforeFileEdit` event). Test it in the pilot: ask Cursor to put a fake secret in a file and check it is refused. If it is not stopped, the Git hooks and `npm run verify` remain the net.
- **Ignore files:** `.cursorignore` hides files from the agent, but not from terminal commands or MCP tools, and the admin cannot enforce it.
