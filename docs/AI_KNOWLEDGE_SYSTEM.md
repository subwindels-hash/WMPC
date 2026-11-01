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
