# Visitor Intelligence — Privacy & Security

**Scope:** WMPC native Visitor Analytics & Real-Time User Monitoring (the
"Visitor Intelligence" layer). This document is the privacy/security contract
for the feature: what is collected, what is never collected, how access is
enforced, and how data is retained and destroyed. It is separate from — and
must not be conflated with — Website Performance Analytics (Umami), which
remains a second, independent layer.

## 1. Data inventory

Six tables, created by `backend/prisma/migrations/20261109120000_visitor_intelligence/migration.sql`
over the models in `backend/prisma/domains/17_visitor_intelligence.prisma`:

| Table | Purpose | Identifying content |
| --- | --- | --- |
| `visitor_sessions` | one row per browser session | `visitor_key` = SHA-256 hash of a random local UUID; `ip_hash` = domain-separated SHA-256 of the client IP; country ISO code; device/browser/OS strings; role |
| `visitor_activities` | landmark actions (product view, checkout, search …) | hashed visitor key, path, entity type/id |
| `visitor_page_views` | per-page views | hashed visitor key, path, reduced referrer host |
| `visitor_locations` | country-level coarsening per session | ISO country, provider label, coarse metro label only |
| `visitor_analytics_daily` | pre-aggregated daily rollups | counters only — no per-visitor rows |
| `visitor_tracking_configurations` | platform configuration | toggles, clamped integers, privacy notice text, excluded-IP **hashes** |

All six carry `tenant_id`, indexes on the hot query paths, `ENABLE ROW LEVEL
SECURITY` + `FORCE ROW LEVEL SECURITY` and a literal `tenant_isolation`
policy; the platform configuration row is `tenant_id IS NULL` and only
reachable under `app.platform_role = 'SUPER_ADMIN'`.

## 2. What is never stored or shown

Pinned by tests in `backend/tests/visitorIntelligence.test.ts`
("privacy invariants") and enforced in the write path in
`backend/src/services/visitorTracking.service.ts`:

- **No raw IP addresses.** The client IP is hashed (`SHA-256("geoip:" + ip)`,
  truncated to 128 bits) before the first write; the raw value never reaches a
  column, log line or payload.
- **No exact locations, no GPS, no coordinates.** There are no latitude or
  longitude columns in any visitor table. Country comes from a CDN header
  (`cf-ipcountry` / `x-vercel-ip-country`) only when `GEOIP_TRUST_HEADERS` is
  enabled, only for ISO codes present in the `country` table
  (`trustedHeaderCountry()` in `backend/src/services/geoIp.service.ts`), and
  only behind an ingress that strips and replaces the header — otherwise from
  the hashed-IP country lookup. Never from client geolocation APIs.
- **No fingerprinting.** Session and visitor keys are random UUIDs generated
  in the browser (`crypto.randomUUID`); no canvas/audio/WebGL probing, no
  hardware hashes, no cross-site identifiers, no second user-identity system.
  Anonymous visitors cannot be re-identified across sessions beyond "same
  random visitor key", which is itself stored only as a hash.
- **No credentials or private customer data.** Passwords, PINs, payment
  details, tokens, emails and personal names are unreachable: the admin
  "Who's Online" projection (`ONLINE_SELECT`) is asserted to be free of
  `first_name`, `last_name`, `ip_hash`, `session_key`, `visitor_key`,
  `password`, `email` and token columns; signed-in sessions are labelled only
  as "Signed-in user" with the numeric `accountId`; and the reporting
  endpoints only read aggregates.
- **Referrers are reduced to their host** at ingestion — full URLs (with
  query strings, tokens or personal identifiers) are discarded before storage.
- **Paths are pathname-only.** The tracker sends `window.location.pathname`
  and never the query string or fragment; the backend strips both from any
  submitted path before the first insert (`sanitizePath()` in
  `backend/src/services/visitorTracking.service.ts`), so search terms,
  e-mails, identifiers or tokens that ride in a URL can never reach
  `current_path`, a page-view row or an activity row. This is asserted
  against the persisted row values in the privacy test suite.
- **UTM capture is limited to `utm_source`**; other campaign parameters are
  dropped at ingestion.

## 3. Access control (RBAC, enforced server-side)

Route wiring lives in `backend/src/routes/visitorIntelligence.routes.ts`; the
matrix below is asserted both in the offline suite
(`backend/tests/visitorIntelligence.test.ts`, "route wiring") and in the live
database suite (`backend/tests/visitorIntelligenceRlsDb.test.ts`):

| Endpoint | Anonymous | Customer/Vendor | Admin | Super Admin |
| --- | --- | --- | --- | --- |
| `POST /api/v1/visitor-intelligence/track` | allowed (rate-limited, privacy-filtered) | allowed | allowed | allowed |
| `POST /api/v1/visitor-intelligence/session/end` | allowed (rate-limited, own key only) | allowed | allowed | allowed |
| `GET /online`, `/map`, `/analytics`, `/traffic-sources`, `/reports` | 401 | 403 | 200 | 200 |
| `GET /realtime/stream` (SSE) | 401 | 403 | 200 | 200 |
| `GET/PUT /config` | 401 | 403 | 403 | 200 |
| CSV export (`/reports?format=csv`) | 401 | 403 | only when `export_role = ADMIN` | 200 |

Principles:

- **Every admin endpoint repeats the authorisation in middleware AND in the
  handler** — `authenticate` + `requireRoles('ADMIN','SUPER_ADMIN')` on the
  router, `requireRoles('SUPER_ADMIN')` on configuration, plus in-handler role
  branching (admin sessions are filtered from `/online` and the SSE payloads
  server-side; the client never decides what it may see).
