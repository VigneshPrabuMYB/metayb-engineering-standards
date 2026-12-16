# standards-group.md · Who owns the standards

## The group

A small **standards group** of 2–3 people owns this repository and the rules in it. It is a GitHub team, **`@<org>/standards-group`** (decided 2026-12-15), so membership changes in GitHub, not in a standards PR. DevOps maintain the team, and this repository's CODEOWNERS and branch protection (`sensitive-paths.md`).

Members are senior engineers who know the template's stack and security basics. At least one member should be reachable on any working day, so exceptions and tier decisions do not wait.

## What the group does

| Duty | How |
|---|---|
| Keep the standards current | Reviews issues and pilot findings; proposes changes as PRs to this repository |
| Approve exceptions with a pod lead | Second approver on every entry in a project's `.metayb/exceptions.yml` (`exceptions.md`) |
| Review protected project paths with a pod lead | `src/core/**`, guardrail configs, `.metayb.yml`, `.metayb/**`, AI-tool settings, `zap/**` (`sensitive-paths.md`) |
| Set the tier with the pod lead | At project creation: `tier: standard` for anything client-facing or holding personal data, `lite` only for internal tools and prototypes with neither. A lite project moves to standard before its first client release |
| Release new versions | `RELEASING.md` |
| Watch accepted risks | Reads the `security-audit` reports' list of exceptions and security ADRs; expiring exceptions are fixed or re-approved |

## Approvals

| Change | Approved by | Also needed |
|---|---|---|
| **This repository** (any standards change) | **One pod lead** (decided 2026-12-15) | A `CHANGELOG.md` entry; a new blocking rule starts as a warning for one release (`VERSIONING.md`) |
| A project's protected paths | 1 pod lead + 1 standards-group member (PLAN R11) | |
| An exception in a project | 1 pod lead + 1 standards-group member, at most 90 days | An entry in `.metayb/exceptions.yml` (`exceptions.md`) |
| A project's tier | The pod lead + 1 standards-group member | |
| Adding an AI tool to `approved-tools.md` | A standards change (one pod lead), after the tool's data terms are checked | |

The group still owns and maintains this repository; approval of an ordinary change only needs one pod lead. Nobody approves their own PR.
