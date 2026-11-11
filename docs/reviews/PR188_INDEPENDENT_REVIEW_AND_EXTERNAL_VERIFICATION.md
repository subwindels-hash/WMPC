# WMPC PR #188 — Independent Review and External Verification Preparation

**Repository:** `subwindels-hash/WMPC`  
**Review target:** PR #188, commit `91fb48b`  
**Review type:** static code review and verification preparation; not a release approval  
**Release decision:** **NO GO — DO NOT MERGE OR DEPLOY**  
**Implementation changes made during this review:** none; this document is review evidence only.

## Status conventions and evidence limits

- **PASS:** the stated local check has supporting evidence. It does not imply external Google acceptance.
- **FAIL:** executed evidence contradicts the expected result.
- **BLOCKED:** a named prerequisite prevents execution.
- **NOT RUN:** the check has not been executed and is not claimed.
- Existing automated Google/Meta tests use mocks, pure functions and source assertions. They are not actual Google OAuth, GAQL, Tag Assistant or conversion-diagnostic evidence.
- No staging/production migration, real Google request, production tracking activation, deployment or merge was performed in this phase.

# 1. Independent code review report

## Scope reviewed

Reviewed the Google settings and public projection, OAuth state/callback/token lifecycle, AES-GCM envelope, API client and GAQL aggregation, admin/customer routes, tenant contexts, payment hooks, conversion mapping, browser claims, worker leases/retries, Prisma schema/migration/RLS, tag loader, Consent Mode v2, enhanced identifiers, all lifecycle instrumentation, admin reporting UI, privacy/consent notice and automated tests.

## Confirmed sound design elements

These are code-review observations, not external verification:

- Google Ads is disabled by default and activation timestamps prevent historical backfill.
- Purchase value, currency, items and transaction ID are derived from persisted paid orders, not browser payment declarations. Pending, failed, cancelled, demo and refunded/refund-pending orders are excluded.
- `(event_key, transaction_id)` uniqueness and `skipDuplicates` provide a database deduplication boundary; worker compare-and-set leases reduce duplicate concurrent delivery.
- OAuth state has an HMAC, expiry, nonce shape and customer/admin binding; authorization codes are single-use at Google. State/provider errors are not placed in the callback URL.
- Refresh/access tokens are encrypted using AES-256-GCM with random IVs and an HKDF-derived, domain-separated key. Production requires a dedicated encryption key.
- Settings/OAuth mutations are Super Admin routes with rate limiting and audit records. Public configuration omits OAuth credentials and the Google customer ID.
- Consent signals default to denied before this module loads its tag. Monetary browser events cannot be emitted through the ordinary frontend tracking function.
- GAQL reporting performs reads only; no campaign mutation method was found. Zero-denominator derived metrics become unavailable rather than invented values.
- The additive migration introduces no foreign keys or rewrites to existing payment/order tables.

## Requirement assessment

| Area | Assessment | Evidence/status |
|---|---|---|
| OAuth security | HMAC/encryption present; callback reauthorization and disconnect recovery defects remain | **FAIL** — GA-06, GA-07 |
| Secret masking | Strong response/log boundaries; key rotation and corrupt-envelope recovery need work | **PASS** for static masking; **BLOCKED** for external inspection |
| Super Admin/audit | Mutations protected; callback does not revalidate the initiating administrator | **FAIL** — GA-06 |
| Tenant isolation | Scoped Prisma calls present; migration RLS is weaker than repository policy | **FAIL** — GA-05 |
| Consent Mode v2 | Default-denied commands present; send-time and Google-only controls defective | **FAIL** — GA-01, GA-04 |
| Remarketing/enhanced conversions | Feature flags and SHA-256 present; lifecycle cleanup/eligibility defects remain | **FAIL** — GA-09, GA-10 |
| 13 event keys | All keys exist; latest Sign Up exclusion is not preserved | **FAIL** — GA-08 |
| Verified purchase/outbox | Server evidence and dedupe present; claim acknowledgement and reconciliation defective | **FAIL** — GA-02, GA-03 |
| Retry/dead-letter | Temporary/permanent retry taxonomy present; missing prerequisites dead-letter prematurely | **FAIL** — GA-02 |
| GAQL correctness | Query/aggregation are plausible; actual account/API response is unverified | **NOT RUN** externally; GA-13 risk |
| Migration safety/rollback | Additive DDL present; RLS hardening and tested rollback procedure absent | **FAIL** — GA-05; rollback **NOT RUN** |
| Automated coverage | Broad mocked coverage, but missing the defect cases below | **PASS** locally; insufficient for release |

