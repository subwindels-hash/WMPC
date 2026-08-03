# WMPC — Gap Analysis

Living record of (a) intentionally-deferred work that belongs to a later session (versioned seams), (b) spec gaps that are reserved/undefined, and (c) infrastructure limitations of the current environment. Updated each session.

**As of:** end of Session 4 (Steps 26–35 complete).

---

## 1. Intentionally-deferred (versioned seams built this session — owned by a later session)

| Seam (Session 4) | Owning session | What Session 4 shipped | What the owning session adds |
|---|---|---|---|
| Gift-card input at checkout | Session 25 (Gift Card Platform, Steps 281–290) | UI field + `composeOrderNotes` captures the code on the order | Redemption/authorization/capture/settlement, wallet ledger entries |
| `food_attributes` JSON on `products` | Session 5 (Steps 36–40 food system) | Lightweight JSON seam on the product + detail-page display | `food_menus`/`menu_categories`/`dishes`, kitchen workflow, prep-time validation |
| Shipping-zone validation | Session 10 (Location Control, Steps 113–120) | `validateShippingZone` wired into `createOrder`; rejects out-of-zone | Hierarchical country/state/city engine, Geo-IP, region pricing |
| Vendor location control panel | Session 10 | `LocationControlPanel` stores display/shipping intent in `DELIVERY` settings | Cascading dropdowns, Geo-IP detection, DB-level filtering, admin overrides |
| Customer location indicator | Session 10 | `LocationIndicator` stores chosen location client-side (no IP) | Geo-IP auto-detect, region-based product visibility |
| Cart persistence (server) | Session 8 (Steps 90–95) | Client-side cart (Redux + localStorage), multi-vendor | Server `cart_sessions`, abandoned-cart recovery jobs |
| Financial-overview depth | Session 6/7 (financial reporting) | Aggregate widget over existing models | Revenue charts, tax reporting, payout tracking, date-range exports |
| Admin location-system controls | Session 10 | Placeholder widget listing the integration points | Country enable/disable, location analytics, region governance |

These are **not** gaps in Session 4's defined scope — each is explicitly out of Session 4's steps and is preserved as a stable, documented integration point.

---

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

- Session 5 (Steps 36–51): Specialized UIs — delivery dashboard, wallet UI, subscription UI, event pages, vendor store page, food-vendor operational system, AI recommendation UI, live-streaming UI, community forum, affiliate dashboard, multi-currency/language switcher, SEO layer, performance optimisation, PWA. **Not started.**
- Sessions 6–25 as listed in `SESSION_TRACKER.md` "Future Sessions". **Not started.**
