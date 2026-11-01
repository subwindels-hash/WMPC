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
  (e.g. `categories/` → `components/super-admin/CategoryManager.tsx`)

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
| `tests/aiKnowledgeMarketplaceSync.test.ts` (DB) | 7 / 7 |
| `tests/aiKnowledgeFactsDb.test.ts` (DB) | 7 / 7 |
| `tests/aiKnowledgeFacts.test.ts` | 11 / 11 |
| assistant/knowledge/website sweep (39 files) | 556 passed, 53 skipped |

The DB suite proves the behaviour on the persisted row, not just the return
value: price edit re-hashes the record, `OUT_OF_STOCK` stays publishable and
reports `out_of_stock`, `DRAFT` withdraws the row (`is_active=false`) and
re-publishing restores it, draft announcements never activate, the deferred hook
reaches the table, and every count on the dashboard equals the same
`count({ where: { is_active: true } })` the page would render.

### Still open (Phase 4)

- Embeddings / hybrid recall: rows carry a pgvector-ready `embedding` slot that
  currently holds the grounded metadata + content hash, and lexical retrieval is
  used for candidate recall. No vector search is claimed or faked.
- `KnowledgeSyncRecord` as a first-class table: version history today lives in
  `search_indexes.embedding.contentHash`, the durable sync-state row and the
  failure registry. Per-record revision history is the remaining piece of §7.
