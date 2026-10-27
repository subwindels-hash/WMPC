# Dashboard audit — 2026-10-25 (continued verification session)

Supersedes `docs/DASHBOARD_AUDIT_2026-10-21.md` for the scope below. Everything in
this report was executed against a **running backend** with **seeded data**, not
inferred from source reading.

## 1. What was in scope

| Surface | Size |
| --- | --- |
| Dashboard pages (`frontend/src/app/dashboard/**/page.tsx`) | **55 pages / ~13,726 lines** |
| Backend HTTP routes | **1,935 operations** (841 GET), 1,526 OpenAPI paths |
| GraphQL | 841 queries / 1,094 mutations |
| Controllers / test files | 217 / 355 |

## 2. How it was tested (and what was *not*)

**Performed**

- Local backend on :5000 (`node --env-file=.env.local --import tsx src/index.ts`)
  against embedded PostgreSQL + Redis, **115 migrations + demo seed**.
- Real logins for all seven seeded identities (`superadmin@`, `admin@`,
  `controladmin@`, `vendor@`, `customer@`, `delivery@`, `testcustomer@windels.test`,
  password `Password123!`), tokens refreshed through a throwaway re-login script (verification tooling, not committed).
- **Per-page endpoint extraction**: every literal `api.get(...)` in the 55 pages
  was called with the role that renders it — **113/113 returned 2xx**
  (verified with a throwaway per-page sweep script, not committed). Paths built
  from component state were exercised
  inside the flow scripts instead.
- **Mutation flows** (~30 throwaway scripts, not committed): create → read → update →
  delete/status transitions, duplicate-submit, unknown id, wrong role, invalid
  payload, and refresh-equivalent re-reads for blog, announcements, plans,
  feature flags, settings, features, orders/ops, vendor, store builder, page
  builder, content, newsletters, gift cards, super admin, delivery, auctions,
  CRM/support, batch-2 admin, AI workforce, affiliates, legal, campaigns,
  BI reporting, SEO intelligence, monetization.
- **Role matrices** (ADMIN / SUPER_ADMIN / CONTROL_ADMIN / VENDOR / CUSTOMER /
  DELIVERY) on the sensitive reads and writes; cross-role 403s re-verified after
  each change.
- **Regression**: frontend `tsc --noEmit` (clean), `next build`
  (compiled, 277 static pages, **55 dashboard routes emitted**), backend Vitest
  (see §5), plus the derived-artifact gates (GraphQL/OpenAPI/SDK/portal/SBOM).

**Not performed — do not read this report as browser acceptance**

- No Playwright/Chromium run (browser download unavailable in this environment),
  so **no click-level, focus, responsive-breakpoint or hydration assertion** was
  made. Desktop/mobile layout and in-browser console errors remain unverified.
- No staging deployment. Nothing was promoted to production.

## 3. Defects found and fixed

Each fix was verified live immediately after the change; the regression suites in
§5 were re-run afterwards.

### Money, state machines and delivery

1. **Scheduled reports were never delivered, while the system reported success.**
   `dispatchDueReports` called `notify(0, { channels: ['EMAIL'] })`; the queue
   worker resolves its recipient with `user.findUnique({ where: { id: 0 } })` and
   returns early — so every scheduled report vanished, yet `dispatched` was
   incremented and `next_run_at` advanced. Fixed in
   `services/biReporting.service.ts`: mail each configured recipient directly,
   add an in-app copy for recipients who have accounts, and report
   `{ dispatched, failedDeliveries }` honestly. *Verified*: dispatch of report 3
   returned `dispatched: 0, failedDeliveries: [{reportId: 3, recipients:
   ['ops@windels.test']}]` with no SMTP configured (previously it claimed
   `dispatched: 1`); report 4 (`admin@windels.test`) additionally produced the
   in-app notification for user 11.
2. **Scheduled-report validation accepted unusable schedules.**
   `recipients` could be empty and `schedule` was any string (silently treated as
   daily). Now `schedule` ∈ DAILY/WEEKLY/MONTHLY and `recipients` is 1–50 valid
   emails; the reports page validates and requires the field before submitting.
   *Verified*: empty recipients → 400, `nope` → 400, `quarterly` → 400, valid →
   201 and listed.