# 2. Findings and severity register

Severity reflects release risk, not an assertion that exploitation occurred. Every correction requires separate approval before implementation.

| ID | Severity | Confirmed finding | Impact | Proposed correction (approval required) | Required regression evidence |
|---|---|---|---|---|---|
| GA-01 | **HIGH** | `deliverGoogleAdsEvent` checks global active/test mode but not current event enablement or current account consent before upload. | A queued conversion can upload after its event is disabled or consent is withdrawn. | Recheck event enablement and current consent immediately before API delivery; suppress revoked/disabled rows without retry; preserve verified financial evidence separately from advertising eligibility. | Withdrawal/disable before each retry state proves zero Google calls; consent restoration must not backfill. |
| GA-02 | **HIGH** | Missing click ID or conversion-action resource throws non-retryable 422 and becomes `DEAD_LETTER` on the first worker attempt. Existing test explicitly pins this behavior. | Attribution/configuration arriving later cannot recover the conversion; UI guidance that PENDING can mean missing attribution is misleading. | Treat missing prerequisites as deferred/waiting, with bounded retention and operator-visible reason; requeue when attribution/configuration arrives. Reserve dead-letter for permanent Google rejection/exhausted transient retries. | Attribution-before-worker, attribution-after-worker and late-configuration tests. |
| GA-03 | **HIGH** | Reconciliation repeatedly reads only the newest 200 paid orders/travel bookings. | Sustained volume above the batch size can permanently starve older orders whose post-commit enqueue failed. | Use a resumable cursor or anti-join/window for missing outbox rows; paginate until caught up with deterministic ordering and operational lag metrics. | More than 500 missed orders with continuing new payments; prove eventual oldest-first recovery. |
| GA-04 | **HIGH** | Browser claim sets `browser_claimed_at` before the browser confirms dispatch. Returning rows is treated as consumption even if parsing/dispatch/network fails. | A verified conversion can be permanently lost without Google receiving it. | Use claim/acknowledgement semantics with lease expiry and idempotent retry, or rely on a durable server delivery path with explicit outcome. | Blocked script, exception during dispatch, offline response loss, duplicate tab and retry-after-crash tests. |
| GA-05 | **HIGH** | Migration enables RLS but omits `FORCE ROW LEVEL SECURITY`, `TO wmpc_runtime`, and explicit `WITH CHECK`; this is weaker than existing tenant policies. | Table-owner connections bypass RLS; policy audience/write invariants are not aligned with WMPC's tenant baseline. | Amend migration before any application: FORCE RLS, runtime-role policies and explicit read/write checks matching approved platform/service contexts. | Real FORCE-RLS database tests as runtime role and table owner; cross-tenant read/write denial. |
| GA-06 | **HIGH** | OAuth callback trusts signed `adminId`/customer ID without checking current Super Admin status or current saved account; nonce is not persisted/consumed by WMPC. | A demoted administrator can complete a flow during its validity window; settings can change mid-flow. Replay defense relies principally on Google's single-use code. | Persist one-time state with expiry/consumption, bind it to the initiating session, revalidate current Super Admin and account before token exchange/storage, and audit failures. | Demotion, account change, replay, wrong session, expired/tampered state tests. |
| GA-07 | **MEDIUM** | Disconnect decrypts before deletion; corrupt ciphertext or a changed encryption key throws and prevents local credential deletion. | An operator cannot reliably disconnect or recover from invalid credentials. | Always delete local credentials in a guarded finally-style flow; best-effort revoke only when decryption succeeds; audit revocation inability without secrets. | Corrupt envelope, wrong key, revoked token and Google-offline disconnect tests. |
| GA-08 | **HIGH** | Registration emits `sign_up` and privacy text includes account creation, despite the latest approved Sign Up exclusion. | Implementation exceeds the approved verification/activation scope. | Remove/disable Sign Up instrumentation and configuration for this release and align notice/tests; do not run Sign Up verification. | Source/test proof that registration creates no Google call; other lifecycle behavior unchanged. |
| GA-09 | **MEDIUM** | Enhanced `user_data` is set globally but not cleared on withdrawal/disable. Its only current setter is registration, which is now excluded. | Hashed identifiers can remain in tag state; meaningful enhanced-conversion coverage for eligible purchases is absent. | Clear tag user-data state on withdrawal/account change/disable; define an approved eligible first-party purchase flow or keep enhanced conversions unavailable. | Withdrawal/account-switch inspection and eligible purchase diagnostics without raw identifiers. |
| GA-10 | **HIGH** | Consent prompt and `MarketingMeasurementPreference` depend on Meta configuration; the preference is labelled Meta-only and hidden when Meta is disabled. | A Google-only installation lacks an independent consent acquisition/management path. | Move shared consent UI to an advertising-integration configuration source and joint Google/Meta wording; preserve per-account/device renewal and withdrawal. | Meta off/Google on, Meta on/Google off, both on/off and version-2 renewal tests. |
| GA-11 | **MEDIUM** | Raw `search_term` is forwarded to Google. | A user can enter personal, health or otherwise sensitive text despite the sensitive-data exclusion. | Send only the search lifecycle event or an approved non-content category; never forward free-text queries by default. | Sensitive-looking query fixture proves query content is absent from dataLayer/network. |
| GA-12 | **MEDIUM** | Any existing gtag/GTM script satisfies `hasGoogleScript`, regardless of configured container/destination. | A different existing GTM container can prevent the configured container from loading while reporting loader success. | Match the exact required script/container; explicitly support the approved shared-container topology and keep load success distinct from conversion verification. | Same container, different container, gtag+GTM and blocked-script cases. |
| GA-13 | **MEDIUM** | API upload uses the mutable settings customer ID while OAuth access belongs to the stored credential customer ID. | Mid-flow or later account changes can upload to an unauthorized/wrong customer. | Bind conversion action, OAuth credential and upload customer atomically; reject any mismatch. | Account change before callback and between enqueue/upload tests. |
| GA-14 | **MEDIUM** | No implemented retention/deletion schedule for click IDs/outbox payloads is present; documentation delegates this to an organization policy. | Retention and erasure commitments cannot be approved or measured. | Approved retention schedule, deletion/anonymization job and evidence; include backups and already-exported Google data limitations. | Retention dry run, deletion audit, DSR export/erasure and restore test. |
| GA-15 | **LOW** | GAQL parser coerces nonnumeric/missing metrics to zero. | A malformed/changed API response can look like genuine zero performance. | Strictly validate returned metric shapes and fail closed with unavailable status on unexpected values. | Malformed and partial Google response fixtures plus actual schema inspection. |
| GA-16 | **LOW** | Worker throughput is sequential and timer-based; no dead-letter replay/lag SLO is exposed. | Backlog recovery can be slow and operationally opaque at scale. | Define throughput/SLO, bounded concurrency and authorized replay with dedupe after correctness fixes. | Volume/soak test and duplicate-safe replay evidence. |

