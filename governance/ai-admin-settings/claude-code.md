# Claude Code · admin setup

Baseline settings (decided 2026-12-15): the Metayb plugin on for everyone, secret files unreadable, bypass-permissions mode off. Developers keep their other permission choices. Checked against the Claude Code docs on 2026-12-15 (code.claude.com/docs: managed-settings, plugins/org, permissions, settings).

## The settings

`claude-managed-settings.json`, with `repo` pointing at the standards repo and `ref` set to the current release tag:

| Key | Does |
|---|---|
| `extraKnownMarketplaces.metayb-standards` | Every developer knows the Metayb marketplace in this repository (`.claude-plugin/marketplace.json`, name `metayb-standards`), at the release tag in `ref`; `autoUpdate` picks up a new tag |
| `enabledPlugins["metayb@metayb-standards"]: true` | The Metayb plugin (commands and edit guards) is on, and a developer cannot turn it off |
| `permissions.disableBypassPermissionsMode: "disable"` | `--dangerously-skip-permissions` is ignored |
| `permissions.deny` | Claude Code cannot read `.env`, `.env.*`, `*.pem` or `*.key` files anywhere. `env.example` stays readable. This does not stop a shell command reading them (`approved-tools.md`) |

Not set on purpose: `allowManagedPermissionRulesOnly` (it would discard developers' own allow rules) and `strictKnownMarketplaces` (it would block every other marketplace).

## Apply them

Either, not both by default:

- **Admin console** (Claude Team or Enterprise, Owner role): Organization settings → Claude Code → Managed settings; paste the JSON.
- **A file pushed by IT** to every developer machine:
  - macOS: `/Library/Application Support/ClaudeCode/managed-settings.json`
  - Windows: `C:\Program Files\ClaudeCode\managed-settings.json`
  - Linux and WSL: `/etc/claude-code/managed-settings.json`

By default a machine applies only one managed source (admin console first, then device management, then the file). If the console holds other policy keys, the plugin keys in a file are ignored: put everything in one place, or set `"managedSourcesBehavior": "merge"`.

Managed settings win over user, project and command-line settings; list settings such as `permissions.allow` still merge with the developer's own.

## Check

On a developer machine: `/status` shows **Enterprise managed settings** under setting sources; `/plugin` (or `claude plugin list`) shows `metayb` enabled; `claude doctor` lists any rejected entry. In a project, `/metayb:pre-pr-review` should be available.

## On each release

Change `ref` to the new tag (`RELEASING.md` step 6) and re-apply.
