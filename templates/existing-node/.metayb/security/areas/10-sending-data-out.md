# Sending data out

Principles: [2](../principles.md#2-authorise-every-record) authorise every record, [5](../principles.md#5-validate-all-input-at-the-boundary) validate all input at the boundary, [6](../principles.md#6-minimal-data-out) minimal data out, [8](../principles.md#8-explicit-limits) explicit limits, [11](../principles.md#11-safe-useful-logs) safe, useful logs.

This page is for anyone building exports, reports, emails or generated documents. Everything that leaves the application by a route other than an API response is covered here. Logging rules are in `LOGGING-AND-PII.md`; access rules in `AUTHORIZATION.md`.

Paths below are inside `apps/api/`.

## Major changes from current practice

- **Exports and reports apply the same access rules as screens.** An export that skips per-record checks returns everything.
- **User text is escaped wherever it lands:** email HTML, spreadsheet cells, PDFs.
- **Links in emails are built from the configured site address,** never from the request's `Host` header.

## Recommended setup

The libraries named here are template defaults or examples (R14); the rules hold whichever library the project uses.

### Exports and reports
- **Build them through the data layer** with the requesting user's scope: the export route declares its own action in `defineRoutes`, the feature's policy grants it, and the feature's repository reads through `ScopedAccess`. An export is a list, so it follows the same rules as lists (see [reading and writing records](04-reading-and-writing-records.md)).
- **Include only the columns the reader needs.** Personal data goes in only when the purpose requires it, and only the fields the entry's **Response** (and `pii` boundary) in `APPLICATION.md` allows.
- **Generate large exports as a background job** (see the [jobs area](09-jobs-and-machine-callers.md)). The job writes the finished file to storage, and the user downloads it through the app, which checks access first (see the [files area](07-files.md)). This avoids holding a request and a database connection open for minutes, and the job can retry if it fails.
- **Cap rows and size,** so one request can't pull the whole database. The export's limit is stated in its `APPLICATION.md` entry, and its query parameters go through a strict Zod schema like any route.
- **Take extra care with bulk exports.** They are the largest single movement of data out of the app, so double-check their access rules and the columns they include.

### Spreadsheet and CSV output
- **CSV: neutralise formulas.** A cell starting with `=`, `+`, `-`, `@`, a tab, CR or LF can run as a formula when opened in Excel. OWASP notes that its older quote-prefix fix *"is not reliable in Microsoft Excel after saving and re-opening"*. Use the CSV writer's formula-escaping option, such as csv-stringify's `escape_formulas: true`.
- **xlsx: write user text as text,** never as formula cells. Library options are on the [files page](07-files.md).

### Emails
- **Templates escape user text by default.** Never paste user input into email HTML.
- **Headers and subjects don't contain line breaks taken from user input,** which would allow extra headers to be injected.
- **Choose recipients carefully.** If a request can name any "to" address, for example in a "share this report" feature, the app can be used to send client data, or phishing emails from your real domain, to anyone.
  - **Prefer an allow-list** of company and client domains, such as the internal domain list, or addresses taken from records the user may access.
  - **If the client needs sharing to any address,** that's their decision. Send a link to the app rather than the data itself, and include only what the recipient needs.
- **Links are built from the configured site address,** a setting read through `src/core/config` and validated at startup. A reset link built from the request's `Host` header can point users to an attacker's site.
- **Emails link to the app rather than carrying sensitive data in the body,** unless the client requires otherwise. Email is forwarded, stored and synced to phones.
- **Sending never blocks the response.** The request hands the email to a background job and returns. If sending fails, the failure is logged through `src/core/logging` and shown in the app, so it can be retried.

### Generated documents (PDF)
- **User content is escaped** before it goes into the template.
- **If PDFs are rendered from HTML with a headless browser,** the renderer isn't allowed to fetch arbitrary URLs. Otherwise user content can make the server request internal addresses (see [calling external services](08-calling-external-services.md)).

## What the project decides

- Which exports exist, and their row limits.
- Which data each email and report contains (in the entry's **Response** and `pii` boundary).
- When an export is large enough to run as a job.

## Checklist

Every app meets these, however it's built. **Must:** its absence is a finding or a direct exposure; reviewers report these first. **Foundation:** makes the code secure by design and reviewable; reported in its own section and tracked by the weekly `security-audit`.

**Must**

- [ ] Exports and reports apply the requesting user's access rules.
- [ ] Exports and emails contain only the data their reader needs.
- [ ] CSV output neutralises formulas; xlsx output writes user text as text.
- [ ] Email templates escape user input; no user-supplied line breaks in headers.
- [ ] Email recipients come from an allow-list or accessible records, or open sharing is a deliberate client decision.
- [ ] Links in emails come from the configured site address.

**Foundation**

- [ ] Emails are sent in the background, and failures are logged and visible in the app.

## Checks and tests

- **Lint (the template's rules):** no `req.headers.host` used to build links.
- **Architecture (the template's lint and dependency-cruiser rules):** database clients are imported only in `src/core/db` and `*.repository.ts` files, so an export can't query the database around the repository and its scope.
- **Reviewed by `pre-pr-review`** (security section): CSV writers neutralise formulas, xlsx writes text cells, email templates escape user text, recipients are restricted, exports include only the columns the entry allows.
- **Per-operation tests** (run by `npm run verify`):
  - `[<feature>.<action>][data-owner]`: `test-user-b`'s export contains none of `test-user-a`'s records;
  - `[<feature>.<action>][response]`: an exported cell that starts with `=` doesn't run as a formula, and only the entry's columns are present.
