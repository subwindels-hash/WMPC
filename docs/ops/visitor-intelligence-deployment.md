# Visitor Intelligence — Deployment & Rollback

Operational runbook for WMPC Visitor Analytics & Real-Time User Monitoring.
Privacy/security contract: `docs/security/visitor-intelligence-privacy-security.md`.

## 1. What ships

| Layer | Artifact |
| --- | --- |
| Schema | 6 models in `backend/prisma/domains/17_visitor_intelligence.prisma`; migration `backend/prisma/migrations/20261109120000_visitor_intelligence/migration.sql` (tables + literal RLS policies + platform config row + grants); historical migration covered by the [migration contract](../licensing/release-candidate.md#migration-verification) |
| API | `backend/src/routes/visitorIntelligence.routes.ts` mounted at `/api/v1/visitor-intelligence` from `backend/src/routes/index.ts` |
| Services | `backend/src/services/visitorTracking.service.ts` (write path), `backend/src/services/visitorAnalytics.service.ts` (reads, rollups, SSE fan-out) |
| Jobs | expiry (60 s), rollup (5 min), retention (24 h) inside `backend/src/jobs/sweeps.job.ts` |
| Frontend | tracker `frontend/src/lib/visitorTracker.ts` mounted from `frontend/src/app/Providers.tsx`; workspace `frontend/src/components/visitorIntelligence/VisitorIntelligenceWorkspace.tsx`; 11 pages under `frontend/src/app/dashboard/{admin,super-admin}/`; nav entries in `frontend/src/components/layout/Sidebar.tsx` |
| Tests | `backend/tests/visitorIntelligence.test.ts` (offline), `backend/tests/visitorIntelligenceRlsDb.test.ts` (live RLS/HTTP matrix, `WMPC_RUN_DB_TESTS=1`) |

## 2. Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `VISITOR_TRACK_RATE_LIMIT_MAX` | `60` | Heartbeats per minute per IP before 429 |

No other new variables: geography honors the existing geo-IP switches —
`GEOIP_TRUST_HEADERS` (default `true`; set to `false` when the origin is
directly reachable) and `GEOIP_HEADER_OVERRIDES_PRIVATE`. The trust switch is
global — it does not identify the requesting proxy by IP — so under the
default `true` the header path is only as strong as the ingress in front of
the origin. Every CDN country header is validated against the `country` table
by `trustedHeaderCountry()` in `backend/src/services/geoIp.service.ts` before
it can reach the map. Deploy behind a trusted ingress that strips and overwrites
`cf-ipcountry` / `x-vercel-ip-country`; otherwise set
`GEOIP_TRUST_HEADERS=false`. Configuration is stored platform-side, not in
`.env`.

## 3. Deploy steps

Run every `npm run …` command in this runbook (§3 and §5) from `backend/`;
§4 states the working directory for each verification gate explicitly.

1. Pre-checks (CI or local):
   - `npm run db:schema:check` (domain schema validation)
   - `npm run typecheck`
   - `npm test`
   - `npm run db:migrate:baseline:check` (read-only; never regenerate applied SQL)
2. Apply the migration (additive only — creates tables, never alters or
   drops existing ones):
   - `npm run db:migrate:deploy`
   - Verify: six new tables exist, each with
     `rowsecurity = true`, `forcerowsecurity = true` and a `tenant_isolation`
     policy; the `visitor_tracking_configurations` row `scope_key = 'platform'`
     exists with `tracking_enabled = true`.
3. Roll out the backend, then the frontend. The tracker is inert until the
   `/track` endpoint answers, so frontend-first or backend-first both degrade
   safely (frontend-first: heartbeats 404 → tracker keeps retrying and drops
   nothing that mattered; backend-first: no heartbeats yet → no rows).
4. Smoke-check:
   - `POST /api/v1/visitor-intelligence/track` with a valid random key returns
     201 with `stored: true` and `heartbeatIntervalSeconds`;
   - `GET /api/v1/visitor-intelligence/online` as an admin returns 200 with
     `enabled: true`;
   - `GET /api/v1/visitor-intelligence/realtime/stream` returns
     `event: snapshot` immediately and `: ping` comments every 15 s;
   - navigate the storefront in a private window → the session appears in
     Who's Online, the country bubble appears on the map, `visitor_analytics_daily`
     gains today's row after the next rollup tick (≤ 5 min).
5. Confirm privacy posture: no `ip_address`/coordinate columns anywhere;
   `SELECT * FROM visitor_sessions LIMIT 1` shows only `ip_hash` /
   `visitor_key` digests.

## 4. Verification gates (full)

Backend (from `backend/`): `npm run typecheck`, `npm test`, `npm run lint`,
`npm run db:schema:check`, `npm run db:migrate:baseline:check`,
`npm run privacy:check`, `npm run openapi:generate` then `npm run openapi:check`,
`npm run graphql:generate`, `npm run db:generate:offline`.

Frontend (from `frontend/`): `npm run typecheck`, `npm test`, `npm run lint`.

Repo root: `node scripts/verify-feature-freeze.mjs`, `npm run capability:check`,
`npm run docs:check`, `npm run sdk:check`, `npm --prefix backend run sbom:check`,
`npm --prefix backend run inventory:check`.

DB-gated acceptance evidence (staging with a migrated database):
`WMPC_RUN_DB_TESTS=1 npm test -- visitorIntelligenceRlsDb`.

## 5. Rollback

### 5.1 Fast kill (seconds, no deploy)

Super Admin → Analytics Configuration → turn Visitor tracking off
(`PUT /api/v1/visitor-intelligence/config` with `{"tracking_enabled": false}`).
The write path refuses every subsequent heartbeat (`stored: false,
reason: 'disabled'`), the tracker stops, and reads keep working over whatever
data exists. Individual surfaces can be muted independently:
`live_map_enabled`, `online_monitoring_enabled`.

### 5.2 Feature removal (code rollback)

The feature is additive and self-contained:

1. Revert the release commit (or redeploy the previous build). The frontend
   pages/nav and backend routes disappear together; the tracker script from
   the previous frontend build does not exist, so no heartbeats are sent.
2. Keep the tables. They are orphaned, not referenced by any other model
   (visitor rows reference users only with `ON DELETE SET NULL`), so leaving
   them costs nothing and preserves audit history.
3. Sweeps are part of `startSweepSchedulers()` in `backend/src/jobs/sweeps.job.ts`;
   the previous build's version simply does not schedule them — stale rows
   then age passively until re-deploy or manual purge.

### 5.3 Schema rollback (only if the migration itself must be reversed)

The migration is additive (CREATE TABLE / CREATE POLICY / INSERT config row),
so reversing it drops only visitor objects:

1. Ensure the application rollback (5.2) is already live — never drop tables
   under a running writer.
2. `npx prisma migrate resolve --rolled-back 20261109120000_visitor_intelligence`
   if the deploy must be marked reverted, then drop the six tables
   (`visitor_tracking_configurations`, `visitor_analytics_daily`,
   `visitor_page_views`, `visitor_activities`, `visitor_locations`,
   `visitor_sessions`) with `DROP TABLE … CASCADE` — policies and grants go
   with the tables.
3. Never regenerate the historical baseline or reset inventory claims. Require a
   reviewed forward migration and verify the migration contract against a
   disposable replay before proposing a new release.

### 5.4 Data-only purge (keep the feature, drop the history)

```sql
TRUNCATE visitor_page_views, visitor_activities, visitor_locations,
         visitor_sessions, visitor_analytics_daily CASCADE;
```

The platform configuration row in `visitor_tracking_configurations` is kept
(toggles survive); delete it too only to return to shipped defaults.

## 6. Post-deploy monitoring

- 429 rate on `/track` — lower `VISITOR_TRACK_RATE_LIMIT_MAX` pressure by
  confirming heartbeats ride the dedicated limiter (they must not appear as
  page-traffic violations).
- Audit rows: `visitor_online.view`, `visitor_realtime.stream_open`,
  `visitor_report.export`, `visitor_tracking_config.update` should appear when
  admins use the surfaces; silence on `/online` while dashboards are open
  means the audit write is failing (see `[admin-audit]` log lines).
- Rollup freshness: `visitor_analytics_daily` for today should update every
  ≤ 5 minutes while traffic flows.
- SSE health: dashboards show `live stream`; a permanent `polling` mode means
  the proxy is buffering — confirm `X-Accel-Buffering: no` survives the proxy.
