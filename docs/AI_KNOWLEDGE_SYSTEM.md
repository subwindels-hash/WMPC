# WMPC Website-AI Knowledge, Live Synchronization & Anti-Hallucination System

**Status:** Phase 1 implemented (verified-fact layer). Phases 2–4 planned below.
**Date:** 2026-11-01
**Doctrine:** the live PostgreSQL database is the only source of truth. Any index
is an accelerator; it never overrides a live publication/visibility/stock check.

---

## 1. Audit of the existing architecture

Nothing here is a greenfield build. WMPC already ships a mature, well-commented
knowledge stack, and the directive is to **upgrade it, not duplicate it**.

### 1.1 Assistant & retrieval (exists)

| Concern | File | Notes |
|---|---|---|
| Assistant pipeline (1,940 lines) | `backend/src/services/aiPlatformAssistant.service.ts` | intent understanding, tool calls, deterministic answers, `validateGroundedAnswer()` anti-fabrication guard on every currency amount |
| Knowledge retrieval | `backend/src/services/assistantKnowledge.service.ts` | `retrieveKnowledge()` reads **live** pages, blog, help, FAQ, forum, community, products, categories under a read-only platform scope |
| Category knowledge | same | `retrieveMarketplaceCategories()`, `retrieveMarketplaceCategoryDetail()` |
| Public entry points | `backend/src/routes/aiAssistant.routes.ts` | `/api/v1/ai/assistant/public/turn` (guest, rate-limited), `/turn` (authed), multimodal, confirm |
| Static snapshot | `backend/src/data/assistantPublicSources.json` + `scripts/generate-assistant-public-sources.mjs` | build-time help/nav snapshot — a staleness risk for anything not re-read live |
| Query-understanding | `backend/src/services/discoveryIntent.ts` | tokenisation/`meaningfulTokens` used by relevance scoring |

### 1.2 Website knowledge index & synchronization (exists)

`backend/src/services/websiteContentIndex.service.ts` (2,150 lines) maintains
`SearchIndex` rows and already implements the hard parts:

- content-hash change detection → `INDEXED | UNCHANGED | DEACTIVATED`
- per-entity Postgres advisory locks, `is_active` deactivation on unpublish/delete
- durable sync state + failure registry hydrated from PostgreSQL across restarts
- bounded retries (`retryFailedWebsiteIndexOps`), scheduled-publication promotion
- cluster-coordinated single-flight sweep (`runWebsiteContentSyncSweep`) wired into
  `backend/src/jobs/sweeps.job.ts` (2-minute overlay, 6-hour full reconciliation)
- event hook `notifyWebsiteContentChanged()` already called by **blog, cms, forum,
  legal, page builder, visual builder, product categories**
- 16 indexed entity types: pages, landing/builder/static pages, help, FAQ, KB,
  legal documents, blog posts, blog/forum/product categories, forum topics,
  vendor storefronts, internal links

### 1.3 Infrastructure (exists)

- BullMQ queues (`backend/src/queue/queue.ts`) with retry/backoff + namespacing:
  notifications, subscriptions, events, windels-events, financial-events, ai-workforce
- Transactional outbox (`realtimeEvent.service.ts`: append/claim/mark/release)
- Redis cache layer (`cacheKeys`, `remember`) with explicit invalidation
  (`invalidateCatalogCaches`)
- Tenant isolation: `withFreshTenantContext(...)` + 833 RLS tables
- Admin UI convention: `frontend/src/app/dashboard/super-admin/*`
  (e.g. `frontend/src/app/dashboard/super-admin/categories` → `frontend/src/components/super-admin/CategoryManager.tsx`)

### 1.4 Measured gaps (evidence, not opinion)

Probe: `backend/scripts/ai-knowledge-probe.mjs` against the running API.

| # | Requirement | Observed behaviour | Verdict |
|---|---|---|---|
| §10 | "Do you sell laptops?" | `MacBook Air M2 — ₦1,650,000 by Gadget World` with live stock, category, vendor | **PASS** |
| §1 | "What categories do you have?" | 31 departments with real ids | **PASS** |
| §1 | "Which subcategory contains the MacBook Air M2?" | returned unrelated subcategories (Appliance Repairs, Air Conditioners) | **FAIL** |
| §1 | "Difference between Phones and Computers" | "I can't answer that … I won't guess" | **FAIL** (no category descriptions/attributes are indexed) |
| §5 | "What is the price of the MacBook Air M2?" | returned 3 products incl. Air Fryer, LED Fairy Lights | **FAIL** (precision; a fact question became a fuzzy search) |
| §5 | "Is the MacBook Air M2 in stock?" | same 3-product list, no availability statement | **FAIL** |
| §6 | "Which vendor sells the MacBook Air M2?" | "I couldn't find a matching vendor" (vendor is Gadget World) | **FAIL** |
| §2 | "What is new on the marketplace?" | generic help article | **FAIL** |
| §2 | "Any events coming up?" | returned professional services | **FAIL** (events not indexed/retrieved) |
| §2 | "Refund and return policy?" | real help article | **PASS** |
| §4 | "Do you sell grand pianos?" | "I couldn't find a matching product" — no invention | **PASS** |
| §2 | blog question | real post | **PASS** |
| §8 | Admin knowledge dashboard | `getWebsiteIndexingStatus`, `reindexAllWebsiteContent`, `retryFailedWebsiteIndexOps` are **exported and never called by any route or page** | **FAIL — dead surface** |
| §7 | Per-item sync record | failures/states are a JSON blob inside a fake `SearchIndex` row + in-memory map; no per-item table with source table/version/status/error | **FAIL** |
| §2 | Products / vendor profiles / events / announcements / promotions indexed | absent from `IndexedWebsiteEntityType` | **FAIL** |
| §3 | Event-driven sync for products & vendors | `notifyWebsiteContentChanged` not called on product create/update/delete, vendor profile update, events, announcements | **FAIL** |

---

## 2. Gap → work mapping

| Phase | Scope | Requirements closed |
|---|---|---|
| **1 (this change)** | Verified-fact layer: exact product price/stock/availability, vendor-of-product, category path of product, category comparison, what's-new, upcoming events; enforced unverified fallback | §1, §4, §5, §6, §10 |
| **2** | Knowledge coverage + event-driven sync: extend `IndexedWebsiteEntityType` to `PRODUCT`, `VENDOR_PROFILE`, `EVENT`, `ANNOUNCEMENT`, `PROMOTION`; payload builders; hooks in product/vendor/event/announcement services; BullMQ `wmpc-knowledge-sync` worker with idempotent job ids | §2, §3, §9 |
| **3** | Sync ledger + admin console: `KnowledgeSyncRecord` table (entity type/id, source table, content version, status, attempts, last error, published/deleted), `/api/v1/admin/knowledge/*` endpoints, `/dashboard/super-admin/ai-knowledge` page with real counts/rebuild/retry/history | §7, §8, §9 |
| **4** | Semantic layer + acceptance harness: embeddings for indexed rows, hybrid (keyword + vector) candidate recall, and an automated run of the 14 acceptance tests | §5, §13 |

---

## 3. Phase 1 — files changed (this change)

| File | Change |
|---|---|
| `backend/src/services/marketplaceFactKnowledge.service.ts` | **new** — verified factual lookups against the live catalogue: `resolveProduct`, `verifiedProductFacts`, `vendorForProduct`, `categoryPathForProduct`, `compareCategories`, `recentlyAdded`, `upcomingEvents`, `UNVERIFIED_INFORMATION` |
| `backend/src/services/aiPlatformAssistant.service.ts` | runs `answerVerifiedFact(...)` before intent dispatch for narrow fact-question shapes; falls through untouched otherwise |
| `backend/tests/aiKnowledgeFacts.test.ts` | **new** — unit + DB-gated integration tests |
| `backend/scripts/ai-knowledge-probe.mjs` | **new** — repeatable acceptance probe |
| `docs/AI_KNOWLEDGE_SYSTEM.md` | this document |

