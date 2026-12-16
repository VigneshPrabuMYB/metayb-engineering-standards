# zap/ · the local ZAP scan

`npm run scan` in a project runs OWASP ZAP's API scan against the app on the developer's machine, before a PR (AGENTS.md section 8). It is not a CI job; DevOps decide what runs in CI.

What it does (`scan.mjs`, decided 2026-12-15):

1. Starts PostgreSQL and the fake login service with `docker compose`, and recreates a separate `app_scan` database, so ZAP's attack requests never touch local data.
2. Writes the OpenAPI description of every route from the route table (`apps/api/src/openapi.ts`). The app never serves it, so the route list is not published.
3. Starts the API on `SCAN_PORT` (default 3999) against `app_scan`, with the rate limit raised (it is tested in `test/app/limits.spec.ts`).
4. Runs ZAP's API scan in Docker twice: **without login**, then **as `test-user-a`** with a token from the fake login service.
5. Fails on any **High or Medium** finding; Low and Informational are warnings. `rules.tsv` can change that per ZAP rule, each line with a reason.

Reports: `reports/zap/no-login.{html,json}`, `reports/zap/logged-in.{html,json}` and `reports/zap/openapi.json` (git-ignored).

Needs Docker and about 2 GB of free memory while ZAP runs. The first run downloads the ZAP image (about 1.5 GB). `ZAP_IMAGE` overrides the image; pinning it is DevOps' call.

`rules.tsv`: `<rule id><TAB><IGNORE|WARN|FAIL><TAB><reason>`. IGNORE only for a reviewed false positive; WARN for an accepted risk. Both cite a live `zap:<rule id>` exception from `.metayb/exceptions.yml` in the reason (`EX-NNN`); otherwise the scan stops before it starts. `zap/` is a protected path: changes need a pod lead and a standards-group member.

Tests: `test/scan.test.mjs` covers the decision logic (which findings fail). The Docker run is tried by hand.
