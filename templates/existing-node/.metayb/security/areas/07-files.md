# Files

Principles: [2](../principles.md#2-authorise-every-record) authorise every record (and file), [5](../principles.md#5-validate-all-input-at-the-boundary) validate all input at the boundary, [8](../principles.md#8-explicit-limits) explicit limits.

This page is for anyone handling uploads, downloads or spreadsheet imports. Exports and spreadsheet formula injection are covered in the [sending data out](10-sending-data-out.md) area.

## Major changes from current practice

- **Every upload route sets size and count limits.** multer's limits all default to unlimited.
- **multer 2.5.0 or later.** Every earlier version is affected by at least one published advisory.
- **Avoid SheetJS and ExcelJS: known vulnerable, they fail the SCA scan.** Both have known vulnerabilities with no fix on npm, which a dependency scan such as Checkmarx SCA flags. See "Spreadsheet imports".
- **Every download checks who may access that specific file,** the same way records are checked.

## Recommended setup

These are recommendations. The project team decides.

### Uploads

> **Not in the v0.1 template** (decided 2026-12-14): the route table gets upload and download support when the first project needs it. The planned shape: a route option `upload: { maxBytes, types, maxFiles }` that core turns into multer with limits on that route only, and a handler that returns a file result whose headers core sets. Until then, a project that needs files asks the standards group first.

- **Upload routes are declared in the route table like any other route,** with an action and a policy row. They are the only routes that accept a content type other than JSON (`API-DESIGN.md`).
- **Upload parsing runs in core, on upload routes only.** Features never touch Express's `req`, so a feature never mounts multer (the template default) itself. multer's README says *"Never add multer as a global middleware."*
- **Set `fileSize`, `files`, `fields` and `fieldNestingDepth`,** as the README recommends. Keep files in memory only when they're small, because large files held in memory can exhaust the server.
- **Check the file type three ways:**
  - against an allow-list of extensions;
  - by the file's actual content, using **file-type**, which reads the first bytes;
  - never by the `Content-Type` header the browser sends.

  file-type only recognises binary formats, such as images, PDF and xlsx. CSV, SVG and old `.xls` files are checked by parsing them.
- **Store files under a generated name,** such as a UUID, in a private Azure Blob container. The original filename is kept only as cleaned-up metadata.
- **Block SVG uploads by default,** unless the project needs them. SVG can contain scripts, which run when the file is opened directly.
- **Scan files shared between users for malware,** where the infrastructure provides scanning.

### Downloads
- **A file is a record.** Its metadata row has an owner, and the download looks it up through the feature's repository with the caller's `Scope` (`AUTHORIZATION.md`). Another user's file gets the same 404 as a file that doesn't exist.
- **Default: the server streams the file.** Most Metayb storage is private, and only internal servers can reach it.
- **Short-lived links** straight from storage to the browser are possible only if the infrastructure lets browsers reach storage. **Check with DevOps before building this,** so you don't build something the infrastructure can't support.
- **Either way, force a download** with `Content-Disposition: attachment`, so an uploaded HTML file can't run as a page on your domain. Headers are set in core, never in a feature.

### Spreadsheet imports

**Controls that apply whatever the library:**
1. **Cap the upload size before parsing** (the file size limit below).
2. **Cap the unpacked size and the row count while parsing,** so a small zip bomb can't grow to gigabytes.
3. **Validate every row with a strict Zod schema,** as for request input ([handling input](05-handling-input.md)), and write each row through the feature's repository with the caller's `Scope`, so access rules apply to bulk imports too.
4. **Wrap the library in one module.** If it's abandoned or gets a vulnerability, only that file changes.
5. **Parse public-facing imports in a separate child process** with memory and time caps. In tests, a worker thread didn't contain a crash, but a child process did. Imports by signed-in internal users can parse in the main process.

**Library options.** The project picks one:

| Option | Pros | Cons |
|---|---|---|
| **hucre** (read and write) | No dependencies, so nothing for a dependency scan to flag; built-in limits against zip and cell bombs; refused a hostile file cleanly in tests; streams large files; reads xlsx, xls, csv and ods | Young (about 8 months) and mostly one maintainer; needs Node 24; set its limits well below the defaults |
| **read-excel-file + write-excel-file** | Mature and widely used; runs on Node 22 | The reader crashed Node on a small hostile file in tests, so use it only in a child process with memory and time caps; recent writer versions carry dependency advisories, so check before pinning |
| **CSV-first** (csv-parse to read, csv-stringify to write) | Mature, widely used, streams, simple limits; Excel opens CSV | No styles, formulas or multiple sheets |

Evidence: research and a fact-check done for the MYB Secure Development Toolkit, December 2026. Re-check maintenance and advisories when choosing; `vet-dependency` helps.

**Avoid (known vulnerable, fails the SCA scan):**
- **SheetJS** in every form: the npm `xlsx` package (frozen at 0.18.5 with known vulnerabilities), its CDN releases (none since July 2024, and not from npm), unofficial npm mirrors, and packages that bundle or fork it, such as `node-xlsx` and `xlsx-js-style`.
- **ExcelJS** and its forks: 17 unfixed vulnerabilities in 4.4.0, its latest release.

## Company defaults

These are sensible starting points, not fixed rules. Projects change them to fit their needs.

- **File size limit:** 10 MB per file.
- **SVG uploads:** blocked.

## What the project decides

- Allowed file types, and size and count limits.
- Which spreadsheet library option it uses.
- Streaming or links, after checking with DevOps what the infrastructure allows.
- How long download links last.
- Whether files are scanned.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] Every upload route has size and count limits.
- [ ] File types are checked against an allow-list and the file's content, never the browser's header.
- [ ] Files are stored under generated names in private storage.
- [ ] Every download checks access to that specific file.
- [ ] Downloads are short-lived links or streamed by the server, and force a download.
- [ ] Imported rows are validated and written through the access rules.
- [ ] No vulnerable file libraries: multer 2.5.0 or later. Avoid SheetJS and ExcelJS: known vulnerable, they fail the SCA scan.

**Foundation**

- [ ] Spreadsheet parsing follows the five controls above.

## Checks and tests

- **Lint (the template's rules):** multer always has `limits`, and is never mounted with `app.use()`.
- **Dependency-policy check** in `.metayb/checks/`, run by `npm run verify`: no SheetJS (`xlsx`, `node-xlsx`, `xlsx-js-style`) or ExcelJS; multer at or above 2.5.0. The floors are a dated snapshot and are re-vetted with `vet-dependency`.
- **Reviewed by `pre-pr-review`** (security section): file-type checks by content, generated storage names, `Content-Disposition: attachment`, and the five spreadsheet controls.
- **DevOps:** no public storage containers. This is infrastructure, not code.
- **Tests:**
  - `[<feature>.<action>][uploads]`: an oversized upload is refused; an HTML or SVG file renamed to an allowed extension is refused;
  - `[<feature>.<action>][uploads]` and `[data-owner]` on the download: `test-user-b` can't download `test-user-a`'s file (404, the same as a missing file).