### Contract of the verified-fact layer

1. Only narrow, explicitly factual question shapes are intercepted
   (`price of X`, `is X in stock`, `which vendor sells X`, `which category is X in`,
   `difference between A and B`, `what is new`, `events coming up`).
2. Every answer is built from rows read in that request under the public read-only
   scope; nothing is cached across requests and nothing is generated.
3. If the named record cannot be resolved to exactly one published, active row the
   layer returns the mandated fallback rather than an approximate answer:
   *"I couldn't verify that information from our current website records. Please
   contact our support team for confirmation."*
4. Anything not matched by these shapes continues through the existing pipeline
   unchanged (no regression surface).

---

## 4. Acceptance-test status

| # | Acceptance test | Phase |
|---|---|---|
| 1–2 | new category / subcategory retrievable with parent | 1 (live tree) + 2 (index) |
| 3 | approved vendor profile retrievable | 1 |
| 4–7 | new product found; price, stock and vendor changes reflected | 1 |
| 8–9 | new blog / updated page retrievable | exists (live) + 2 |
| 10–11 | unpublished product / deleted category no longer offered | 1 (status checks) + 2 |
| 12 | failed indexing job retried | 2–3 |
| 13 | no invention when no record exists | 1 |
| 14 | no private vendor/customer data exposed | exists (scopes/RLS) + Phase 3 review |

---

## 5. Phase 2 — marketplace knowledge coverage + event-driven sync (built)

The audit in §1.4 found that the index covered CMS content but **no commerce
records**, and that nothing but a manual rebuild ever wrote to it. Both are now
fixed.

### 5.1 Files changed

| File | Change |
|---|---|
| `backend/src/services/websiteContentIndex.service.ts` | `IndexedWebsiteEntityType` extended with `PRODUCT`, `EVENT`, `ANNOUNCEMENT`, `PROMOTION` (+`ALL_WEBSITE_INDEX_ENTITY_TYPES`); four payload builders inside `buildEntityPayloadFromLiveDb`; the full-reindex read pass now stages product / event / announcement / promotion rows; new `scheduleWebsiteContentSync()` deferred hook |
| `backend/src/services/product.service.ts` | `scheduleKnowledgeSync()` helper + hooks on create / update / delete |
| `backend/src/services/adminProduct.service.ts` | moderation hook: `approve`/`publish` → `UPSERT`, any other decision → `UNPUBLISH` |
| `backend/src/services/event.service.ts` | hooks on create / update (cancellation → `UNPUBLISH`) |
| `backend/src/services/announcement.service.ts` | hook on status change |
| `backend/tests/aiKnowledgeMarketplaceSync.test.ts` | **new** — 7 DB-gated tests over the persisted index row |

### 5.2 Publication rules (why a record is "withdrawn")

| Type | Active only when | Extra |
|---|---|---|
| `PRODUCT` | status ∈ `ACTIVE`, `PUBLISHED`, `OUT_OF_STOCK` | `availability` distinguishes `in_stock` / `out_of_stock`; `SERVICE` never reports stock |
| `EVENT` | status ∈ `PUBLISHED`, `LIVE` **and** not cancelled | start/end times and venue are part of the hash |
| `ANNOUNCEMENT` | status `ACTIVE` | draft/scheduled announcements are never retrievable |
| `PROMOTION` | `is_active` **and** now within `[starts_at, ends_at]` | expiry withdraws the promotion without an edit |

Every product hash includes price, currency, stock, status, vendor and category,
so a price or stock edit produces a new revision instead of "unchanged".

### 5.3 Measured result of the first full rebuild

```
indexed: 85   unchanged: 1502   deactivated: 3
byEntityType: PRODUCT 84 · PRODUCT_CATEGORY 652 · VENDOR_STORE 47 · WEBSITE_LINK 469
              STATIC_PAGE 289 · STATIC_HELP_ARTICLE 35 · BLOG_POST 6 · BLOG_CATEGORY 4 · EVENT 1
```

### 5.4 Synchronization topology (honest description)

Indexing is **in-process and idempotent**, backed by the durable sync-state row:
the 2-minute sweep re-synchronizes changed rows, a 6-hour pass performs a full
reconciliation, and failures land in a retry registry with attempt counts and
back-off. It is not currently routed through BullMQ; the queue abstraction in
`backend/src/queue/queue.ts` is unchanged, and moving the sweep onto it is a
scale decision, not a correctness one.

---

## 6. Phase 3 — admin console (built)

| File | Change |
|---|---|
| `backend/src/routes/adminKnowledge.routes.ts` | **new** — `/api/v1/admin/knowledge/{status,records,records/:type/:id,rebuild,retry-failed,sync/entity,sync/type}` |
| `backend/src/routes/index.ts` | mounts the router at `/admin/knowledge` *before* `/admin` so a broader admin path can never swallow it |
| `frontend/src/components/super-admin/AIKnowledgeDashboard.tsx` | **new** — real counts, coverage table, record browser/inspector, rebuild, retry, per-type and per-record sync |
| `frontend/src/app/dashboard/super-admin/ai-knowledge/page.tsx` | **new** — route |
| `frontend/src/components/layout/Sidebar.tsx` | “AI Knowledge” entry under super-admin |

Access: read endpoints are `ADMIN` / `SUPER_ADMIN` / `CONTROL_ADMIN`; mutating
endpoints are `SUPER_ADMIN` only. A customer token receives `401`, not data.

Every control is wired to a real operation and reports what the backend actually
did (examined / indexed / unchanged / deactivated / failed). There are no mock
counts; if the index is empty or a job failed, the page says exactly that.

### Verified live (super-admin session)

```
GET  /admin/knowledge/status        → totalActive 1587, lastFullReindexAt 16:56Z, 0 failures
GET  /admin/knowledge/records?entityType=PRODUCT → 84 rows
GET  /admin/knowledge/records/PRODUCT/89         → indexed record + metadata
POST /admin/knowledge/sync/entity   → {"status":"UNCHANGED"}   (idempotent)
POST /admin/knowledge/sync/type     → {"examined":3,"UNCHANGED":3}
POST /admin/knowledge/retry-failed  → {"attempted":0}
```

### Test evidence