3. **Refund visibility was wrong for two roles** (`refund.service.ts` /
   `refund.controller.ts`): vendors saw an empty queue (fixed earlier, re-verified:
   VENDOR 1 row) and CONTROL_ADMIN — a read-only oversight role that already reads
   the platform disputes queue — was scoped to its own customer orders and always
   got `[]`. CONTROL_ADMIN now reads platform-wide: 2 rows, identical to ADMIN and
   SUPER_ADMIN, while approve/reject stay ADMIN/SUPER_ADMIN-only.
4. **Operational alerts could be un-resolved.** `acknowledgeAlert` updated the row
   unconditionally, so acknowledging a RESOLVED incident moved it back to
   ACKNOWLEDGED *with* `resolved_at` still set. Now a conditional
   `updateMany(status: 'ACTIVE')` claim → `409 ALERT_NOT_ACKNOWLEDGEABLE` for a
   closed alert, `404 ALERT_NOT_FOUND` for an unknown id. *Verified*: create →
   ACKNOWLEDGED 200, second ack 409, resolved alert 409, id 999999 404, resolve
   200.
5. **Refunds, gift-card batches, auction config, banner deactivate, builder
   experiments** (earlier findings, re-verified this session): refund
   approve/reject moves money exactly once (customer +500 / vendor −500, order →
   REFUNDED) and rejects a gateway-sourced refund with
   `400 GATEWAY_REFUND_REQUIRED`; duplicate request → `409 REFUND_EXISTS`;
   experiment variant documents now reject duplicates
   (`DUPLICATE_VARIANT_DOCUMENT`, 75/75 visual-builder tests); banner delete is an
   audited soft-deactivate matching the UI copy; auction config save is
   SUPER_ADMIN-only and the page hides the editor for other roles.

### Validation, error reporting and contracts

6. **Upstream provider failures were reported as internal errors / swallowed.**
   `mapUpstreamError` now classifies timeouts and connection failures:
   `POST /ng/admin/providers/{vtpass,vonage}/test` → **502 `UPSTREAM_UNAVAILABLE`**
   with a human-readable message instead of a 500 or a fake success.
   `tests/errorHandlerRedaction.test.ts` was split so `ETIMEDOUT` /
   `UND_ERR_CONNECT_TIMEOUT` assert the `UPSTREAM_TIMEOUT` branch (19/19 pass).
7. **NaN-unsafe numeric query parameters.** `?limit=abc` / `?days=abc` produced
   500s on several admin reports. `src/utils/queryParams.ts` `numberParam` is now
   applied to the admin reporting controller, Telegram analytics, AI-SOC events,
   developer audit log and gift-card-trading redemptions; all return 200 with a
   sane default. Verified with a throwaway probe script (not committed — it
   drove the running API and asserted the status codes only).
8. **Prisma errors leaked as 500s** — `mapPrismaError` maps unique/FK/not-found
   violations to 409/400/404 with stable codes.
9. **AI workforce ignored the agent the caller asked for.**
   `POST /ai-workforce/tasks` accepted only `agentKey`; an `agentType` body (the
   name the API itself returns on tasks and uses in `/agents/:agentType`) was
   stripped by Zod and the task silently ran on the default profile. Now both
   names are accepted, a mismatch is `400 CONFLICTING_AGENT`, and an unknown
   agent is `400 UNKNOWN_AGENT_PROFILE`. *Verified*: `agentType:'fraud-sentinel'`
   → task routed to `fraud_sentinel`; `bogus-agent` → 400; conflicting pair → 400;
   identical pair → 201.
10. **`GET /seo-intelligence/products/:id` returned `200 {data: null}`** for a
    missing product, indistinguishable from "no SEO metadata yet". Now
    `404 PRODUCT_NOT_FOUND` (the page already renders its "feed unavailable"
    state).
