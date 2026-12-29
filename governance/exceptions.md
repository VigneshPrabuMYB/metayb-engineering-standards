# exceptions.md · When a project cannot meet a rule

An **exception** lets a project knowingly break one rule, in named places, for at most 90 days, with a plan to fix it. Every project keeps them in one register, **`.metayb/exceptions.yml`** (decided 2026-12-15). The checks read the register, so an approved exception unblocks exactly what it covers and nothing else.

## When to use one

| Situation | Record |
|---|---|
| A lint rule that cannot be disabled (security, architecture, size, test focus) is wrong for one line, or cannot be met yet | An `eslint:` exception, cited on the line |
| A production dependency has a licence outside the allow-list | A `licence:` exception |
| A package is banned, below a version floor, or shadows a Node built-in, and is still needed | A `package:` exception |
| A ZAP finding is a false positive, or an accepted Medium risk | A `zap:` exception, cited in `zap/rules.tsv` |
| A security default in `src/core/security` changes (CSP relaxed, a CORS origin, a cookie flag) or another rule is knowingly not met | A `standard:` exception |
| **The finding is right, but the project accepts the risk** | Any of the above **plus a security ADR** (below), linked with `adr:` |
| The finding is wrong (a false positive) | The exception's `reason` says why it is wrong; no ADR |

Not an exception: choosing a different library (no approval needed, `STANDARDS.md`; a swap inside `src/core` lists that folder under `project_owned` in `.metayb.yml`, which needs the same two reviewers as any `.metayb.yml` change), or a rule that is wrong for everyone (change the standard instead).

## The register

`.metayb/exceptions.yml` belongs to the project: the standards create it empty and never overwrite it. It sits under `.metayb/**`, a protected path, so a change needs a pod lead and a standards-group member, and AI tools cannot edit it.

```yaml
exceptions:
  - id: EX-001                       # EX-NNN, numbered in order, never reused
    rule: eslint:security/detect-object-injection
    files:                           # eslint: the files, or folders ending in /, it covers
      - apps/api/src/modules/reports/lookup.ts
    reason: the key is one of three fixed column names, checked on the line above
    fix_plan: replace the object with a Map when reports are reworked (ticket in the PR)
    adr: docs/adr/0007-report-lookup.md   # only for an accepted risk
    approved_by:
      - <pod lead>
      - <standards-group member>
    approved_on: 2026-12-15
    expires: 2027-03-15              # at most 90 days after approved_on
```

| `rule` | Means | Extra field |
|---|---|---|
| `eslint:<rule>` | A locked lint rule, on the lines that cite the id. In an existing project (`metayb add`), the standards' lint ignores inline comments: the entry covers its `files` without a comment | `files` (required) |
| `licence:<package>` | That package's licence is accepted | `licence`: exactly as the package declares it |
| `package:<name>` | A banned, below-floor or shadowing package is accepted | |
| `zap:<rule id>` | A ZAP rule's findings are ignored or downgraded | |
| `standard:<what>` | Any other rule, e.g. `standard:src/core/security CORS origin` | |

## Citing it

- **Lint:** the disable comment names the rule and cites the id after `--`:

  ```ts
  // eslint-disable-next-line security/detect-object-injection -- EX-001 key is one of three fixed names
  ```

  The rule `metayb/locked-disable` refuses a disable of a locked rule that cites no id, an unknown or expired id, an id for another rule, or one whose `files` do not list the file. A blanket `eslint-disable` (no rule named) is always refused.
- **ZAP:** the line in `zap/rules.tsv` cites the id in its reason: `10049<TAB>WARN<TAB>accepted until the CDN change, EX-004`. `npm run scan` stops if an IGNORE or WARN line cites no live `zap:` exception for that rule.
- **Licences and packages:** nothing to cite: the checks accept the package while its entry is live.

## Approval and expiry

1. The developer adds the entry and the cited change in the same PR, on the feature branch, with the reason and fix plan.
2. A **pod lead and a standards-group member** approve it (they are the two `approved_by` names; neither approves their own work).
3. **At most 90 days.** `npm run verify` (`check:exceptions`) fails on a missing field, a duplicate id, fewer than two approvers, more than 90 days, or an **expired** entry; an entry ending within 14 days is printed as a note.
4. Before it expires, the project fixes the code (and deletes the entry and its citations) or has it re-approved with new dates and a new reason if things changed.

## Security ADRs (accepted risks)

When the finding is right and the project accepts the risk, the exception links an ADR in the project's `docs/adr/`, numbered like its other ADRs, marked `type: security`, and never edited after approval (a change is a new ADR). Besides the usual context and decision, it states:

- **Deviates from:** the principle, checklist item or rule (`.metayb/security/`);
- **Risk accepted:** what could happen, and how likely;
- **Workaround:** what limits the damage meanwhile;
- **Accepted by:** the pod lead and the standards-group member.

AI tools surface security ADRs instead of arguing them again. The weekly `security-audit` lists every exception and security ADR, with expiry dates, so the standards group sees accepted risks without reading every PR.
