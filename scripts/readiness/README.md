# Local production readiness lab

These checks use an optimized `next build`, never `next dev` or a hosted deployment.
The runtime connects only to disposable local Supabase/PostgreSQL and Redis. Do not
point this lab at the root `.env`, a production account, or hosted credentials.

```text
scripts/readiness/                 Local Docker setup, load profiles, probes and report generator
tests/readiness/quick-invariants.test.ts
tests/readiness/browser/           Production E2E, accessibility and hero snapshots
vitest.config.mts
playwright.production.config.ts
output/playwright/readiness/       Ignored JSON evidence and report.html
```

Install the committed development dependencies and browser engines with:

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
```

The k6 runner uses the official, checksum-verified Windows k6 2.4.0 binary at
`output/playwright/tools/k6/k6-v2.4.0-windows-amd64/k6.exe`. Obtain it from the
[official k6 installation instructions](https://grafana.com/docs/k6/latest/set-up/install-k6/).

## Environment used

- Node 24, pnpm 11.7, Next 15.5.29; Docker Desktop Linux engine.
- Local Supabase CLI 3.4 stack `readiness-stack`, all project migrations and seed catalog.
- Runtime role `football_life_runtime`, TLS verified PostgreSQL, local Auth sessions.
- `rtg-qa-app`: 1 CPU, 1 GiB memory; private Docker network
  `rtg-readiness-internal` with `Internal=true`. No internet route.
- HAProxy TCP passthrough publishes HTTPS only at `127.0.0.1:3443`.
- Local Redis plus a Redis HTTP adapter implements the existing Upstash API.
  This tests application behavior, not the performance of hosted Upstash.
- 512 disposable identities; load users 0–499, browser login/logout users 500–502.
- Private certificates, passwords, sessions and keys live exclusively under ignored
  `output/playwright/readiness-secrets`. Never commit that directory or test traces.

## Preparation

`prepare-workspace.mjs` copies source to an ignored Docker build context, excluding
real environments and unrelated portrait assets. `bootstrap-local.mjs` applies
migrations, seeds the catalog and creates a least-privilege local runtime role.
It is **destructive to disposable catalog fixtures**; do not rerun against seeded
gameplay data. It requires local Supabase status JSON and a trusted local TLS
certificate prepared in the ignored workspace. `seed-users.mjs` adds fixtures.

Build using the local anonymous key as Docker's
`NEXT_PUBLIC_SUPABASE_ANON_KEY` build argument. The Dockerfile rejects an empty key.
The build context is `output/playwright/readiness-app`; use its Dockerfile.
Run with the ignored `runtime.private.env` and a read-only `/qa` certificate mount.
All scripts hard-code or validate local dependency addresses.

To resume the already provisioned disposable lab after it has been stopped:

```powershell
docker start supabase_db_readiness-stack rtg-qa-redis
docker start supabase_auth_readiness-stack supabase_rest_readiness-stack supabase_kong_readiness-stack supabase_inbucket_readiness-stack rtg-qa-redis-http
docker start rtg-qa-app
docker start rtg-qa-proxy
```

Wait for database readiness before the dependent services. Keep these ports local
and stop the lab after use: the Supabase CLI publishes its disposable service
ports on the host by default. The application proxy itself binds only loopback.

## Checks after the isolated app is running

```powershell
pnpm test:unit
pnpm test:production
node scripts/readiness/permissions.mjs
node scripts/readiness/refresh-users.mjs
node scripts/readiness/run-load.mjs smoke 1 10
node scripts/readiness/run-load.mjs scale 50 60
node scripts/readiness/run-load.mjs scale 100 60
node scripts/readiness/run-load.mjs scale 200 60
node scripts/readiness/run-load.mjs load 200 600
node scripts/readiness/run-load.mjs spike 200 60
node scripts/readiness/run-load.mjs stress 500 60
node scripts/readiness/run-load.mjs soak 100 600
node scripts/readiness/browser-performance.mjs
node scripts/readiness/volume.mjs
node scripts/readiness/session-refresh.mjs
node scripts/readiness/recovery.mjs
node scripts/readiness/verify-source.mjs
node scripts/readiness/report.mjs
```

Run capacity scenarios sequentially, without concurrent browser tests or builds.
Browser global setup resets only the disposable Redis budgets and restarts the
isolated app to clear its denied-identity cache. This prevents repeated browser
runs from consuming the real login guard. Never run browser setup during a load
or recovery scenario. Production rate limits are unchanged.
Inspect failures before increasing load. k6 aborts on threshold failures and the
observer stops at 90% of the app's memory budget. A passing 5% abort threshold is
not a release criterion: inspect every semantic error, including streamed errors
with HTTP 200. Requests have 4–6 seconds of think time between operations.

`run-checks.cjs` runs the existing 29 contract/domain suites **inside the isolated
app container**. It explicitly supplies the local integration database and rejects
skipped integration checks. Copy its sanitized JSON report out of the container.
The separate OAuth browser wrapper is excluded because its default target is not
this lab; auth/session/CSP checks and local login E2E cover those boundaries here.
Run `run-checks.cjs --extras-only` inside the same container for the nine remaining
account, profile, audio, SEO and squad assertion suites.

The load mix is authenticated homepage/list reads, owner-scoped career reads,
wheel previews and batched transfer display calculations. It does not establish
capacity for 200 simultaneous season commits, OAuth redirects or email delivery.
Existing integration suites exercise actual concurrent writes and rollback.

## Artifacts and interpretation

Sanitized JSON reports are in ignored `output/playwright/readiness`. Browser
failure screenshots go there too. Committed visual snapshots are **new baselines**
for this build and OS, not proof against an approved historical design. Generate
them intentionally with `--update-snapshots`; normal test runs must compare.

Browser performance uses cold/warm cache samples and a constrained 4 Mbps/80 ms,
4× CPU profile. It is lab evidence, not field Core Web Vitals. Branded splash time
is included; no animation duration is removed to inflate the score.

The volume fixture adds 10k then 100k synthetic careers across other owners and
captures actual owner query plans. It does not simulate 100k careers in one squad.
The inserted histories are minimal fixtures, not 100k complete 35-season careers.
Recovery temporarily stops only the disposable Redis HTTP adapter and restores it
in `finally`; do not run concurrently with other tests.

Local results cannot validate Vercel edge/serverless cold starts, hosted free-plan
quotas, global latency, multi-hour endurance or real Google OAuth/email. Those
require separately approved staging tests and service quota checks.

Vitest and k6 run through their CLIs. Playwright MCP is used for browser inspection;
the three-engine regression matrix runs through Playwright's existing CLI. The
k6 MCP extension download failed in this session; no MCP result is claimed for k6.

The local HTTPS harness keeps idle connections for 65 seconds. Node's default
5-second idle close raced k6's 4–6-second think time on reused POST connections.
Diagnostic runs using that default are excluded from capacity conclusions.