## Potential risks requiring external confirmation (not confirmed defects)

- The configured Google Ads API version (`v23` default) may differ from account availability; pin and verify a supported version in staging.
- Concurrent refresh requests may need serialization if Google rotates refresh tokens.
- Google/GTM behavior after consent withdrawal, cookie removal and persisted `user_data` must be observed in actual browsers; Consent Mode commands alone are not proof of network suppression.
- Google may reject specialist events sharing an order ID depending on conversion-action settings; inspect partial-failure details in a controlled account.
- Production logs, error trackers, analytics proxies and backups were not inspected and could have additional data flows.

## Missing automated tests required before reconsidering release

All are **NOT RUN** because they do not currently exist as executed evidence:

1. Send-time consent withdrawal/event disablement and no-backfill restoration.
2. Late attribution/configuration and recovery from waiting states.
3. Reconciliation above 200/500 records with continuous writes.
4. Browser acknowledgement loss, offline retry and lease expiry.
5. FORCE-RLS table-owner and cross-tenant database tests.
6. OAuth demotion, one-time state replay, session/account mismatch and corrupt-envelope disconnect.
7. Google-only consent acquisition/management and account switching.
8. Sign Up exclusion.
9. Enhanced-data clearing and raw search-text exclusion.
10. Exact GTM container selection.
11. OAuth/settings customer mismatch.
12. Strict malformed GAQL response handling and retention/DSR execution.

