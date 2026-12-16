# CLAUDE.md

@AGENTS.md

## Claude Code notes

- `AGENTS.md` (imported above) holds every rule for this project. Follow it exactly.
- The Metayb plugin is installed by company settings. It gives you the commands as `/metayb:<command>` (for example `/metayb:write-api-spec`) and runs the edit guards before every `Edit` or `Write`.
- If a guard blocks an edit, do not try another way round it. Tell the developer what was blocked and why.
- If a guard asks the developer to confirm a change to a protected file, continue only if the developer asked for that change.
- If the plugin is missing, say so and use `.metayb/ai-kit/commands/<command>.md` directly.