- **Session-manipulation protection:** session/visitor keys must match
  `^[A-Za-z0-9_-]{8,64}$` (rejected before any database access); a tracking
  POST can only ever refresh *the row matching the presented key*, cannot
  change `user_id`, and cannot read anything — the response echoes
  configuration only. Server-derived fields (IP, country header, role of an
  authenticated caller) are never taken from the request body.
- **Rate limiting:** `visitorTrackLimiter` in
  `backend/src/middleware/rateLimit.middleware.ts` (60/min per IP, env-tunable
  via `VISITOR_TRACK_RATE_LIMIT_MAX`), with the heartbeat path excluded from
  the blanket page-traffic limiter so genuine heartbeats are not throttled as
  page loads. Admin reads ride the blanket limiter.
- **Audit logging** (`recordAdminAudit`, best-effort so audit failure never
  breaks a read):
  - `visitor_online.view` — every HTTP read of the detailed Who's Online list;
  - `visitor_realtime.stream_open` — every SSE connection open (not per tick);
  - `visitor_report.export` — every CSV export, with range and row count;
  - `visitor_tracking_config.update` — every configuration change, with the
    list of changed fields.

## 4. Consent, toggles and opt-out

- The master `tracking_enabled` switch, `consent_required`, the admin-traffic
  exclusion and the excluded-IP list are enforced **in the tracking write
  path before any insert**: refused requests return
  `stored: false` with a reason (`disabled`, `consent_required`,
  `consent_denied`, `excluded_ip`, `admin_excluded`, `invalid_key`) and write
  nothing.
- The browser tracker (`frontend/src/lib/visitorTracker.ts`) honours the same
  answer: it stops heartbeats when the server refuses, and restarts only if
  consent is later granted (`frontend/src/components/visitorIntelligence/VisitorConsentNotice.tsx`
  renders the configured privacy notice when consent is demanded).
- Excluded IPs are submitted as plaintext, hashed before storage, and only
  hash digests are ever returned by the API.
- `exclude_admin_traffic = true` removes admin sessions from Who's Online,
  the map, analytics and rollups.

## 5. Retention & deletion

- **Retention:** the daily sweep in `backend/src/jobs/sweeps.job.ts` purges
  raw rows older than `retention_days` (clamped 7–730) every 24 h; session
  expiry runs every 60 s using the configured inactivity timeout; rollups
  recompute every 5 minutes (today + yesterday, idempotent).
- **Erasure:** `backend/src/services/dataSubjectRights.service.ts` ERASEs
  `visitor_sessions`, `visitor_activities`, `visitor_page_views` (and the
  logistics country grants); ANONYMISE covers `global_logistics_agents`;
  `SENSITIVE_EXPORT_COLUMNS.visitor_sessions` protects `ip_hash`,
  `visitor_key` and `session_key` from subject-access exports.
- **Rollback of data collection:** flipping `tracking_enabled` to false stops
  all writes immediately without dropping tables; the retention sweep
  continues to age out whatever was already collected.

## 6. Acceptance-criteria traceability

| # | Criterion | Where enforced / tested |
| --- | --- | --- |
| 1 | Native feature in both dashboards | `frontend/src/components/visitorIntelligence/VisitorIntelligenceWorkspace.tsx`, `frontend/src/app/dashboard/{admin,super-admin}/…` pages |
| 2 | Approximate live map | `frontend/src/components/visitorIntelligence/WorldVisitorMap.tsx` (country centroids only) |
| 3 | Who's Online fields | `ONLINE_SELECT` in `backend/src/services/visitorAnalytics.service.ts`, asserted in privacy invariants |
| 4 | Analytics totals/metrics | `getVisitorAnalytics` + rollups in `backend/src/services/visitorAnalytics.service.ts` |
| 5 | Date filters + charts | `resolveRange` tests ("date filters"), recharts surfaces |
| 6 | Real-time with heartbeats + configurable timeout | SSE protocol in `backend/src/controllers/visitorIntelligence.controller.ts`, timeout sweep |
| 7 | Six nav items per dashboard | `frontend/src/components/layout/Sidebar.tsx` (Configuration is Super Admin only) |
| 8 | Super Admin configuration page | `frontend/src/components/visitorIntelligence/AnalyticsConfigPanel.tsx` + `PUT /config` RBAC |
| 9 | Six models, tenant isolation, RLS, indexes | `backend/prisma/domains/17_visitor_intelligence.prisma`, migration, `backend/tests/visitorIntelligenceRlsDb.test.ts` |
| 10 | RBAC + server-side authz everywhere | route wiring tests + live HTTP matrix in the DB suite |
| 11 | Session-key manipulation protection + rate limiting | key regex tests, `visitorTrackLimiter` wiring test |
| 12 | Audit logging of admin access to detailed sessions | `visitor_online.view` / `visitor_realtime.stream_open` / `visitor_report.export` / `visitor_tracking_config.update` |
| 13 | Retention/deletion | sweeps job + data-subject registry tests |
| 14 | Automated tests for the criteria above | `backend/tests/visitorIntelligence.test.ts`, `backend/tests/visitorIntelligenceRlsDb.test.ts` |
| 15 | Privacy/security + deployment/rollback docs | this file and `docs/ops/visitor-intelligence-deployment.md` |

## 7. Out of scope (by design)

- Exact addresses, city-level points, GPS — never, at any layer.
- Umami / Website Performance Analytics configuration — separate system.
- Vendor-level attribution of individual browsing identities to stores;
  top-products/top-stores views are aggregate counters only.