# 3. Google OAuth verification plan (dedicated test account)

## Preconditions and credential handling

**Execution status: BLOCKED** pending a staging environment, approved migration after GA-05 correction, dedicated Google test user/customer ID, OAuth test client, developer token, and authorized staging Super Admin.

- Use a dedicated Google test account and non-production Google Ads customer with no live campaigns/budgets.
- Configure secrets only through approved staging secret management/administrative deployment settings. Never paste client secrets, developer tokens, access/refresh tokens, service-account keys or authorization codes into chat, tickets, source, screenshots or logs.
- Register only the exact staging HTTPS callback. Use a test OAuth client and approved Google Cloud test users.
- Evidence must redact tokens, codes, state signatures, cookies and personal identifiers. Record UTC timestamps, request/correlation IDs, account/customer alias, reviewer and build SHA.
- Keep `testMode=true`; do not activate production conversion delivery.

| Test | Procedure | Expected evidence | Status |
|---|---|---|---|
| OA-01 Authorization start | As staging Super Admin save a test customer ID; start OAuth. | Google authorization URL has official HTTPS host, expected client/redirect/scope/offline access and a short-lived state; start audit exists. No secret in response. | **BLOCKED** — test account/config |
| OA-02 Valid authorization/callback | Approve as the dedicated Google user and complete callback. | One callback success; credential metadata matches selected test customer; connected audit; UI still requires separate API verification. | **BLOCKED** |
| OA-03 Callback CSRF/tamper | Repeat with one character of state/signature altered. | Exchange is not called; no credential written; generic failure redirect without state/code/error details. | **BLOCKED** — requires corrected build/staging |
| OA-04 Expired state | Begin authorization, wait beyond 10 minutes (or use an approved clock-controlled staging harness), then callback. | Expiry rejection; no credential row and no successful audit. | **BLOCKED** |
| OA-05 State replay | Complete once, then replay identical code/state and separately replay state with a second code. | Google code replay fails; WMPC one-time state consumption rejects all replays after GA-06. | **BLOCKED** — GA-06 |
| OA-06 Wrong session/admin | Start as admin A, attempt callback in B's browser; demote A before another valid callback. | Session/admin binding and current Super Admin check reject both; failure audit contains no secret. | **BLOCKED** — GA-06 |
| OA-07 Account mismatch | Change saved customer ID between start and callback. | Callback/upload rejects mismatch; never overwrites another account's credential. | **BLOCKED** — GA-06/GA-13 |
| OA-08 Scope denied | Deny access or omit the Ads scope using the test authorization flow. | No credential saved; safe generic error and no access token persisted. | **BLOCKED** |
| OA-09 Invalid authorization code | Submit an expired/already-used/invalid code with otherwise valid state. | No credential saved; provider response body and code absent from logs/URL. | **BLOCKED** |
| OA-10 Encryption at rest | Inspect only the staging credential row through an authorized DBA/export; never reveal plaintext. | Envelope version/IV/tag/ciphertext structure; plaintext access/refresh values absent; tamper test fails authentication. | **BLOCKED** |
| OA-11 Valid token refresh | Expire the access token naturally or use short-lived approved credentials; execute customer verification. | Exactly one successful refresh path, new encrypted envelope/expiry, preserved refresh token when omitted, no token in logs. | **BLOCKED** |
| OA-12 Expired/revoked refresh token | Revoke WMPC access in the Google test account, then run verification/report. | Sanitized authorization/refresh failure; metrics unavailable; no fabricated data; reconnect required. | **BLOCKED** |
| OA-13 401 then recovery | Invalidate access but leave refresh valid; run a report. | At most one forced refresh and one retry; no loop; successful real response or explicit failure. | **BLOCKED** |
| OA-14 Disconnect/revoke | Disconnect in WMPC and inspect Google account grants plus local metadata. | Best-effort Google revocation, local credential deletion, disconnected audit, reports unavailable, pending uploads do not call Google. | **BLOCKED** |
| OA-15 Corrupt/invalid envelope | With DBA-controlled staging fixture, corrupt ciphertext or use wrong key, then disconnect. | After GA-07, local credential is deleted despite revoke/decrypt failure; no secret in logs; clean reconnect possible. | **BLOCKED** — GA-07 |
| OA-16 Reconnection | Reauthorize the same and then a different test customer. | New encrypted credential replaces old; audits and customer binding correct; no old-account metrics/uploads. | **BLOCKED** |
| OA-17 RBAC/rate limit | Attempt start/disconnect/verify as ordinary admin, customer and unauthenticated user; exceed staging limit safely. | Only Super Admin mutations succeed; bounded 429; no credential metadata leakage. | **BLOCKED** |

