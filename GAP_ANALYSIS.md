# WMPC — Gap Analysis

Living record of (a) intentionally-deferred work that belongs to a later session (versioned seams), (b) spec gaps that are reserved/undefined, and (c) infrastructure limitations of the current environment. Updated each session.

**As of:** end of Session 9 (Steps 101–110 complete).

---

## 1. Intentionally-deferred (versioned seams built this session — owned by a later session)

| Seam (Session 4) | Owning session | What Session 4 shipped | What the owning session adds |
|---|---|---|---|
| Gift-card input at checkout | Session 25 (Gift Card Platform, Steps 281–290) | UI field + `composeOrderNotes` captures the code on the order | Redemption/authorization/capture/settlement, wallet ledger entries |
| `food_attributes` JSON on `products` | Session 5 (Steps 36–40 food system) | Lightweight JSON seam on the product + detail-page display | **FULFILLED in Session 5** — `FoodMenu`/`MenuCategory`/`Dish` + kitchen workflow now consume it |
| Shipping-zone validation | Session 10 (Location Control, Steps 113–120) | `validateShippingZone` wired into `createOrder`; rejects out-of-zone | Hierarchical country/state/city engine, Geo-IP, region pricing |
| Vendor location control panel | Session 10 | `LocationControlPanel` stores display/shipping intent in `DELIVERY` settings | Cascading dropdowns, Geo-IP detection, DB-level filtering, admin overrides |
| Customer location indicator | Session 10 | `LocationIndicator` stores chosen location client-side (no IP) | Geo-IP auto-detect, region-based product visibility |
| Cart persistence (server) | Session 8 (Steps 90–95) | Client-side cart (Redux + localStorage), multi-vendor | Server `cart_sessions`, abandoned-cart recovery jobs |
| Financial-overview depth | Session 6/7 (financial reporting) | Aggregate widget over existing models | Revenue charts, tax reporting, payout tracking, date-range exports |
| Admin location-system controls | Session 10 | Placeholder widget listing the integration points | Country enable/disable, location analytics, region governance |

These are **not** gaps in Session 4's defined scope — each is explicitly out of Session 4's steps and is preserved as a stable, documented integration point.

---

### Session 5 seams (added this session)

| Seam (Session 5) | Owning session | What Session 5 shipped | What the owning session adds |
|---|---|---|---|
| Dish storage temperature placeholder | Session 7 (Logistics cold chain, Step 164) | `storage_temp_min/max_c` on `Dish` | Cold-chain/hot-hold enforcement in transit |
| Food delivery-radius guard | Session 10 (Location Control) | `checkFoodDeliveryRadius` reads store-settings `LOCAL_ONLY` radius | Hierarchical zones + Geo-IP distance |
| Multi-currency FX rates | Session 15 (Localization, Step 143) | Indicative static rates in `lib/i18n.ts` + display switcher | Live/cached FX, backend normalization, region pricing |
| Language switcher / i18n | Session 15/24 (Steps 143, 264) | Client-side language pref + switcher | Full i18n/l10n, RTL, locale-aware formatting, translations |
| Community forum (enterprise) | Session 18 (Step 168) | Lightweight `ForumCategory`/`ForumTopic`/`ForumPost` + UI | Badges, reputation, moderation roles, AI community assistant |
| PWA offline layer | Session 20+ (Edge/Offline, Step 189) | `sw.js` network-first + SWR, `/offline` fallback | Full offline-first mobile, conflict resolution, edge sync |
| Recommendation engine (ML/vector) | Session 15 (Step 131) / Step 171 | Co-occurrence + view-based + personalization + feedback loop | Semantic/vector recommendations, behavioral models |

### Session 6 (now complete — variations deferred to Step 129)

Session 6 delivered: feature flags, platform settings, coupons, flash sales, search history, email templates, admin reporting, audit log + CSV, system health, recently viewed, **bulk CSV upload, customer loyalty, platform monetization (featured + banners), queue status, and launch-readiness/DR audit**.