11. **SEO settings/security-config exposed unusable controls to ADMIN.** The page
    rendered "Save setting" and the audited security-config form for plain ADMINs
    although both PUTs are SUPER_ADMIN-only, so every save returned
    `403 FORBIDDEN`. The page now reads the role from the store
    (`state.auth.user.roleName`, the pattern already used by `admin/auctions`) and
    shows "Super Admin only" instead of a dead button.
12. **Withdrawal-policy editor could only fail vaguely.** An emptied numeric input
    became `0`, the API answered `400 VALIDATION_ERROR "Invalid request data"` and
    the operator never learned which field was wrong. The panel now pre-validates
    the positive-only numbers and surfaces Zod detail rows
    (`field: message`) in the banner and toast.
13. **Derived documentation drift.** `publicApiReference` / `frontendApiContract`
    failed because the recorded source digests no longer matched
    `src/index.ts` and `middleware/errorHandler.ts`. Regenerated
    `docs/api-reference-review.json` + `docs/windels-platform.openapi.yaml`
    (29 operations / 13 groups) and re-pinned the derived counts in
    `docs/ops/production-status.json` (1,526 paths / 1,935 operations / 1,094
    mutations), then regenerated GraphQL, SDKs (×5), portal and SBOM.

### Earlier fixes re-verified in this session

Blog admin author resolution; feature-control cache invalidation; gift-card
platform/catalog batch creation; hashing `omit` on user/product responses;
`numberParam` adoption (see 7).

## 4. What was confirmed working (not just "present")

- **Auth & roles**: login/refresh rotation for all seven identities; the role
  matrix on admin stats, financial/operations overview, refunds, moderation,
  auctions, SEO, gift cards, CRM, delivery, AI workforce.
- **Money paths**: refund approve/reject incl. wallet movement, escrow and
  gateway fail-closed branches; gift-card redemption/withdrawal policy read →
  audited update (version bump 1→2) → customer view; controlled-desk provider
  create (201) → test (200 `HEALTHY`) → catalogue sync (200) → secrets write
  (200, values only ever returned masked, `••••3456`) → empty secrets 400 →
  unknown provider 404.
- **Content & commerce**: blog/announcements/newsletters/campaigns, plans,
  feature flags, store builder, page builder (create → add blocks → read back),
  products, orders (status graph enforced), shipments/delivery jobs, shipments
  proof, auctions (config + dispute), support/CRM queue (assign → start → resolve
  → escalate → reopen → close), affiliates, legal requests, animal-marketplace
  policy, search quality, launch readiness, control-admin read-only panels.
- **Reporting**: executive summary, `/bi/scheduled` create/list/dispatch,
  marketplace health, revenue forecast, financial summary CSV, operations
  telemetry (degrades to `DEGRADED` payload rather than throwing).
- **Failure handling**: unknown ids → 404, wrong role → 403, duplicate submit →
  409 where a natural key exists, malformed payloads → 400 with field details,
  provider outage → 502 with a friendly message.

## 5. Tests run

| Suite | Result |
| --- | --- |
| Frontend `npx tsc --noEmit` | clean |
| Frontend `next build` | compiled, 277 static pages, all dashboard routes |
| Backend `vitest run` (full, after all fixes) | **356 files, 0 failed — 3,346 passed, 508 skipped (4,368)**. An intermediate run reported 3 failures, all stale derived artifacts (`docs/portal/*`, the `errorHandler.ts` sha256 pin); both were regenerated and the suite re-ran green — see §6 |
| Frontend `vitest run` | 123 files, **1,123 passed, 0 failed** |
| `verify-inventory.mjs` (all measured flags) | green: 1,526 paths / 1,935 operations / 841 queries / 1,094 mutations / 731 RLS tables¹ / 3,346 backend tests / 1,123 frontend tests / 277 static pages |

¹ Corrected 2026-10-27: the counter missed `FOREACH … EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY')` loops, so the true isolated-table count at the time was **768**, not 731. The checker reads both spellings now (see `SESSION_TRACKER.md` §Session 42).
| `errorHandlerRedaction` | 19/19 |
| `adminReportingQueryParams` | 7/7 |
| `tenantIsolationTenantContextAdoption` | 228/228 |
| `visualBuilder` ×3 | 75/75 |
| `publicApiReference` + `frontendApiContract` | 14/14 |
| `platformSbom*` | 7/7 |
| Derived-artifact / documentation gates | 25/25 |
| Re-run after regeneration (`publicApiReference`, `documentationPortal`, `productionDocumentationStatus`, `graphqlSchema`, `platformSdk`) | 31/31 |
| New `scheduledReportDelivery` regression test | 7/7 |