# 4. GAQL reporting verification plan

**Execution status: BLOCKED** until OA-01/OA-02 and mandatory OAuth defects are resolved in staging. Mocked parsing tests are not actual GAQL evidence.

Use two controlled campaigns with known activity on separate dates where possible. Record Google Ads UI reports for the identical customer, account timezone and inclusive date range before querying WMPC. Do not mutate campaigns for this test; select pre-existing test data.

Implementation query to verify against the actual API response (date values substituted only by validated test inputs):

```sql
SELECT campaign.id, campaign.name, campaign.status,
       customer.currency_code, segments.date,
       metrics.impressions, metrics.clicks, metrics.cost_micros,
       metrics.conversions, metrics.conversions_value
FROM campaign
WHERE segments.date BETWEEN '<FROM_YYYY_MM_DD>' AND '<TO_YYYY_MM_DD>'
ORDER BY segments.date ASC
```

| Test | Exact check and expected result | Evidence required | Status |
|---|---|---|---|
| GQ-01 Account selection | Confirm configured credential and `customers/{id}/googleAds:searchStream` target the dedicated 10-digit customer, with manager ID only if approved. | Redacted request metadata, customer alias and connected audit. | **BLOCKED** |
| GQ-02 Authorization | Run API verification as authorized user, then a Google user without customer access. | First returns real customer row; second produces sanitized 401/403/unavailable and no data. | **BLOCKED** |
| GQ-03 Actual query | Capture the staging request/response through an approved redacted diagnostic trace. | Actual `searchStream` batches from Google, not test fixtures; supported API version documented. | **BLOCKED** |
| GQ-04 Campaign identity | Compare each campaign ID/name/status with Google Ads UI. | Exact match; no demo/unknown campaign introduced. | **BLOCKED** |
| GQ-05 Impressions/clicks | Compare daily and campaign sums for the same date range. | Exact integer reconciliation; totals equal sum of daily rows. | **BLOCKED** |
| GQ-06 Spend | Compare `cost_micros / 1,000,000` per day/campaign and total. | Exact decimal reconciliation within documented display rounding; no exchange-rate conversion. | **BLOCKED** |
| GQ-07 Conversions/value | Compare Google metrics and derived conversion rate, cost/conversion and ROAS. | Source values match; formulas and null-on-zero behavior verified. | **BLOCKED** |
| GQ-08 Dates/timezone | Test one day, inclusive boundaries, 93 days and an empty future range; reject reversed/overlong/invalid dates. | Correct inclusive segments and account-timezone interpretation; invalid ranges never call Google. | **BLOCKED** |
| GQ-09 Currency | Use a non-NGN account (or approved multi-account staging tests); compare currency and amounts. | Actual customer currency displayed; no USD fallback presented as account data and no NGN conversion. | **BLOCKED** |
| GQ-10 Empty results | Select a genuine zero-row range. | Available empty report with zero source totals as appropriate; campaigns/daily empty; no fabricated placeholders. | **BLOCKED** |
| GQ-11 Permission failure | Revoke customer access while OAuth remains valid. | Explicit unavailable/error state; prior report is not silently presented as fresh. | **BLOCKED** |
| GQ-12 API errors | Under controlled staging conditions observe 429, 500 and timeout behavior without production load. | Sanitized errors, bounded retry where applicable, Retry-After handling, no raw response/token logging. | **BLOCKED** |
| GQ-13 Disconnected | Disconnect and request the report. | `available=false`, `reason=NOT_CONNECTED`, `metrics=null`, empty arrays. | **BLOCKED** |
| GQ-14 Weekly/monthly aggregation | Aggregate the verified daily response locally. | Sums match daily source; dates use documented UTC/ISO grouping without changing source metrics. | **BLOCKED** |
| GQ-15 Malformed response | Unit-test partial/nonnumeric fields after GA-15 correction; this is mocked, not external evidence. | Report unavailable rather than converting malformed values to genuine zeros. | **NOT RUN** |