| Sub-feature | Step | Status |
|---|---|---|
| Product variations | 52 | Deferred to Step 129 (Enterprise Product Catalog) to avoid a parallel table |
| Bulk CSV product upload | 52 | Follow-up batch |
| Vendor growth tools (banner creator, promo scheduling, boost visibility) | 64 | Follow-up batch |
| Platform monetization (featured products, banner ads, subscription upsell) | 67 | Follow-up batch |
| Customer loyalty rewards | 66 | Follow-up batch (recently viewed ✅ done) |
| DB indexing/polish, caching/job-UI hooks, advanced logistics viz | 62/63/65 | Follow-up batch |
| DR prep UI, final launch-readiness audit | 68–70 | Follow-up batch |

## 2. Reserved / undefined spec gaps (do NOT implement)

Per `CLAUDE.md`, two Part ranges were never supplied in any spec material:

| Range | Part | Status |
|---|---|---|
| Steps 191–200 | Part XVI | **Undefined** — do not invent content. Flag to product owner before scheduling a session. |
| Steps 271–280 | Part XXI | **Undefined** — do not invent content. Flag to product owner before scheduling a session. |

Session 4 did not touch either range.

---

## 3. Environment / tooling limitations (sandbox)

- **`binaries.prisma.sh` unreachable.** The Prisma client is generated via the sandbox offline fallback (`scripts/generate-client.mjs` + `scripts/stub-engine-server.mjs`). On a real machine, `npm install` downloads the genuine engine and `prisma generate` works normally.
- **No live Postgres/Redis in the sandbox.** Backend tests therefore exercise **pure helper functions** (the same pattern as Sessions 1–3) rather than hitting the DB. The Prisma-touching functions are thin wrappers over these tested helpers. End-to-end integration against a live DB happens in the deployment/staging environment.
- **No migrations directory checked in.** Migrations are produced by `prisma migrate dev` against a live database (Session 1 onward). The schema is additive-only; `prisma migrate dev`/`migrate deploy` will diff cleanly.

---

## 4. Remaining defined gaps after Session 4

- Session 6 (Steps 52–70): Administration & Vendor Tools — **✅ complete** (feature flags, platform settings, coupons, flash sales, search history, email templates, admin reporting, audit log + CSV, system health, recently viewed, bulk CSV, loyalty, monetization, queue status, DR/launch audit). Variations deferred to Step 129.
- Sessions 7–25 as listed in `SESSION_TRACKER.md` "Future Sessions". **Not started.**

---

# FINAL GAP ANALYSIS — Sessions 1–21 (2026-08-08)

## Spec gaps (reserved/undefined — require product-owner scope before building)

| Range | Status | Action |
|---|---|---|
| **Part XVI (Steps 191–200)** | ⬛ UNDEFINED in supplied spec | Not built; flagged to product owner per CLAUDE.md rule (never invent) |
| **Part XXI (Steps 271–280)** | ⬛ UNDEFINED in supplied spec | Not built; flagged to product owner per CLAUDE.md rule (never invent) |
| Steps 251–260 (Part XIX tail) | 🟡 Reserved "future-ready platform standards" (quantum-ready crypto, tokenization, ESG, IoT) | Explicitly reserved/not built speculatively per spec §20.10; ESG/quantum crypto already covered by Steps 265/170/175 foundations |

## Intentionally-deferred seams now fulfilled

| Seam | Owning session | Status |
|---|---|---|
| Gift-card input at checkout (order.service seam) | **Session 21 — Gift Card Platform (Steps 281–290)** | ✅ **FULFILLED** — full lifecycle + redemption + wallet/escrow settlement + external providers (v4.8 Step 290) |
| AI Agent Marketplace (v4.7) | Session 21 — Step 247 | ✅ FULFILLED — AgentListing/AgentInstallation feeding Step 181 registry |
| Documentation architecture (16-volume) | Session 21 — Step 267 | ✅ FULFILLED — DocumentationVolume/Page + ENGINEERING_STANDARDS.md |
| Platform certification + maturity + governance charter | Session 21 — Steps 268/269/270 | ✅ FULFILLED |

## Infrastructure limitations (environment)

- `binaries.prisma.sh` unreachable in sandbox → WASM schema parser + stub-engine server for `prisma generate` (real machines use normal generation)
- External LLM/gateway/geoip calls stubbed behind adapters (sandbox-mode safe, prod-swappable)
- Production IaC/DR drills documented, not executed (no cloud access in sandbox)