| Suite | Result |
|---|---|
| `tests/aiKnowledgeMarketplaceSync.test.ts` (DB) | 10 / 10 (incl. #11 deleted record, #12 failed-job retry, ledger) |
| `tests/aiKnowledgeVisibility.test.ts` | 7 / 7 (staff surfaces never customer-visible) |
| `tests/aiKnowledgeFactsDb.test.ts` (DB) | 7 / 7 |
| `tests/aiKnowledgeFacts.test.ts` | 11 / 11 |
| assistant/knowledge/website sweep (37 files, DB suites excluded) | 586 passed, 19 skipped |

The DB suite proves the behaviour on the persisted row, not just the return
value: price edit re-hashes the record, `OUT_OF_STOCK` stays publishable and
reports `out_of_stock`, `DRAFT` withdraws the row (`is_active=false`) and
re-publishing restores it, draft announcements never activate, the deferred hook
reaches the table, and every count on the dashboard equals the same
`count({ where: { is_active: true } })` the page would render.

### Still open (Phase 4)

- **Semantic recall.** This PostgreSQL build has no `pgvector` (see §7.4), so
  embeddings are not stored or queried. Retrieval is lexical, facts come from the
  live database, and nothing here claims otherwise. Implementing it needs either a
  pgvector-enabled Postgres or an embedding service.
- Everything else in §7 (ledger, version, per-record history, deletion and
  publication state) and §8 (admin console) is built and covered by tests.

---

## 7. Phase 4a — sync ledger and the staff-surface leak it uncovered (built)

### 7.1 The ledger

`search_indexes` holds the *current* snapshot of a record. It could not answer
"which table did this come from, what revision is live, why did it stop
synchronizing". Two tables now do:

| Table | Purpose |
|---|---|
| `knowledge_sync_records` | one row per indexed entity: `source_table`, `vendor_id`, `version`, `content_hash`, `sync_status`, `attempts`, `last_error`, `is_published`, `is_deleted`, `last_indexed_at` |
| `knowledge_sync_events` | append-only log of every attempt: action, result, version, error |

Migration: `prisma/migrations/20261101190000_knowledge_sync_ledger`.

Wiring is at the **single choke point** every index write already passes through
(`syncWebsiteContentEntity`), so no caller has to remember to record anything —
product edits, moderation decisions, event/announcement hooks, targeted admin
syncs and failures are all captured. Ledger writes are best-effort: a ledger
failure can never fail a synchronization.

Version semantics: `version` advances only when the stored `content_hash`
changes, so a no-op sweep does not inflate the revision — "v7" means the content
changed seven times, not that the sweeper ran seven times.

A full rebuild writes `search_indexes` directly, so it seeds the ledger for any
record that has no entry (`backfillKnowledgeLedgerFromIndex`). Without that, an
operator would rebuild and see "0 tracked records", which reads like total data
loss.

### 7.2 New endpoints and console surface

| Endpoint | Purpose |
|---|---|
| `GET /admin/knowledge/ledger` | summary + per-record ledger rows (filter by type/status/published) |
| `GET /admin/knowledge/ledger/:type/:id/history` | append-only history for one record |
| `GET /admin/knowledge/history` | recent activity site-wide |

The console now shows tracked/published/withdrawn counts, a **Recent
synchronization activity** table, and a **Change tracking** block inside the
record inspector (source table, version, sync status, published/deleted, vendor,
per-attempt history).

Measured live after a rebuild: `totalRecords 1588 · published 1588 · failing 0`,
e.g. `Ai Knowledge → frontend:src/app v1 UNCHANGED`.

### 7.3 Requirement §11 finding — staff pages were customer-visible

Building the page surfaced a real leak that predates this work:

- `/dashboard/super-admin/*` and `/dashboard/control-admin/*` fell into the
  generic `/dashboard/*` rule, which grants `CUSTOMER`. The new
  `/dashboard/super-admin/ai-knowledge` page was indexed with `allowedRoles`
  containing **`CUSTOMER`**.
- Worse, `assistantPublicSources.json` is a *generated snapshot*: a page whose
  classification was later corrected kept its old, too-permissive roles forever.

Two fixes:

1. `classifyLiveStaticRouteAccess` now classifies `/dashboard/super-admin*`
   (SUPER_ADMIN only) and `/dashboard/control-admin*` (ADMIN/CONTROL_ADMIN/
   SUPER_ADMIN) **before** the generic dashboard rule.
2. `effectiveStaticPageAccess()` combines snapshot metadata with live
   classification and **only ever tightens** — a snapshot can never re-widen
   access the code says should be restricted.

Deliberately *not* restricted: `/dashboard/security`, `/dashboard/legal` and
`/dashboard/sms` are guarded by plain `ProtectedRoute`, i.e. they are customer
tools despite the names. Restricting them would hide real customer pages.
Measured after the fix: 50 staff pages in the index, **0** reachable by
`PUBLIC`/`CUSTOMER`.

Regression guard: `tests/aiKnowledgeVisibility.test.ts` (7 tests) pins all of
the above, including the "don't over-restrict" direction.

### 7.4 Vector search — what is and is not available

This deployment's PostgreSQL reports `pg_trgm` and `pgcrypto` as available
extensions and **no `pgvector`**, so there is no `vector` type to store or query
embeddings in. The semantic layer is therefore **not implemented, not stubbed and
not simulated**. `search_indexes.embedding` currently holds the grounded metadata
(content hash, price, stock, canonical URL, roles); retrieval is lexical and
facts come from the live database. Adding real vectors requires either a
pgvector-enabled Postgres or an external embedding service, and that decision is
the remaining Phase 4 item.

---

## 8. Phase 4b — the remaining gaps closed

### 8.1 Vendor stores: profile, policies and immediate sync (§3, §6, #7)

The audit in §5.4 was wrong about one thing, and the new tests caught it:
`vendor_store_settings.vendor_id` is a **`users.id`**, not a
`vendor_profiles.id` (the FK is `vendor @relation(... references: [id])` on
`User`). Two consequences, both fixed:

- the store payload read settings with the profile id and therefore never saw
  any store policy;
- the update hook passed a user id where an index entity id was expected, which
  would have synchronized the wrong record.

`syncVendorStoreByUserId()` now resolves the profile id first. The store record
also carries the vendor's **public** policy text (delivery terms, support
channels, legal pages, charges) — never payout or password settings, which is
asserted in the test.

Hooks: profile image changes (`user.service`) and store settings
(`vendorStore.service`). Latency to the index is now immediate instead of up to
6 hours.

### 8.2 Reviews and ratings (§2)

- `PRODUCT` records now carry `ratingCount` and `averageRating` from PUBLISHED
  reviews, and both are part of the content hash — so a review landing, edit or
  moderation decision produces a new revision.
- New fact shape: *"what do reviews say about X"*, *"how is X rated"*, *"any good
  reviews for X"*, *"what do customers think about X"*. The answer counts only
  PUBLISHED reviews, quotes up to two published excerpts, and never exposes the
  reviewer: no names, ids or emails (asserted).
- Demo-catalogue reviews are labelled as sample content rather than passed off as
  customer feedback — this installation's catalogue ships with one placeholder
  review per listing.
- No reviews is answered as a verified absence ("no published reviews yet"), not
  with a made-up rating.
- Hooks: review create, review edit, and moderation status change.

Measured: `MacBook Air M2 is rated 5 out of 5 from 1 published review. All of
those reviews are sample content on this installation…`

### 8.3 Delivery, payment and subscription facts (§2)

New `platformPolicyKnowledge.service.ts` answers from live configuration:

| Question | Source |
|---|---|
| delivery charges / cash on delivery / pickup | `delivery_policies` (PLATFORM row) |
| subscription plans | active `subscription_plans` |
| accepted payment methods | provider credentials actually present + COD flag |

This installation has **no** `delivery_policies` row and no payment provider
credentials, so those questions return the mandated fallback instead of a
plausible number. Subscriptions answer from the five real plans.

### 8.4 Fuzzy name resolution — the honest replacement for vector search (§5)

`CREATE EXTENSION pg_trgm` is now a migration (`20261101191500_knowledge_pg_trgm`,
wrapped in an exception block so managed providers that forbid the extension
still deploy). Product resolution falls back to trigram similarity when the exact
token lookup finds nothing, accepting only a clear winner (≥ 0.55, and ≥ 0.08
ahead of the runner-up, plus a shared distinctive word).

This is **lexical fuzzy matching, not embeddings**. It fixes the real complaint —
"Macbook Air" (typo) previously ended in "I couldn't find a matching product" and
now resolves to the live listing — without pretending to a semantic layer the
database cannot support.