# 5. Tag Assistant and Consent Mode verification matrix

**Execution status: BLOCKED** pending corrected staging build, HTTPS test site, dedicated account and Tag Assistant access. Sign Up is **BLOCKED — approved exclusion; do not execute**.

For every row, preserve: browser/version and clean-profile details, WMPC SHA, UTC time, Tag Assistant session export, consent state before/after, redacted dataLayer/network evidence and reviewer. Network inspection must not expose enhanced identifiers, full URLs with personal queries or credentials.

| ID | Scenario | Expected observation | Status |
|---|---|---|---|
| TA-01 Default denied, fresh browser | Before choice: all four consent signals denied; no WMPC Google script/network/cookies or event. | **BLOCKED** |
| TA-02 Default denied with prior Google script | Ensure WMPC denied defaults precede its config; independently verify third-party/pre-existing scripts separately. | **BLOCKED** |
| TA-03 Anonymous allow | After explicit Allow, only configured eligible signals become granted and exact configured tag/container loads once. | **BLOCKED** |
| TA-04 Signed-in allow | Account + device version-2 grants required; one device does not authorize another. | **BLOCKED** |
| TA-05 Withdrawal | Signals update denied immediately; no later browser or outbox delivery; no backfill after renewed consent. | **BLOCKED** — GA-01/GA-09 |
| TA-06 Version-1 grant | Old notice grant does not load tags or release conversions; version-2 prompt appears independently of Meta settings. | **BLOCKED** — GA-10 |
| TA-07 Account switch/sign-out | Previous account's consent/user data does not authorize the next subject; tag state is cleaned. | **BLOCKED** |
| TA-08 Cross-domain linker | Navigate between approved staging domains and inspect linker decoration/session continuity; no unlisted domain receives identifiers. | **BLOCKED** |
| TA-09 Exact GTM compatibility | Test same shared container, a different existing container and gtag coexistence. | **BLOCKED** — GA-12 |
| TA-10 Remarketing off/on | Off keeps `ad_personalization` denied; on grants only after explicit consent and only configured activity participates. | **BLOCKED** |
| TA-11 Enhanced conversions off/on | Off sends no identifiers; on sends only eligible normalized SHA-256 fields after consent, verified diagnostically without recording raw values. | **BLOCKED** — GA-09 |
| TA-12 Page/product/cart/checkout | Observe page path without query string, view item, content-minimized search, add cart, begin checkout and method-only add-payment-info. | **BLOCKED** — GA-11 for search |
| TA-13 Contact/lead | Failed API operation emits nothing; successful RFQ/conversation emits only approved metadata. | **BLOCKED** |
| TA-14 Sign Up | Excluded; registration must emit no Google sign-up/conversion call after GA-08 correction. | **BLOCKED — approved exclusion** |
| TA-15 Script blocked/offline | Blocking the Google script prevents claim consumption and permits later idempotent retry. | **BLOCKED** — GA-04 |

# 6. Conversion diagnostics test plan

**Execution status: BLOCKED** pending staging migration/RLS approval, sandbox payments, authorized conversion actions and GA-01–GA-04 corrections. Use `validateOnly=true` where the test explicitly targets API schema, but do not confuse validation acceptance with stored conversion diagnostics.

