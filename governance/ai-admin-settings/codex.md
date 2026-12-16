# Codex · admin setup

Baseline (decided 2026-12-15): business workspace only, secret files unreadable, the edit guards pinned on, safe sandbox and approval modes; developers keep their other choices. Checked against OpenAI's documentation on 2026-12-15.

## What the project already ships

| File | Does |
|---|---|
| `AGENTS.md` | The rules; Codex reads it natively (up to 32 KiB by default) |
| `.agents/skills/<command>/SKILL.md` | The commands, run as `$<command>` or from `/skills` |
| `.codex/hooks.json` | `PreToolUse` hooks on `apply_patch`, `Edit` and `Write` run the edit guards; a deny blocks the edit |

## Admin steps

1. **Workspace:** ChatGPT Enterprise, or Business where it still includes Codex (new Business plans cannot add Codex seats from 2026-06-24). Business and Enterprise data is excluded from training by default; set the workspace's data retention.
2. **Managed requirements** (admin console → Agent security, or `requirements.toml` pushed by IT to `/etc/codex/requirements.toml` on macOS and Linux, `%ProgramData%\OpenAI\Codex\requirements.toml` on Windows). Developers cannot override these:

   ```toml
   allowed_sandbox_modes = ["read-only", "workspace-write"]
   allowed_approval_policies = ["untrusted", "on-request"]

   [permissions.filesystem]
   deny_read = ["/**/.env", "/**/.env.*", "/**/*.pem", "/**/*.key", "~/.ssh"]

   [features]
   hooks = true          # the project's guard hooks cannot be switched off
   ```

   The admin console version takes precedence over a local file.
3. **Codex in the cloud:** leave it off unless a team needs it; if on, keep cloud internet access off, or allow only named domains with GET/HEAD.
4. **MCP servers:** none are needed by the standards; leave the list empty unless a project asks.

## Known gaps

- Restricting models is not documented for Codex.
- Blocking personal ChatGPT accounts or personal API keys on company devices is not documented; it stays a policy rule (`approved-tools.md`).
- OpenAI calls hooks "a useful guardrail, not a complete enforcement boundary": the Git hooks and `npm run verify` remain the net.
