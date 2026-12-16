# Adding a dependency

Principle: [9](../principles.md#9-controlled-dependencies) controlled dependencies.

This page is for anyone adding, updating or removing a package. The project team owns its dependencies, and adding one needs the pod lead (`AGENTS.md` §6). The standards provide the package settings, the checks in `.metayb/checks/` that `npm run verify` runs, and the `vet-dependency` command, which checks a package before it's added.

The template is one repository with npm workspaces (`apps/api`, `apps/web`); the settings below live at the repository root and apply to both.

## Major changes from current practice

- **New package versions wait before they're installed.** Most hijacked releases are caught within days.
- **Package install scripts are controlled.** Attacks such as Shai-Hulud ran through them.
- **Packages are vetted before they're added.** Packages named like Node's built-in modules (such as `crypto` or `zlib`) are almost never needed, and are a known attack route.
- **Every version is exact, and `npm run verify` fails** on a range, a missing lockfile, a high or critical vulnerability, a production licence that isn't allowed, or a banned or too-old package.

## Recommended setup

### Standard rules (checked by `npm run verify`)
- **Exact, pinned versions.** Install with `--save-exact`; no `^`, `~`, `*`, `latest`, `1.x` or Git URLs. This includes `overrides`: a vulnerable transitive dependency is fixed with an exact npm `override`, removed again once the parent package ships the fix (`check:pinned`).
- **No high or critical vulnerability** reported by `npm audit`, across all dependencies, development tools included. An audit that can't run (no network) fails rather than passes (`check:audit`).
- **Licences on the allow-list, production dependencies only.** Development tools aren't shipped, so their licences don't bind client deliverables. Anything else needs an entry with a reason in `.metayb/licence-exceptions.yml`, approved by the pod lead (`check:licences`; the allow-list is `.metayb/licences.yml`).
- **No banned packages, no versions below a known-problem floor, no packages that shadow Node's built-in modules.** `npm audit` only knows advisories in the GitHub database, so these are checked separately, from the list in `.metayb/dependency-policy.yml` (`check:deps-policy`, see Company defaults).

### Before adding a package
- **Check whether it's needed.** Node, Express, React or an existing dependency may already do the job.
- **Ask the pod lead.**
- **Run the `vet-dependency` command.** It checks:
  - maintenance and release history;
  - who publishes it;
  - known vulnerabilities;
  - install scripts;
  - licence;
  - adoption;
  - whether the name is one character off a popular package.

  It reports back before anything is installed. AI agents sometimes suggest packages that don't exist, and attackers register those names.
- **Install it exactly, in the workspace that needs it:** `npm install --save-exact <package> -w apps/api` (or `-w apps/web`; add `-D` for a development tool). Then run `npm run verify` and fix what it reports.

### Package manager settings

The template uses npm. `check:licences` reads `package-lock.json`, so a project that moves to another package manager replaces that check as well (R14).

| Setting | npm (template default) | pnpm |
|---|---|---|
| Waiting period | `min-release-age` in days, in the root `.npmrc`. Needs npm 11.10.0 or later; older npm silently ignores it, so the project sets a minimum npm version | `minimumReleaseAge` in minutes. On by default since pnpm 11 |
| Exception for an urgent fix | `min-release-age-exclude`, for that package | `minimumReleaseAgeExclude`, for the exact version |
| Install scripts | `allowScripts` in `package.json`: the packages allowed to run one, pinned to the version (`npm approve-scripts <package>`, npm 11.16+). npm warns about any other, and blocks them by default from npm 12. `ignore-scripts=true` is not used: it has no allow-list and also stops the project's own `pre`, `post` and `prepare` scripts | `strictDepBuilds` on by default, with `allowBuilds` listing the exceptions: a real allow-list |

The template's allow-list holds the five packages that need one: `lefthook` (installs the Git hooks), `prisma` and `@prisma/engines` (database engines), `@swc/core` (compiler binary) and `@parcel/watcher` (file watcher). Removing `lefthook` from it means the hooks must be installed another way (`npx lefthook install`).

- **Commit the lockfile.** `check:pinned` fails without one. Install with `npm ci`, which installs exactly what the lockfile records. AI tools don't edit lockfiles without the developer (the `protect-files` guard).
- **Let updates arrive as pull requests** from Dependabot or Renovate, where DevOps have set one up for the repository, and review and merge them. An update request nobody acts on protects nothing. The weekly `security-audit` flags update requests left open. Security fixes skip the waiting period, through the exception setting above, for that package only.
- **Remove packages that are no longer used.**

## Company defaults

These are sensible starting points, not fixed rules. The parts `check:deps-policy` enforces are set aside per project only through an entry, with a reason, in `.metayb/dependency-exceptions.yml`.

- **Waiting period:** 15 days: `min-release-age=15` in the root `.npmrc`, with `"engines": { "npm": ">=11.10.0" }` in the root `package.json`. On pnpm: `minimumReleaseAge: 21600` (minutes) in `pnpm-workspace.yaml`.
- **Install scripts:** only the packages in `allowScripts`, pinned to the version (decided 2026-12-14). A new entry, or an upgrade of a listed package, is approved again by the pod lead, like a new dependency; `vet-dependency` reports a package's install scripts. On pnpm, leave `strictDepBuilds` on and list approved exceptions in `allowBuilds`.
- **Known problem versions, vetted on 7 December 2026:**
  - `multer` below 2.5.0;
  - `axios` below 1.21.0;
  - npm `xlsx` 0.18.5 (and its copies `node-xlsx` and `xlsx-js-style`), and `exceljs`: see the [files area](07-files.md);
  - `next` below 16.4.5, or below 15.5.29 on the 15.x line.

  This list is a snapshot, not a maintained guarantee. The banned packages and floors that `check:deps-policy` enforces are kept, dated, in `.metayb/dependency-policy.yml`, which the standards own and projects don't edit; the check warns when it is more than 90 days old. If the list is older than that when you read it, don't rely on it: run `vet-dependency` and `npm audit` yourself. The method on this page is the policy; the list is only an example of what it finds.
- **Names that shadow Node's built-in modules** (`crypto`, `zlib`, `fs`, `path`, `http`, `https`, `child_process`, `os`, `net`, `tls`, `dns`, `cluster`, `http2`, `worker_threads`) are refused as direct dependencies; use `node:<name>`. Browser polyfills such as `buffer`, `events`, `util`, `url`, `process`, `punycode` and `stream` are deliberately not on the list.

## What the project decides

- Which packages it uses, after vetting and with the pod lead's approval.
- Which packages may run install scripts.
- When to make an exception to the waiting period for an urgent fix.
- Exceptions to the dependency policy (`.metayb/dependency-exceptions.yml`) and to the licence allow-list (`.metayb/licence-exceptions.yml`), each with a reason, approved by the pod lead.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] A waiting period is set, and the package manager version supports it.
- [ ] Install scripts are controlled, as decided when the project started, with any exceptions reviewed.
- [ ] The lockfile is committed, and installs use it exactly.
- [ ] Every dependency and override is an exact version.
- [ ] Known-vulnerable versions are absent, checked by a current audit rather than an old list: no high or critical `npm audit` finding, no banned package, nothing below a floor.
- [ ] Production dependencies have allowed licences, or an exception with a reason.
- [ ] Unused packages are removed.

**Foundation**

- [ ] Every new package was vetted (`vet-dependency`) and approved by the pod lead before it was added.
- [ ] No package shadows a Node built-in module.

## Checks and tests

- **`npm run verify`** (scripts in `.metayb/checks/`; DevOps may run it in their CI):
  - `check:pinned`: exact versions, overrides included, and a committed lockfile;
  - `check:audit`: `npm audit` high or critical fails, and so does an audit that can't run;
  - `check:licences`: production dependencies on the allow-list or excepted;
  - `check:deps-policy`: banned packages and versions below a floor anywhere in the installed tree, and direct dependencies that shadow Node's built-in modules.
- **Before adding:** the `vet-dependency` command.
- **Reviewed by `pre-pr-review`** (security section): package settings still present (waiting period, install scripts), new install-script exceptions, a new dependency without vetting.
- **Weekly `security-audit`:** update requests left open, unused packages, a dependency-policy list that is out of date.

DevOps's Checkmarx SCA scan stays the independent check at the gate.