| ID | Scenario | Expected backend/outbox and Google evidence | Status |
|---|---|---|---|
| CD-01 Verified sandbox purchase | Complete a real staging gateway payment; verify paid order, one outbox row, actual value/currency/items, unique transaction ID and eventual gtag/API diagnostic. | **BLOCKED** |
| CD-02 Pending/failed/abandoned | Leave pending, force failure and abandon checkout. | No purchase/outbox/Google conversion. | **BLOCKED** |
| CD-03 Duplicate notification | Replay identical gateway callback/webhook concurrently and sequentially. | One order transition and one row per event/transaction; one accepted conversion; diagnostics show dedupe, not extra value. | **BLOCKED** |
| CD-04 Frontend forgery | Attempt claim with fabricated value/currency/order/transaction fields. | Schema rejects/ignores them; only stored paid-order evidence is returned. | **BLOCKED** |
| CD-05 Currency/order data | Repeat controlled NGN and non-NGN purchases with multiple quantities/items. | Exact server values and ISO currency in both WMPC and Google; no FX substitution. | **BLOCKED** |
| CD-06 Service/gift-card/digital | Use qualifying paid products; verify primary purchase and explicitly enabled specialist classification/dedupe. | **BLOCKED** |
| CD-07 Travel | Pending/un ticketed booking emits nothing; confirmed PNR-backed staging booking maps actual value/currency. | **BLOCKED** |
| CD-08 Refund states | Refund before reporting and rejected-refund control. | Blocking refund states produce no new conversion; rejected refund follows approved rule; no historical rewrite. | **BLOCKED** |
| CD-09 Reconciliation | Suppress post-commit enqueue in a controlled staging fault, restore it, and run above-batch reconciliation. | Every eligible missing order eventually appears exactly once, including oldest records. | **BLOCKED** — GA-03 |
| CD-10 Retry/timeout | Inject controlled 429/500/timeout through an approved staging proxy; never production-load Google. | Lease recovery, bounded exponential/Retry-After delay, sanitized status and eventual single delivery. | **BLOCKED** |
| CD-11 Permanent rejection/dead letter | Use an intentionally invalid staging conversion action after schema validation. | Permanent rejection dead-letters without raw response/PII; authorized replay after correction dedupes. | **BLOCKED** |
| CD-12 Late attribution | Process before and after gclid/gbraid/wbraid arrives. | Row waits without attempt exhaustion, then uploads once; no attribution cannot create/revalue a purchase. | **BLOCKED** — GA-02 |
| CD-13 Consent withdrawal | Enrich then withdraw before a scheduled retry. | No upload while revoked; no automatic backfill on renewal. | **BLOCKED** — GA-01 |
| CD-14 Browser acknowledgment | Drop network after claim and after dispatch before acknowledgement. | Idempotent retry with no permanent loss or duplicate accepted conversion. | **BLOCKED** — GA-04 |
| CD-15 Test mode/production separation | Keep test mode on, confirm server upload deferral; do not switch production off test mode in this phase. | **BLOCKED** |

# 7. Privacy approval checklist

**Privacy status: BLOCKED — authorized privacy reviewer/DPO approval has not occurred. This review does not grant compliance approval.**

## Evidence currently available for review

- Notice version 2 exists in frontend/backend and old grants are rejected by automated tests.
- Disclosure describes Meta/Google activity, remarketing, enhanced hashing, per-device/account choices, prospective sharing, withdrawal and inability to recall partner data.
- Outbox user linkage is registered for DSR export/erasure; encrypted OAuth credentials are not exposed through admin responses.

## Corrections before approval

- GA-01/GA-04/GA-09/GA-10: withdrawal, independent consent UI, durable tag-state cleanup and lossless consented delivery.
- GA-08: remove Sign Up scope and corresponding notice language if exclusion remains approved.
- GA-11: remove raw free-text search content or obtain a separately approved minimization design.
- GA-14: define and implement retention/deletion schedules and evidence.

## Exact approvals and evidence still required