### Derived artifacts after the last source edits

The full run reported three failures, all documentation drift rather than product
behaviour: `docs/portal/index.{html,json}` and the `errorHandler.ts` sha256 pin in
`docs/api-reference-review.json` no longer matched the tree. Regenerated both
(`generate-public-api-reference.mjs --accept-source-changes`,
`npm run docs-portal:generate`); the five affected suites now pass 31/31.

## 6. Remaining issues (known, not fixed)

Verified-open, with the reason they were left:

- **No browser-level verification.** Playwright/Chromium cannot be installed here.
  Responsive layout, keyboard/focus behaviour, in-browser console errors and
  hydration warnings on all 55 pages remain unverified; `next build` is only a
  compile/typecheck stand-in.
- **Dev SMTP is unconfigured**, so email delivery cannot be confirmed end-to-end.
  The dispatcher now *reports* that failure instead of hiding it; staging must
  verify a real message.
- **Gateway refunds fail closed** (`400 GATEWAY_REFUND_REQUIRED`) — there is no
  gateway refund adapter by design; paystack/flutterwave refunds need a provider
  integration before that branch can complete.
- **Gift-card trading is config-disabled** in this environment
  (`GIFT_CARD_TRADING_DISABLED`, 503 on customer-facing trade endpoints). Admin
  configuration surfaces were verified; the customer trading journey could not be
  exercised while the switch is off.
- **`notify()` silently drops a notification when the recipient id does not
  exist** (queue worker `if (!user) return`). Fixed at the one caller that relied
  on it (§3.1); the general contract is unchanged and should be reviewed.
- **`GET /shipments/driver/jobs` has no role gate** — it scopes by
  `delivery_user_id = caller`, so a non-driver receives `200 []`. Not a leak, but
  the endpoint would be clearer behind `requireRoles('DELIVERY', 'ADMIN',
  'SUPER_ADMIN')`; left as-is to avoid changing a contract the delivery app uses.
- **Reporting endpoints that legitimately return `[]`** in a small dataset
  (`monetization/featured`, `subscriptions/admin/all`) were checked against the
  tables and are empty because the seed has no rows, not because of a bug.
- **`CONTROL_ADMIN` write paths** remain ADMIN/SUPER_ADMIN-only by design.

## 7. Data state left behind (dev database only)

Business-flow artifacts from the verified tests are intentionally left in place so
the evidence can be re-inspected: refund 1 `COMPLETED` (order 1 `REFUNDED`),
refund 2 `REJECTED`, experiment 1 `COMPLETED`, builder document 3, product 6,
auction 1, banners 2 and 4 deactivated ("Soft delete probe"), campaign 3 `SENT`,
SEO platform setting 23 (`default_description`), support ticket 1 closed, legal
data request 1 `PENDING`, order 2, shipment 1, gift-card withdrawal policy
version 2.

Synthetic probe rows were removed at the end of the session (scheduled reports,
the temporary operational alert, probe AI-workforce tasks, the `auditdesk`
controlled-desk provider and its vault secrets, the probe notification), wallets
for users 7 and 9 were returned to 1,000 NGN, and the seeded customer username was
restored.

## 8. Before staging sign-off

1. `npx playwright install chromium` on a machine that allows the download, then
   run the dashboard sweep at 1440×900 and 390×844, asserting no console errors and
   no failed requests per page.
2. Configure SMTP in staging and confirm a scheduled report is delivered to a real
   mailbox (and that a failed recipient appears in `failedDeliveries`).
3. Enable gift-card trading + instant withdrawals behind the release gate and
   walk the customer journey (quote → verify → redeem → wallet → withdrawal) in
   sandbox.
4. Re-run the full backend suite and `next build` on staging; attach the logs to
   the release record. **Do not deploy to production before these pass.**