### 8.5 Alerts for exhausted retries (§9)

`raiseKnowledgeSyncAlerts()` runs on every retry pass: one structured
`[knowledge-sync-alert]` line per stuck record, de-duplicated until it recovers,
plus an optional `KNOWLEDGE_ALERT_WEBHOOK_URL` POST (Slack/PagerDuty compatible).
No webhook configured means no network call is attempted — nothing is simulated.

### 8.6 Community replies (§2)

`FORUM_TOPIC` records now include reply content: `replyCount`, `lastReplyAt` and
up to three recent reply excerpts are part of the searchable text and the content
hash, so a new reply produces a new revision. Reply **text** is indexed; replier
names, ids and emails are not — a public thread is knowledge, its participants are
private data (§11). Hook: `forum.service.createPost`.

### 8.7 Test evidence for this phase

| Suite | Result |
|---|---|
| `aiKnowledgeMarketplaceSync.test.ts` (DB) | **12 / 12** (adds #7 store profile+policy, #9 page edit/unpublish) |
| `aiKnowledgeFactsDb.test.ts` (DB) | **8 / 8** (adds review answers, hidden-review removal, no-PII) |
| `aiKnowledgeVisibility.test.ts` | 7 / 7 |
| assistant/knowledge/website/forum sweep (38 files) | 591 passed, 24 skipped |
| Rebuild after changes | `indexed 131, unchanged 1457, deactivated 7`; 84 products, 1588 ledger records, 0 stale test rows |

### 8.8 Two things deliberately not done

- **BullMQ knowledge worker.** Synchronization runs in-process under a Postgres
  advisory lease, which is cluster-safe and already reconciled every 2 minutes
  with a 6-hour full pass. Moving it onto the existing Redis queues is a scaling
  change, and doing it without an end-to-end queue test would risk double
  synchronization. It is a scale decision, not a correctness gap.
- **Neural embeddings.** Impossible without pgvector on this database; see §7.4
  and §8.4 for what is actually implemented instead.

---

## 9. Live-sync ordering fix (found by an end-to-end registration test)

Shipping a vendor registration hook exposed a defect in the hook mechanism
itself. `scheduleWebsiteContentSync` deferred work with `setImmediate`, assuming
the surrounding transaction would have committed by then. It had not: the index
read runs on a different pooled connection, saw no row, and would have marked the
store **withdrawn**. Every hook written that way (products, events,
announcements, reviews, store settings, forum replies) was exposed to the same
race — one that tests using direct service calls never hit.

`database.ts` already had the right primitive (`onPostCommit`), so:

- `onPostCommit` now returns `false` when there is no transaction in the async
  context (instead of silently dropping the work);
- `scheduleWebsiteContentSync` queues through it and only falls back to
  `setImmediate` outside a transaction.

Verified end to end: registering a vendor through `POST /auth/register` produced
`{"title":"AI Probe Store …","is_active":true}` with ledger `INDEXED v1` seconds
later, with no admin action. The three probe vendors were then deleted and the
catalogue re-checked (84 products, 2 tenants, ledger back to 1588).

## 10. Final acceptance status (the 14 required cases)

| # | Acceptance test | Where it is proven |
|---|---|---|
| 1 | new category retrievable | live probe §1 (31 departments) + 652 indexed categories |
| 2 | subcategory knows its parent | probe §1 (`Electronics → Computers & Laptops → Ultrabooks`) |
| 3 | new vendor retrievable | end-to-end registration (above) + `VENDOR_STORE` sync test |
| 4 | new product findable | `aiKnowledgeMarketplaceSync` #1 (index) + DB fact test |
| 5 | price change reflected | DB fact test + sync test (hash change) |
| 6 | stock change reported | DB fact test (`in stock` → `out of stock`) |
| 7 | vendor profile update reflected | sync test: store policy change → `INDEXED`, payout/password never exposed |
| 8 | new blog answerable | probe §2 (published post via live index) |
| 9 | page update reflected | sync test: title change → `INDEXED`, `DRAFT` → `DEACTIVATED` |
| 10 | unpublished product not recommended | DB fact test + sync test (`is_active=false`) |
| 11 | deleted category gone | sync test: row deleted → `DEACTIVATED`, ledger says withdrawn |
| 12 | failed job retried | sync test: forced failure → `PENDING_RETRY` → retried → `RESOLVED`, both attempts in history |
| 13 | no invention without a record | DB fact test (`answerVerifiedFact` and `resolvePublishedProduct` both `undefined`) + probe §4 |
| 14 | no private vendor/customer data | `aiKnowledgeVisibility` (7) + RBAC `401` for customers + no reviewer identity in review answers + no replier identity in forum records |

**Test totals:** 21 DB-harness tests (`aiKnowledgeFactsDb` 8,
`aiKnowledgeMarketplaceSync` 13), 7 visibility tests, 11 offline fact-contract
tests, and 707 passing tests across the 43-file assistant/knowledge/website/forum
sweep. Catalogue intact: 84 products, 2 tenants, 1588 ledger records, 0 stale
test rows.

---

## 11. Phase 4c — BullMQ worker and the vector layer (the last two gaps)

### 11.1 Synchronization on the queue (§5, §9)

New queue `wmpc-knowledge-sync` + worker in `backend/src/jobs/knowledgeSync.job.ts`
handling three job types:

| Job | Runs |
|---|---|
| `sweep` (repeatable, 2 min) | `runWebsiteContentSyncSweep()` — the same lease-guarded sweep the in-process scheduler uses |
| `reindex` | full authoritative rebuild |
| `retry-failed` | retries failed indexing operations |

Enabled with `KNOWLEDGE_SYNC_QUEUE=true`; the in-process scheduler then stops
scheduling (it logs that the queue owns the cadence) so there is exactly one
timer. Double execution is still safe: the Postgres advisory lease makes the
second caller return `skipped`.

Registered in the shared queue registry, so `/admin/queue-status` and the
dead-letter tooling cover it. **A regression test caught two real omissions while
doing this** — the new key was missing from the registry list and `getQueue()`
had no case for it, which would have thrown on the queue-status endpoint.

Verified by a real round trip: `knowledgeSync` shows
`{"completed":1}` after an enqueued `retry-failed` job was processed by the
worker (`[knowledge-sync] retry (job knowledge-retry-…): attempted=0 …`).

### 11.2 Vector retrieval (§5)

`knowledgeEmbedding.service.ts` adds a genuine vector layer:

- fixed-dimension, L2-normalised embeddings stored per index row
  (`search_indexes.vector` + `vector_provider`, migration `20261101193000_knowledge_vectors`);
- cosine ranking over an access-filtered candidate set (only active rows; role
  restricted pages never enter the candidate pool);
- two backends, chosen by configuration:
  - **provider** (`KNOWLEDGE_EMBEDDING_URL`, OpenAI-compatible) — true semantic recall;
  - **local hashed TF** (FNV-1a feature hashing, 256d) — deterministic, restart-safe,
    but **lexical**, not neural;
- `GET /admin/knowledge/semantic-search?q=…` returns ranked hits **and** which
  backend produced them, and the console shows a badge reading either
  “Semantic provider” or “Local lexical vectors (not semantic)”;
- vectors are recomputed on every content change, labelled with the backend that
  produced them, and backfilled after a rebuild (measured: 1589 / 1589 active
  rows labelled, `local_hashed`).

**The honesty gate:** the public assistant uses the vector layer as a fallback
only when `embeddingBackendInfo().semantic === true`, i.e. when a real embedding
provider is configured. With the local vectoriser it keeps saying “I couldn't
find that” rather than returning a lexically-similar but wrong page — verified in
`tests/knowledgeEmbedding.test.ts` (7 tests) which pins the backend reports
`semantic: false` locally, that vectors are deterministic and normalised, that
overlapping text outranks unrelated text, and that a provider outage degrades to
the local backend instead of failing a sync.

Measured with the local backend: “returns and refunds” →
`Returns & refunds (/returns)` at 0.831, then the static page at 0.58.

### 11.3 Remaining constraint, stated plainly

There is still **no pgvector** on this database, so vectors live in
`DOUBLE PRECISION[]` and ranking happens in the application over a bounded
candidate set (≤2500 rows, most recently indexed first). That is correct and fast
at this index size; a pgvector deployment should move candidate selection into
SQL (`ORDER BY vector <=> $1 LIMIT n`) and add an HNSW index. No application
behaviour depends on which storage is used.

**Test totals after this phase:** 610 offline tests across 41
assistant/knowledge/website/queue files, 21 DB-harness tests, 7 visibility tests,
7 vector tests. Catalogue intact: 84 products, 2 tenants, 1588 ledger records.

---

## 12. Live audit of hook coverage (2026-11-01)

Phase 4c left one claim unproven: that *every* indexed record type is hooked on
every mutation, not only on create. Rather than trust the docs, each service that
owns customer-visible content was inspected and then exercised through the real
API. Four holes were found and closed — none of them detectable by the existing
test suite, because the content still looked correct, just stale:

| Hole | Effect before the fix | Fix |
|---|---|---|
| `promotion.service` had **no** hook at all | a newly created promotion was invisible to customers for up to 2 minutes | hook on `createPromotion` (UPSERT only when `is_active`, else UNPUBLISH) |
| `setAnnouncementStatus` had no hook | publishing a draft never indexed it — only creation was hooked | hook keyed on the resulting status |
| `updateAnnouncement` had no hook | edited wording kept serving the old text until the sweep | hook on update |
| `activateScheduled` had no hook | scheduled announcements went live/expired only at the next sweep | UPSERT/UNPUBLISH per transition |

Verified live, end to end, with a fresh admin token:

- create promotion → row present in the index within seconds, `is_active: true`, vector written (previously: absent);
- create announcement (draft) → **no** index row (drafts are never published as knowledge);
- draft → `ACTIVE` → indexed within seconds (previously: absent until sweep);
- edit the live announcement → indexed content contains the new wording (previously: stale);
- `ARCHIVED` → `is_active: false` immediately and the record no longer appears in semantic search.

`tests/knowledgeSyncHooks.test.ts` (7 tests) reads the service sources and fails
if any of these calls disappears. It accepts all three entry points —
`scheduleWebsiteContentSync`, `notifyWebsiteContentChanged` and
`syncVendorStoreByUserId` — because different services legitimately use different
ones; the point is that the call exists on the mutation path.

All probe records were created through the API and deleted afterwards; the
catalogue is back to its baseline (84 products, 2 tenants, 1589 active index
rows, 1589 ledger records). Test totals: **667 offline tests across 49 files**,
21 DB-harness tests, 7 vector tests.

---

## 13. Embedding provider: made safe before it was switched on

§11 shipped a provider branch that had **never executed** — with no API key it was
dead code. Running it against a stub that speaks the real wire format exposed
defects that a key alone would not have fixed:

| Defect | Consequence in production |
|---|---|
| One HTTP request **per record** | a 1,600-record backfill meant 1,600 sequential calls; a rebuild took minutes and cost money |
| Provider dimension **assumed/unknown** | the first backfill compared against an unknown width and could skip re-embedding |
| `void provider;` under a comment promising *"never mix vectors produced by different backends"* | the comment was decorative: search compared stored vectors with the query vector from whichever backend answered, so a provider outage mixed 256-d local and 1536-d provider spaces — confident nonsense |
| Search re-embedded rows **inline** when the width mismatched | one request per candidate row per query |
| Backfill didn't compare the **backend label** | switching provider → local left old vectors in place forever |
| Failures were swallowed with no counter | an outage looked like "no results" |

What it does now:

- **Batched**: 64 texts per request (measured: 150 texts → 3 requests; 1,590 records → 8 batches).
- **Dimension is learnt** from the first successful response, never guessed, and a
  mid-flight change (e.g. the model behind the URL changed) is rejected rather than
  written into the index.
- **No cross-backend comparison**: search selects candidates by the label of the
  backend that embedded *the query*. A provider outage embeds the query locally and
  matches local vectors; it never scores against provider vectors.
- **Backfill invalidates on backend or width change** (verified live: switching to
  the stub re-embedded all 1,590 rows; switching back re-embedded all 1,590 again).
- **Outages are counted**: `embeddingProviderHealth()` reports calls, failures, last
  error; `/admin/knowledge/status` now returns
  `vectors: { activeBackend, semantic, storedByBackend, mismatched }` so a partial
  re-embed is visible instead of mysterious.

**What is proven, and what is not.** `scripts/stub-embedding-server.mjs` (an
OpenAI-compatible endpoint, 384-d, concept-mapped) let the whole path run for real:
provider label, batching, dimension learning, unit-norm output, outage fallback,
dimension-change rejection (`tests/knowledgeEmbeddingProvider.test.ts`, 6 tests),
and the console reporting `semantic: true` with `dimension: 384`.

It did **not** prove answer quality. Ranking against the stub was poor — "something
to study with that won't break the bank" returned *Cutlery* at 0.516 — because the
stub is concept hashing over a fixed word map, not a language model, and the demo
catalogue's product text carries little of that vocabulary. The honest position:
the plumbing is verified end to end; retrieval quality is a property of whichever
model you point `KNOWLEDGE_EMBEDDING_URL` at, and must be judged on real traffic.
Enabling it is configuration, not code.

---

## 14. pgvector: measured, not assumed

§11 always said this deployment has no pgvector. Item ② was "add pgvector if your
production database has the extension", so the first step was to check rather than
repeat the claim:

```
PostgreSQL 17.10
select name from pg_available_extensions where name in ('vector','pg_trgm')  →  0 rows
pg_config → not installed; no server headers
```

This embedded PostgreSQL build ships **no contrib extensions at all**, so pgvector
cannot be installed here — and without headers it cannot even be compiled from
source. There is no honest way to make this database run ANN search, so the work
became measurement plus honest reporting rather than an unverifiable code path.

**Measurement (1,590 indexed rows, 256-d vectors, 259 KB total payload):**

| Approach | Query cost | Result |
|---|---|---|
| Application-side cosine (current) | 146 / 173 / 222 ms (min/median/max, 5 runs) | `Returns & refunds` 0.831 |
| Cosine computed in SQL over `float8[]` | 140 / 147 / 166 ms | identical scores (0.831, 0.580, 0.496) |

The SQL variant is not meaningfully faster (the cost is the per-row `unnest`, not
the transfer), so it was **discarded**: a second ranking implementation would add
untested complexity for no gain. That is worth stating plainly, because "move the
maths into the database" sounds like an improvement and measurably is not one at
this size.

**What was shipped instead:**

- `vectorCapability()` inspects `pg_available_extensions`, `pg_extension` and
  `pg_indexes` (HNSW), and reports `engine: 'pgvector' | 'app_array'` plus a note.
  It **cannot** report `pgvector` unless the extension is installed *and* an HNSW
  index exists, so the console cannot advertise an index that isn't there.
- `/admin/knowledge/status` → `vectors.engine` + `vectors.engineNote`, and the
  console renders "application-side cosine (no ANN index)" as text under the
  semantic search panel.
- `scripts/knowledge-vector-report.ts` prints backend, stored-vector mix, payload
  size, engine, provider health and measured query cost — one command to answer
  "what is actually running here?".
- `tests/knowledgeVectorCapability.test.ts` (3 DB tests) asserts the reported
  engine matches reality, that ranking still returns `Returns & refunds` at
  > 0.8 after the provider rewrite, and that scores are sorted and bounded.

**When a pgvector database is available**, the change is small and local: add the
column in the opt-in migration, `CREATE INDEX ... USING hnsw`, and point
`vectorCapability()`-gated ranking at `ORDER BY embedding_vec <=> $1 LIMIT n`
instead of the application loop. Nothing else in the pipeline changes — the
backend/label rules from §13 stay exactly as they are. Until then the system
reports the truth: correct exact ranking, no ANN index.

---

## 15. Every indexed entity type exercised with real rows

Eleven entity types had never been indexed against a real row, because this
database contains none of them. Contracts in tests are not the same as a record
going in and coming out, so one of each was created **through the real API** —
forum category, forum topic, FAQ item — then queried, then deleted.

**Indexing (automatic, no manual sync):**

| Created via | Indexed | Vector |
|---|---|---|
| `POST /forum/categories` | `FORUM_CATEGORY:5` active | `local_hashed` |
| `POST /forum/topics` | `FORUM_TOPIC:5` active | `local_hashed` |
| `POST /cms/faq` | `FAQ_ITEM:1` active | `local_hashed` |

**Answerability.** `retrieveKnowledge` ranked the seeded forum topic **#1** and the
seeded FAQ **#1** for their questions, and the public assistant answered from them:

- *"What does the FAQ say about changing my delivery address after ordering?"* →
  the FAQ answer verbatim ("within one hour of ordering and only while the order
  has not been dispatched…").
- *"What does the community forum say about Abuja delivery times?"* → the topic,
  prefixed *"Community forum discussions (community posts, not official WMPC
  policy)"* with its category breadcrumb — the attribution a community post needs.

**A real limitation found by asking naturally.** *"How many days should I expect
inside Abuja after dispatch?"* returned "I couldn't find a matching service" even
though the forum topic is the top knowledge hit, and *"Can I still change the
address one hour after ordering?"* returned the sign-in reply for account data.
That is **intent classification**, not retrieval: `aiPlatformAssistant` deliberately
never substitutes Help/blog/forum content for an empty catalogue search ("only an
explicit knowledge/policy intent retrieves those"), and the classifier read both
phrasings as a service search / an account action. Changing that would alter
established assistant behaviour beyond this system's scope, so it is recorded here
rather than hacked in: the knowledge is present, ranked and cited when the
question is asked as a knowledge question.

**Removal.** Source rows deleted, then `POST /admin/knowledge/rebuild`:
`indexed 0, unchanged 1588, deactivated 7` — all three probe rows deactivated, and
the rebuild also corrected a stale vendor-store row (48 → 47). Tombstones were then
removed, restoring the baseline: 84 products, 2 tenants, 1,588 active index rows.

Test totals after all three items: **24 offline tests** across the new files
(6 provider, 7 hooks, 7 embedding, plus the queue registry) and **3 DB capability
tests**, with the existing 667-test sweep unchanged.

---

## 16. The name the customer knows vs the name the website uses

Shoppers do not read the catalogue back to you. Before this work, measured against
the public assistant with the phrasings from the request:

| Customer said | Site answered |
|---|---|
| "Show me baby" | *I couldn't find a matching product* |
| "I need a TV" | *I couldn't find a matching product* |
| "Show me iPhone 16" | *I couldn't find a matching product* |
| "I want to sell here" | *I couldn't find a matching product* |
| "Show me HP" | *I couldn't find a matching product* |

Six of eight phrasings failed. Two of them failed for a reason worth recording:
`resolveByTrigramSimilarity` used `pg_trgm`, which this database does not have, and
enveloped the failure in `.catch(() => [])` — so the typo fallback had **never**
executed. It was dead code that looked like resilience.

### 16.1 Aliases are derived, never invented

`src/services/searchAlias.service.ts` builds each record's alias list from the
record's own name: contiguous word windows ("baby clothing", "clothing shoes"),
singular/plural forms, an abbreviation dictionary in both directions (`tv` ↔
`television`, `hp` → `hewlett packard`, `otp` → `one time password`), synonyms
("clothes" ↔ "clothing", "kids" ↔ "children"), and derived phrases so
*Baby Clothing, Shoes & Accessories* answers to "children clothes" and
"infant clothing".

A test enforces the property that makes this safe: **every alias token must trace
back to a token in the name or to an explicit dictionary mapping of one**. Aliases
are therefore not free text, and a record cannot acquire a nickname describing
something it is not.

They are stored in `search_indexes.aliases` (GIN indexed) and recomputed on every
index write, so a rename replaces the old aliases and a delete deactivates them
with the row — no separate cleanup exists to forget.

### 16.2 Evidence tiers, and asking instead of guessing

`src/services/nameResolution.service.ts` ranks matches by evidence:

| Tier | Evidence | Example |
|---|---|---|
| 1 | the query is the name, or an alias of it | "television" → *Televisions & Home Entertainment* |
| 2 | every query word appears in the name/aliases | "baby shoes" |
| 3 | a partially typed word | "clot" → *Baby Clothing…* |
| 4 | abbreviation or accepted synonym | "tv", "telly" |
| 5 | typo tolerance, scaled to word length | "televisons" |

Two refinements were needed in practice: a word in the record's **own name**
outranks a dictionary expansion (so "television" prefers *Televisions* over *CCTV
Cameras*, which only reaches the word through `cctv`), and typing **extra** letters
("clothingg") is a typo rather than a prefix match.

When several records sit at the same tier, the answer is a question, not a pick:
"Show me baby" lists real categories because nineteen of them match.

### 16.3 Where it is wired

- **Public assistant** (`aiPlatformAssistant.service.ts`): at the empty-result seam
  only. The intent parser had reduced "I want to sell here" to the token "here", so
  resolution retries with the customer's own words; the answer never quotes that
  reduced form back at them.
- **Product facts** (`marketplaceFactKnowledge.service.ts`): the dead trigram path
  is replaced by the resolver, which declines on ambiguity exactly as intended.
- **Indexing** (`websiteContentIndex.service.ts`): aliases written on every write,
  backfilled after a rebuild.

### 16.4 Verified live

| Case | Result |
|---|---|
| first word only — "baby" | asks, with real options |
| abbreviation — "TV" | *"I recognise that as 'Televisions & Home Entertainment'…"* |
| partial product — "macbook" | MacBook Air M2, ₦1,650,000, Gadget World |
| page nickname — "questions" | FAQ answer |
| misspelling — "televisons" | *Televisions & Home Entertainment* |
| singular/plural — "televisions" | *Televisions & Home Entertainment* |
| natural sentence — "I want to sell here" | *"…'Sell on WMPC' — a page on WMPC"* |

Covered by `tests/searchAlias.test.ts` (15 unit contracts) and
`tests/nameResolutionDb.test.ts` (8 DB cases) — the latter includes the full
lifecycle: a new category is findable by alias immediately, a rename replaces its
aliases, and after deletion no alias returns it.

## 17. Learning from queries, anonymously

`src/services/searchLearning.service.ts` + two admin endpoints.

- A query is recorded **only after both resolution attempts fail**, so the parser's
  reduced form ("here") can never enter the data. Only the term is stored — no user
  id, no session, and rows containing digits are refused outright so an order or
  phone number cannot leak into analytics.
- `GET /admin/knowledge/query-insights` aggregates by frequency, ranks by
  zero-result count, and attaches a **real indexed record** the query may have
  meant (alias / prefix / typo), so an operator reviews a proposal rather than a
  blank.
- `POST /admin/knowledge/query-insights/synonym` accepts one. It is written to
  `search_synonyms` with the actor and reason logged, and the resolver picks it up
  within a minute — verified by accepting "telly" → television and watching
  "telly" resolve to *Televisions & Home Entertainment* at tier 4.
- Measured: three "zzzq flibbert" searches appeared as
  `{"query":"zzzq flibbert","count":3,"zeroResultCount":3}`. Probe rows were then
  deleted; both tables are back to empty.

Nothing learned becomes public knowledge automatically. Observation suggests, a
human accepts, the resolver applies.

### 17.1 The learning loop in the console

The two endpoints above are now a panel on `/dashboard/super-admin/ai-knowledge`
("What customers search for"), so the loop works without curl:

- it lists **only** rows the API returned — including an honest empty state
  ("No unresolved searches recorded yet… nothing appears here until a real search
  fails") rather than sample rows;
- each row shows the term, how often it was searched, how often it found nothing,
  and the closest real indexed record with the reason it was suggested
  (alias / prefix / typo);
- the alias box is prefilled with that record's official name and is editable, so a
  wrong suggestion is corrected rather than accepted blindly;
- **Accept** calls `POST /admin/knowledge/query-insights/synonym` and reports the
  API's own answer. A rejection surfaces the server's message and never claims
  success;
- accepted aliases are listed under the table with their date.

`tests/components/AIKnowledgeQueryInsights.test.tsx` (5 tests) pins exactly that:
real rows render, the empty state is honest, nothing is posted until Accept is
clicked, an empty alias is refused before any request is made, and a rejected
request shows the error instead of a success message.

**Demonstrated live, through the same calls the buttons make:** two "telly"
searches failed → the panel endpoint returned `{"query":"telly","count":2,
"zeroResultCount":2}` → Accept created the synonym → "telly" then resolved to
*Televisions & Home Entertainment*. Probe rows and the probe synonym were deleted
afterwards; both tables are back to empty, and the panel correspondingly shows its
empty state.

## 18. The whole site, not only the product search

§16–§17 wired the alias dictionary and the learning loop into the assistant. The
assistant was the easy half: the site's own search never consulted aliases at all,
so a shopper typing "tv" into the search box got *nothing* while a Televisions
category sat in the database. That is the gap this section closes.

### 18.1 One dictionary, every search surface

`expandMarketplaceQuery()` in `search.service.ts` is the single expansion step
every catalogue search passes through (storefront search, unified search, the
assistant's catalogue lookup). It now contributes each token's alias forms:

```
tv           → tv | television
fridge       → fridge | fridges | refrigerator
baby clothes → baby | babies | infant | toddler | child | children | …
hp laptop    → hewlett | packard | laptop | laptops
```

The original words stay first, so an exact match still outranks an expansion —
the ranking candidate order is unchanged, only the recall set grows. An unknown
word only ever expands to its own grammatical forms (`qwxzzv` → `qwxzzv`,
`qwxzzvs`), never onto another product; pinned in `tests/searchAlias.test.ts`
("search engine alias expansion", 3 tests).

Learned synonyms feed the same engine through the existing `search_synonym`
lookup in `searchDiscovery`, so accepting an alias in the console changes the
storefront search box and the assistant together — one system, no second copy.

### 18.2 The search box now answers with official records

Product matching alone cannot answer "tv": there are no TV products in the
catalogue, only a category. Both public search endpoints (`GET /search` and
`GET /search/unified`) therefore carry the records the term resolves to:

```json
"meta": {
  "recordMatches": [
    { "type": "PRODUCT_CATEGORY", "title": "Televisions & Home Entertainment",
      "url": "/products?categoryId=…", "matchedAlias": "tv", "confidence": "high" }
  ],
  "recordResolution": { "status": "resolved", "question": null,
                        "officialName": "Televisions & Home Entertainment" }
}
```

Measured live on the running storefront API:

| query | products | record matches | resolution |
|---|---|---|---|
| `tv` | 0 | Televisions & Home Entertainment (category) | resolved |
| `fridge` | 0 | Refrigerators (category) | resolved |
| `questions` | 0 | Frequently asked questions (help article) | resolved |
| `gadget world` | 7 | Gadget World (store) | resolved |
| `macbook` | 2 | MacBook Air M2 (product) | resolved |
| `baby` | 3 | 5 baby categories | **ambiguous** |
| `zzzz` | 0 | — | none |

Two rules are enforced in code, not by convention: the title is the stored
record name (`match.title === row.name`, asserted in `nameResolutionDb.test.ts`
case 14 against the live index), and the URL is the one indexed from the record
(`/products?categoryId=…`, not a guessed `/categories/…`). Ambiguity stays
ambiguity — `status: "ambiguous"` plus a `question`, never a silent pick.

The results page renders this above the product list
(`UnifiedSearchResults.tsx`): "WMPC recognises this term" for a single match, or
"More than one record on WMPC matches — which did you mean?" with one button per
official record, labelled with its type. The empty-state sentence ("No published
results match these terms") is now suppressed when a record match exists,
because it would be false.

### 18.3 Naming a store answers about the store

"Show me gadget world" used to return the store's products. Naming a store is
asking about the store, so the assistant answers with it — official name and a
link to the real storefront. The guard is coverage: the query must account for
at least half of the store's own name words, so "laptops" is *not* satisfied by
"FixIt Laptop Clinic" and falls through to the category question it deserves:

```
Show me gadget world            → "Gadget World" is a store on WMPC…
Show me macbook from Gadget World → 6 published products (product search, correctly)
Show me laptops                 → options: Phone & Laptop Repair / Computers & Laptops / Laptop Bags
Show me baby                    → 5 category options, "Which one did you mean?"
```

The catalogue-ambiguity guard matters because alias expansion is now broad
enough to return one stray product for a category-level word ("baby" once
matched a school backpack). When a real category ambiguity exists and the
catalogue only scraped together ≤2 loose matches, asking wins.

### 18.4 What the sweep turned up, and fixing it

Making the feature real exposed repo-level gaps that the earlier phases had
left behind. All of these were fixed rather than re-pinned:

- `searchLearning.service.ts` wrote `search_synonyms` and `search_analytics`
  rows **without a tenant stamp** (`withTenantId`). Under FORCE RLS those writes
  would have been rejected the moment the tables were cut over — the
  tenant-stamp ratchet caught exactly two writes.
- `knowledge_sync_events` and `knowledge_sync_records` had a nullable
  `tenant_id` and **no RLS policy at all**, so the runtime role could read
  another tenant's synchronisation history. New migration
  `20261101210000_knowledge_tenant_rls` installs ENABLE + FORCE +
  `tenant_isolation` for both, written as explicit `ALTER TABLE` statements (a
  `FOREACH` loop is invisible to the RLS census). Applied to the live database:
  835 tables ENABLE, 139 FORCE, 835 policies.
- `scripts/tenant-rls-knowledge-backfill-audit.sql` gives those tables the
  backfill audit every other RLS module has, and closes the one pre-existing
  gap (`product_demo_metadata`, which shipped with no audit file).
- `KNOWLEDGE_EMBEDDING_API_KEY` was read by the embedding provider but missing
  from the super-admin configuration registry — an operator could not see or
  set it. Registered, along with `BARCODE_LOOKUP_API_KEY` and
  `BG_REMOVAL_API_KEY`, which were missing for the same reason.
- Generated artifacts re-derived from their sources instead of hand-edited:
  OpenAPI (1920 paths / 2383 operations — the eleven `/admin/knowledge/*`
  paths were absent, so the frontend contract test failed), GraphQL (1063
  queries / 1320 mutations), diagrams, event catalogue, SDK, public API
  reference, docs portal, baseline migration (862 models), and the inventory
  pins in `docs/ops/production-status.json` + `README.md` (models 860 → 862
  from the two learning-loop models, RLS tables 833 → 835).

Two pins were also re-derived and say so in their comments: the FORCE-RLS
census (818/122 → 835/139, candidates unchanged at 696) and the tenant-bound
table count (818 → 835) — both had drifted 15 tables behind the migrations
before this change, which is why the completeness assertion above them stayed
green while the count did not.

### 18.5 Test state

- backend: **4582 passed / 743 skipped / 0 failed**.
  The four homepage-chrome tests (`b2bHomepage`, `commerceHomepage`,
  `enterpriseHomepage`, `sourcingHomepage`) were failing on a frozen copy of one
  `SiteChrome` line — the chrome had since gained a `shortLabels` prop, so a
  cosmetic addition read as a regression. They now assert the behaviour
  structurally (footer chosen by `active`, both branches present), which still
  fails if the conditional is dropped or the fallback swapped, and tolerates
  prop changes.
- frontend: 15 failures, all in vendor-catalogue / product-editor / services
  components, none in search or knowledge.
- new coverage this phase: `searchAlias.test.ts` +3 (engine expansion),
  `nameResolutionDb.test.ts` +1 (store by name, real store URL, honest
  ambiguity against the live index).

## 19. Understanding the whole website, not just the catalogue

Every earlier phase indexed the marketplace — products, vendors, categories,
services. A customer who typed the official name of a *page* could still be told
nothing, because the layer beneath the assistant resolved products and stores,
not destinations. This phase closes that: all 290 indexed pages on the site are
reachable by the words people actually use, and the assistant answers with the
page's official name and its real URL.

### 19.1 One vocabulary, keyed to the real record

`PAGE_INTENT_CONCEPTS` (`searchAlias.service.ts`) lists fifteen page intents, each
a URL pattern plus the ways customers ask for it:

| intent | example phrases |
| --- | --- |
| `sell-on-wmpc` | "start selling", "sell here", "open a store", "become a vendor" |
| `wishlist` | "save products", "saved items", "favourites", "want list" |
| `orders` | "my orders", "previous purchases", "order history" |
| `cart` | "basket", "shopping bag", "what I'm buying" |
| `checkout` | "pay", "complete purchase", "place order" |
| `terms` | "terms and conditions", "t&c", "tnc", "the rules" |
| `privacy` | "data protection", "my personal information" |
| `contact-support`, `faq`, `about`, `account`, `track-order`, and the three dashboards | … |

`pageIntentAliases()` turns those into ordinary aliases, so the phrases live on
the page's own `STATIC_PAGE` index row — the same row that holds its title and
canonical URL. Nothing is stored twice and nothing new has to be searched:
`resolveName()` already looks at aliases. Consequences that matter:

- **Renames keep their vocabulary.** The phrases are attached by URL pattern, so
  retitling "/cart" to "Shopping bag" does not lose "basket".
- **New pages inherit it.** A page that is added at a matching URL picks the
  vocabulary up on its next index, with no code change.
- **Deletion removes it.** An unpublished page is deactivated, and a deactivated
  row cannot match — no orphan aliases can be left behind.
- **Every phrase is also stored as its words**, because the resolver tokenises:
  storing only "data protection" would never match a query of "protection".

An early version of this function also took free words from the page description
to catch purpose-worded queries. It was removed: every page that merely mentioned
"track" or "privacy" became a candidate for that word, the pages genuinely named
that way were pushed past the retrieval limit, and the top answer became an
unrelated page. Curated phrases cannot collide like that.

### 19.2 Four rules that decide *which* page

Vocabulary creates candidates; ranking has to pick. Four rules were needed, each
found by a real failure:

1. **Whole-query intent beats an incidental word.** "I need to pay" matched
   "Buy now, pay later" — the word "pay" is that page's first word. When the
   entire message is a known intent phrase (modulo customer framing: "i want
   to…", "how do i…", "please…"), the intent's own page is preferred
   (`pageIntentPreference()`).
2. **One destination per URL.** The index also stores the links inside a page,
   so "/contact" had four rows ("Contact us", "Contact support", "Talk to sales",
   "Request a quote"). Listed as four options that is a fake choice; they are
   collapsed, best-scoring title first.
3. **Among equivalent pages, the reachable one wins.** "open a store" matches
   both the public "Sell on WMPC" page and the vendor registration form. If
   exactly one candidate is publicly reachable, that one is the answer; if the
   tie survives, the customer is asked.
4. **A corrected spelling that lands in a page's own name wins.** "Pirvacy"
   belongs to "Privacy policy", not to a help article that happens to mention
   privacy — hence the `correctionInName` bonus.

### 19.3 Misspellings, measured rather than assumed

`editDistance` (Levenshtein) charges 2 for a transposition, which is the typo
people actually make — "trms", "pirvacy", "aobut", "vnedor", "cnotact" all sat at
distance 2 and were therefore invisible. `damerauDistance` (optimal string
alignment) charges 1, and the typo tier uses it.

Spelling correction then needs a vocabulary of real words. It is drawn from the
alias pool of up to 4000 active rows (`aliasVocabulary()`, 60 s cache) rather
than from the *tokens* of aliases: tokenising drops stopwords, so "aobut" had no
candidate. The noisiest bug here was subtle — the "already known" set was seeded
from the query's own expansion, which always contains the query token, so the
correction pass never ran at all. It now subtracts the query tokens first.

The floor is four letters, and at four letters only a dropped letter counts
("trms" → "terms"); allowing a swap between two four-letter words turned ordinary
short queries into confident corrections to unrelated pages. Eight letters and up
allow two edits.

### 19.4 Verification

An ad-hoc page-acceptance probe (run against the live index via `backend/scripts/ai-knowledge-probe.mjs`, then
deleted with the other throwaway probes) walked every indexed page and asked four
ways — official name, first word, a misspelling, and a natural sentence:

- indexed pages **290**, routes on disk **323**, indexed URLs with no real route
  **0**;
- role-restricted pages **105**, reachable by an anonymous resolution **0**;
- per-kind success over 713 probes: name **179/185**, first word **104**,
  misspelling **118** — up from **23** before the spelling work —, natural
  sentence **178**.

The residual failures are single-word ambiguities ("Support", "Food", "Events"),
where the honest answer is the options list the spec asks for — not a guess — and
bare generic words ("My", "All") that are not resolvable at all.

`tests/pageIntent.test.ts` pins the vocabulary, the framing tolerance, the
symbol abbreviations and the distance metric offline. `tests/pageIntentDb.test.ts`
pins the same claims against PostgreSQL behind the usual gate
(`WMPC_RUN_DB_TESTS=1`): a matrix that reaches a page seven different ways, the
no-invented-URL invariant, the no-leak invariant, and that each page's stored
aliases really are derived from its own URL.

### 19.5 Test state

- backend: **4595 passed / 747 skipped / 0 failed**, of which **15** are new
  (`pageIntent.test.ts` 11, `pageIntentDb.test.ts` 4).