| Approval | Responsible approver | Required evidence | Status |
|---|---|---|---|
| Lawful basis and regional consent model | Privacy lead/DPO/legal | Region-by-region lawful-basis record; Consent Mode is not treated as a substitute for legally valid consent. | **BLOCKED** |
| Data inventory and minimization | Privacy lead + engineering owner | Final data-layer/API field inventory, including search removal, click IDs, item/order metadata, browser/IP data and hashed identifiers. | **BLOCKED** |
| Enhanced conversions eligibility | Privacy lead + Google Ads account owner | Google policy eligibility, explicit consent text, approved eligible first-party source, normalization/hash evidence and withdrawal cleanup. | **BLOCKED** |
| Remarketing/audience use | Privacy lead + marketing owner | Audience purposes, membership windows, exclusions and ad-personalization consent evidence. | **BLOCKED** |
| Notice/version renewal | Privacy lead + UX/content owner | Final joint Google/Meta notice and independent controls; version-2 renewal/withdrawal test evidence; Sign Up exclusion alignment. | **BLOCKED** |
| Retention/deletion/DSR | DPO + data operations owner | Approved durations for events/click IDs/audits/OAuth metadata, deletion job, backup treatment, export/erasure and restore evidence. | **BLOCKED** |
| Third-party/international processing | Legal/procurement/privacy | Google/Meta processor terms, data-processing terms, international transfer assessment and subprocessor/hosting records. | **BLOCKED** |
| Security/privacy of secrets | Security reviewer + DPO | Encryption/key custody/rotation, secret-log inspection, corrupt-credential disconnect and access audit evidence. | **BLOCKED** |
| Production privacy sign-off | Authorized privacy approver | Completed record with build SHA, unresolved-risk acceptance if any, date and written approval. | **BLOCKED** |

# 8. Final release-gate tracker

No gate below is waived by passing mocked tests. Evidence must identify the exact build and environment, be independently reproduced and be attached to the PR/release record with secrets redacted.

| Gate | Responsible approver/executor | Evidence required | Current status |
|---|---|---|---|
| Independent code review | Uninvolved senior backend/frontend/security reviewers | Review comments resolved; GA-01–GA-16 accepted disposition and approved fix scope. | **BLOCKED** — this report finds defects |
| Correction implementation | Engineering owner; reviewer approval | Separate approved changes with regression tests and new commit SHA. | **BLOCKED** — no fixes authorized/implemented |
| Staging migration/RLS | DBA + backend security reviewer | Approved additive migration, FORCE-RLS tests, backup and rollback rehearsal evidence. | **BLOCKED** — GA-05; no migration run |
| OAuth external verification | Security QA + staging Super Admin + Google test-account owner | OA-01–OA-17 redacted actual evidence. | **BLOCKED** |
| GAQL reporting verification | Data/QA reviewer + Google Ads account owner | GQ-01–GQ-15 source-to-UI reconciliation. | **BLOCKED** |
| Browser/Consent Mode | Frontend QA + privacy reviewer | TA-01–TA-15 Tag Assistant/network exports; Sign Up exclusion. | **BLOCKED** |
| Conversion diagnostics | Payments QA + Google Ads account owner | CD-01–CD-15 actual sandbox and diagnostic evidence, dedupe/retry/no-backfill proof. | **BLOCKED** |
| Privacy approval | Authorized privacy lead/DPO/legal | Every privacy checklist approval and final signed record. | **BLOCKED** |
| Security approval | Application security owner | Secret/log inspection, tenant/RLS, OAuth, rate-limit, abuse and dependency review evidence. | **BLOCKED** |
| Operational readiness | SRE/operations owner | Worker lag/alerts, retention, replay, incident/rollback runbooks and staged soak evidence. | **BLOCKED** |
| Final release authorization | Named release manager + business owner + privacy/security approvers | Explicit written GO for exact approved SHA/environment; production migration/activation plan and rollback owner. | **BLOCKED — NO GO** |
| Merge/deploy/activate | Release manager only after all gates | Separate authorized merge, migration, deployment and activation records. | **BLOCKED — forbidden in this phase** |

## Recommended next decision

Return PR #188 for scoped corrections of GA-01 through GA-15 (GA-16 may be scheduled as an explicitly accepted operational follow-up only if the release owner documents it). Request approval for the correction plan before implementation. Keep the branch/PR open and maintain **NO GO — DO NOT MERGE OR DEPLOY** throughout.
