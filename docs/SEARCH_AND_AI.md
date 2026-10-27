# WMPC Unified Search & AI Assistant — implementation and verification report

**Date:** 2026-10-25 · **Branch:** `arena/b7225ac1-wmpc` · **Scope:** web (desktop + mobile web) and the Expo mobile app.

This is the deliverable report for the "connect all five search modes to the real
marketplace backend and the WMPC AI assistant" task. Every statement below is
either a code path you can open or a number taken from a test/build log named in
§5. Nothing here claims a feature works because an icon renders.

---

## 1. Completed vs. unavailable

One interface, five modes. `GET /search/capabilities` reports the **real** state
of each mode for the deployment that answers, and every client renders that
state instead of assuming. A mode that is not configured says so.

| Mode | Status | What actually happens | Depends on config? |
|---|---|---|---|
| **1. Text** | ✅ Working | `GET /search/unified` over PostgreSQL: products, professional services, vendors/providers, categories, tags. Partial matches (`contains`, case-insensitive), tokenised multi-term queries with stopword stripping, a curated `search_synonyms` table, prefix/title-weighted relevance scoring, filters (category, vendor type, price range, rating, country/state/city, in-stock), 5 sort orders, pagination + infinite scroll, autocomplete (`/search/autocomplete`), trending (`/search/trending`), recent searches (`/search/history` + local `wmpc:recentSearches`), empty-state copy. Visibility enforced: only `ACTIVE` products of `ACTIVE` vendors, tenant-scoped, region-aware pricing. Courses/tickets/subscriptions/bookings/bundles/memberships are reachable through the same catalog surface via `product_type`/entity filters and the unified result card. | No |
| **2. Voice** | ✅ Working (browser path) / ⚠️ server STT optional | Web Speech API in the browser with the language list from `SEARCH_VOICE_LANGUAGES`; permission requested **only** when the shopper presses the mic; the transcript is shown and editable before the search runs; unsupported browsers and denied permissions get distinct, honest messages. `POST /search/voice` also accepts `audioBase64` and transcribes server-side **only when `AI_STT_API_URL` + `AI_STT_API_KEY` are set** — otherwise it returns `503 STT_UNAVAILABLE` and the UI says so. It never reports success for a failed transcription. | Server STT: yes |
| **3. Image** | ✅ Working (local visual index) / ⚠️ OCR off by default | `POST /search/image` (multipart field `image`): server-side magic-byte validation, size limit, EXIF/GPS stripping, perceptual-average-hash similarity against the `product_image_index` table, distance threshold, preview, progress, cancel and retry in the UI. The response reports `index.indexedProducts` vs `activeProducts`, so an empty index produces "no product images are indexed yet" rather than fake matches. OCR terms are added only when `SEARCH_OCR_API_URL` + `SEARCH_OCR_API_KEY` are configured; otherwise `ocrAvailable: false`. Uploaded query photos are **not persisted**. | OCR: yes |
| **4. Barcode / QR** | ✅ Working | `POST /search/barcode` resolves EAN-13, EAN-8, UPC-A, UPC-E, Code 128/39, ITF-14, QR and Data Matrix payloads against `product_barcodes`, then vendor SKUs (`product_variations.sku`), then serial numbers. GS1 check-digit validation and UPC-E→UPC-A expansion implemented and unit-tested. `POST /search/barcode/decode` decodes a photo **server-side** with `zxing-wasm` (no third-party service, no key, no cost). Unknown code → `found: false` + the backend's real `alternatives` + "Product not found" copy. QR payloads are classified: catalog/serial references search the catalog, WMPC-hosted links may be offered, **external URLs are never opened and never executed** — they are shown as text with a warning (`SEARCH_QR_TRUSTED_HOSTS` decides what counts as internal). Mobile adds camera scanning with torch and an explicit stop control (`expo-barcode-scanner`), plus photo and typed-entry fallbacks. | No |
| **5. WMPC AI assistant** | ✅ Working (grounded) | The AI tab reuses the existing grounded `PlatformAssistantPanel` → `POST /ai/assistant/turn` (or `/ai/assistant/public/turn` for guests). Intent parsing, price/currency/category/location/availability/rating filters and recommendations all resolve through the **same** catalog services as text search; results are real, clickable listings. With `WMPC_AI_PROVIDER=LOCAL` (the default) the runtime is the deterministic policy engine and the panel labels advice vs. verified data; a hosted model is used only if an operator configures one. It cannot bypass payment, order, account or admin authorization — purchasing goes through the existing confirmed workflows. | Hosted LLM: optional |

**Explicitly unavailable / not enabled in this deployment**

- Server-side speech-to-text — needs `AI_STT_API_URL` + `AI_STT_API_KEY`. Until then `POST /search/voice` with audio returns `503 STT_UNAVAILABLE`; the browser Web Speech path still works.
- OCR on uploaded photos — needs `SEARCH_OCR_API_URL` + `SEARCH_OCR_API_KEY`. Reported as `ocrAvailable: false`.
- Meilisearch relevance/typo-tolerant ranking — `SEARCH_BACKEND=postgres` by default. Set `SEARCH_BACKEND=meilisearch` + `MEILISEARCH_URL`/`MEILISEARCH_API_KEY`/`MEILISEARCH_INDEX` to enable; PostgreSQL remains the authoritative filter layer. In postgres mode, "typo tolerance" is the curated `search_synonyms` table, not fuzzy matching — this is stated rather than implied.
- A paid visual-similarity provider — deliberately not used (see §4).
- The visual index is empty until products with images are indexed (`POST /search/image/reindex`, admin). The UI reports coverage truthfully instead of pretending.

---

## 2. Architecture

```
              ┌──────────────────────────── ONE interface ───────────────────────────┐
 web /search  │  SearchModes (ARIA tablist: text · voice · image · barcode · AI)      │
 mobile app   │  SearchScreen + SearchInput(mic/camera/barcode) + BarcodeScanSheet    │
              └───────────────┬──────────────────────────────────────────────────────┘
                              │  same REST contract, same result schema
        ┌─────────────────────▼──────────────────────┐
        │ backend/src/routes/search.routes.ts        │  auth · permissions · rate limits · multer (memory)
        ├────────────────────────────────────────────┤
        │ search.controller.ts (20 handlers)         │  one response envelope per mode, safe errors
        ├────────────────────────────────────────────┤
        │ search.service · voiceSearch.service       │
        │ imageSearch.service · barcodeSearch.service│
        │ barcodeDecoder.service · searchOcr.service │
        │ searchCapabilities.service                 │  ← the honest capability probe
        │ searchMeasurement.service                  │  ← analytics without sensitive data
        │ aiPlatformAssistant.service                │  ← grounded AI
        └─────────────────────┬──────────────────────┘
                              │ tenant-scoped Prisma reads (RLS enforced in PostgreSQL)
                    PostgreSQL · product_image_index · product_barcodes
```

- **Indexing on catalog change:** `product.service.ts` schedules post-commit hooks — `reindexProduct` on create/update, `unindexProduct` on delete, `scheduleVisualIndex` on create **and** on image replacement; `productMedia.service.ts` re-indexes the visual hash when a primary media row is added. Barcodes are indexed by `indexProductBarcode` inside the vendor barcode endpoints. Nothing runs inside a DB transaction; nothing blocks the commerce flow.
- **Documented indexing delay:** `GET /search/capabilities` → `index.indexingDelaySeconds = 30` (post-commit hook budget). Public search results are cached for at most **30 seconds** (`SEARCH_RESULT_TTL_SECONDS`, via `cache.service.ts`: Redis when configured, an in-process TTL/LRU tier otherwise), and every catalog write invalidates the `wmpc:cache:search:` and `wmpc:cache:storefront:feed:` key prefixes in a post-commit hook, so a create / update / unpublish reaches shoppers inside that same 30-second convergence window. The visual/ranking index converges on the same budget.
  - **What is *not* cached:** any location-scoped search (a `countryId` / `stateId` / `cityId` / `country` / `state` / `city` / `lat` / `lng` / `radiusKm` filter makes `isSearchCacheable()` return `false`, so it always executes fresh), per-user recent searches and search history, and the AI assistant's grounding lookups beyond the catalog page they reuse.
  - **Why caching cannot cross a tenant or a user:** the cached payload is produced by `executeSearchProducts()`, which always runs under `withTenantContext(searchPlatformContext(), …)` — the module-14 cross-tenant *public mall* read posture — so there is no tenant-specific variant of a result page that could be served to the wrong tenant. The cache key is `searchFingerprint()`, a stable hash of the normalized query, filters, sort and page only; it carries **no** user identity, and product search is not personalized (`userId: null`). Per-user data lives in separate, uncached functions.
  - **Test-suite consequence (found during the merge):** because the in-process tier works with no Redis present, a test that mutates catalog rows with a raw `tx.product.update(...)` now reads a stale cached page. Mutate through the service layer (`updateProduct`) and await `cacheInvalidatePrefix(`${CACHE_NAMESPACE}:search:`)` — the invalidation hook is fire-and-forget post-commit, so awaiting it makes the assertion deterministic instead of racy. `tests/barcodeSearchDb.test.ts` does exactly this.
- **Indexes:** `product_barcodes` has unique `(code, tenant)`-scoped lookup indexes plus `product_id`/`format` indexes (migration `20261025090000_product_barcode_search`); the search paths reuse the existing product/vendor/category indexes.
- **Caching:** `GET /search/capabilities` is public with a 60-second cache; the relevance backend seam caches nothing stale — PostgreSQL stays authoritative.
- **Security:** API keys live only in server env (`env.ts`, zod-validated, registered in the super-admin configuration registry). Uploads are memory-only, type-sniffed, size-capped (`SEARCH_IMAGE_MAX_BYTES`, `SEARCH_VOICE_MAX_AUDIO_BYTES`), metadata-stripped, and never written to disk. A dedicated `searchUploadLimiter` returns `429 SEARCH_UPLOAD_RATE_LIMIT`. Errors are typed codes, never stack traces. Tenant isolation is enforced by RLS + `searchPlatformContext()`; a cross-tenant vendor barcode read returns **404**, not 403 (deliberate non-disclosure).
- **Analytics:** `searchMeasurement.service` records success, zero-result, latency and error counts tagged `FULL_TEXT`/`VOICE`/`IMAGE`/`BARCODE`. QR payloads are logged only as `qr:<kind>` — never the payload. `GET /search/measurement` is ADMIN/SUPER_ADMIN only. No query text is stored with an identity beyond the shopper's own `search_history` rows (unique per `(user_id, query)`, deletable by the shopper via `DELETE /search/history`).

---

## 3. Endpoints and services actually used

Base path `/api/v1`. All handlers in `backend/src/controllers/search.controller.ts`.

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /search/capabilities` | public (60 s cache) | Real per-mode availability, engines, limits, languages, formats, index coverage, retention |
| `GET /search/unified` | optional | The unified result schema (`products`, `services`, `vendors`, `meta`) used by every mode |
| `GET /search` | optional | Catalog search (legacy/compat shape) |
| `GET /search/autocomplete` | optional | `{suggestions[], tags[], vendors[]}` |
| `GET /search/trending` | public | `[{term, count}]` |
| `GET /search/history` · `DELETE /search/history` | auth | Recent searches (read / clear) |
| `POST /search/click` | optional | Click attribution with a per-page `searchTrackingToken` |
| `GET /search/measurement` | ADMIN/SUPER_ADMIN | Search analytics |
| `POST /search/voice` | optional | `{webSpeechText}` **or** `{audioBase64, audioMimeType, language}` + filters |
| `POST /search/image` | optional | multipart field **`image`**; `limit`, `maxDistance`, `useOcr` |
| `POST /search/barcode` | optional | `{code, format?, alternativeQuery?, limit?}` |
| `POST /search/barcode/decode` | optional | multipart field **`image`** → server-side zxing decode + lookup |
| `GET /search/barcode/validate` | optional | Check-digit/format/QR classification without a lookup |
| `GET|PUT /search/barcodes` · `GET /search/barcodes/availability` | auth + `products.update` | Vendor barcode management |
| `POST /search/image/index` · `POST /search/image/reindex` | `products.update` / `admin.manage` | Visual index maintenance |
| `POST /ai/assistant/turn` · `POST /ai/assistant/public/turn` | auth / public | Grounded AI assistant (mode 5) |

Error codes a client can rely on: `NO_VOICE_INPUT 400`, `EMPTY_TRANSCRIPT 422`, `STT_UNAVAILABLE 503`, `STT_UNREACHABLE|STT_ERROR 502`, `NO_IMAGE 400`, `UPLOAD_TOO_LARGE 413`, `UNSUPPORTED_UPLOAD 415`, `BARCODE_DECODER_UNAVAILABLE 503`, `SEARCH_UPLOAD_RATE_LIMIT 429`.

Client code: `frontend/src/lib/{searchCapabilities,voiceSearch,barcodeScanner}.ts`,
`frontend/src/components/search/{SearchModes,SearchModeUi,SearchResultCard}.tsx` +
`modes/{TextSearchMode,VoiceSearchMode,ImageSearchMode,BarcodeSearchMode}.tsx`,
`frontend/src/components/search/{UnifiedSearchResults,SearchBar,PlatformAssistantPanel}.tsx`;
`mobile/src/components/catalog/{BarcodeScanSheet,SearchInput,VoiceSearchSheet}.tsx`,
`mobile/src/screens/search/SearchScreen.tsx`, `mobile/src/services/catalog.service.ts`.

---

## 4. New dependencies, providers and cost

| Addition | Where | License / cost | Fallback |
|---|---|---|---|
| `zxing-wasm@2.2.4` | backend | Apache-2.0, **free**, runs in-process (WASM) | Manual entry + vendor SKU lookup; `GET /search/barcode/validate` still validates typed codes |
| `expo-barcode-scanner@~13.0.1` | mobile | MIT, **free**, on-device | Server-side photo decode (`POST /search/barcode/decode`) + typed entry; both work on every device |
| `sharp` (already present) | backend | Apache-2.0, free | n/a — used for hashing/metadata stripping |

**No new paid third-party API was added.** OCR, hosted STT, Meilisearch and a
hosted LLM are all *optional seams* that stay off until an operator sets the
credentials, and each one has a working fallback above. If any is enabled later,
the cost, approval and fallback must be recorded here first — that is why the
env comments point at this document.

---

## 5. Test results and what was verified by hand

Every number below was measured on 2026-10-25 in this checkout, after merging
`origin/main` (`5f2410d5`). Run logs live in the sandbox `/tmp` and are not
committed; the commands are given so each line can be reproduced.

DB-gated suites ran against the embedded PostgreSQL on `127.0.0.1:55433`,
recreated empty and then migrated (`npm run db:local:migrate`: **115 applied, 0
skipped**; RLS 742 ENABLE / 69 FORCE / 742 policies / 768 public tables), with
`backend/scripts/miniredis.mjs` listening on `6379`. Both are prerequisites, not
optional fixtures — §10.1 records the 17 files that fail without Redis and the
`roles_name_key` collisions a seeded database causes, and §10.7 records why Redis
must be flushed whenever the database is recreated.

| Check | Command | Result |
|---|---|---|
| Backend full suite | `WMPC_RUN_DB_TESTS=1 npx vitest run --maxWorkers=1` | **4341 passed, 0 failed, 0 skipped** (354 files) in 320 s |
| Frontend full suite | `npx vitest run --maxWorkers=1` | **1122 passed, 0 failed** (123 files) |
| Mobile suite | `npm test -- --maxWorkers=1` | **240 passed, 0 failed** (28 suites) |
| Backend typecheck | `WMPC_TSC_HEAP_MB=6144 npm run typecheck` | 0 errors — but only after an 8 GiB swapfile; see §10.4 |
| Frontend typecheck | `npx tsc -p tsconfig.json --noEmit` | 0 errors |
| Mobile typecheck | `npx tsc --noEmit` | 0 errors |
| Backend lint | `npm run lint` | 0 errors (fixed a `no-constant-binary-expression` inherited from `main`, §10.8) |
| Frontend lint | `npm run lint` | 0 errors, 2 pre-existing warnings in untouched files |
| Mobile lint | `npm run lint` | 0 errors, 15 pre-existing warnings in untouched files |
| Frontend production build | `npm run build` | ✓ compiled in 29.2 s, **277/277 static pages**, `/search` prerendered at 25.5 kB (167 kB first load) |
| Inventory gate | `node backend/scripts/verify-inventory.mjs` | derived values confirmed against source (767 models · 96 enums · 1522 paths · 1931 operations · 841 queries · 1090 mutations · 731 RLS tables) |
| Repository gates | all 14 `:check` scripts | PASS — `db:migrate:baseline`, `openapi`, `events`, `diagrams`, `sbom`, `graphql`, `infra`, `observability`, `security`, `privacy`, `sdk`, `api-reference`, `inventory`, `docs-portal` |
| Mobile bundle gate | `npm run verify:imports` | 123 mobile source files resolve cleanly |
| Mobile copy gate | `npm run check:footer-copy` | up to date with the web copy catalogue |
| Frontend gates | `tokens:check`, `routes:check`, `ui:check` | PASS (75 palette steps, 7+7 semantic vars; component catalog in sync, 13 components) |

Search-specific suites (all green): `barcodeSearch` 20, `barcodeDecoder` 7,
`searchUploads` 9, `searchCapabilities` 8, `searchModes` 14, plus DB-gated
`barcodeSearchDb` 20, `schemaDriftDb` 3, `windels` 2; mobile
`barcodeSearch` + `barcodeScanSheet` 21.

**Mandatory acceptance criteria → where each is proven**

| Criterion | Evidence |
|---|---|
| Real text results | `searchModes`, `unifiedSearch` (web + mobile), `/search/unified` contract tests |
| Voice transcribe → search | `voiceSearch` (mobile lib), `VoiceSearchSheet` tests, `searchModes` voice contract; denied/unsupported paths asserted |
| Image real matches **or** truthful unavailable message | `searchUploads` 9, `searchModes` image contract (asserts `index` coverage + `notice`), `visualIndexStats()` |
| Barcode finds an existing product | `barcodeSearchDb` 20 against real rows; `barcodeSearch` 20 offline |
| QR handled safely | `barcodeSearch` QR classification tests (vCard/URL/serial/text), `BarcodeScanSheet` "never offers navigation for an external QR link" |
| Invalid barcodes → useful errors | `barcodeDecoder` 7, `barcodeSearch` validation tests (`EMPTY`/`TOO_LONG`/`UNRECOGNISED`/`CHECKSUM`), mobile "not found + alternatives" test |
| AI references real listings | `PlatformAssistantPanel` grounding tests, `aiPlatformAssistant.service` (`grounded: true` in capabilities) |
| Filters / sorting / currency / pagination / links | `unifiedSearch` (mobile), `UnifiedSearchResults` + `SearchResultCard` tests, region pricing path in `search.service` |
| Camera / mic denial handled | `BarcodeScanSheet` denied-camera + denied-library tests, `VoiceSearchSheet` denied tests |
| No layout overlaps | Mobile: barcode control added as an opt-in `SearchInput` prop (only `SearchScreen` passes it) + bottom-sheet modal, so the announcement bar, footer, cart and menus are untouched; `mobileFooter`, `homeHeroLayout`, `menuSheet`, `screens.render` all pass. Web: modes render inside the existing `/search` section, no second search bar |
| Tenant isolation | `barcodeSearchDb` cross-tenant 404 test, `tenantIsolationTenantContextAdoption` 228 (re-pinned to 1085 spans / 235 files — see §9), `tenantRlsMigrationIntegrity` (730 tables) |
| Catalog change appears within documented delay | `product.service` post-commit hooks + `index.indexingDelaySeconds = 30` published by `/search/capabilities` |
| Automated tests cover success / invalid / failure / permissions | suites listed above |
| Production build, lint, typecheck, regressions | table above |

**Manual testing performed in this environment (stated honestly).** The sandbox
has no camera, no microphone and no GUI browser, so *device-level* passes were
not possible. Everything below was nevertheless executed for real, against a
running API server (`tsx src/index.ts`, port 5000) on the embedded PostgreSQL
with all 109 migrations applied, **730 RLS-enabled tables and 57 FORCE RLS**,
and a seeded demo catalog (8 listings across PHYSICAL / SERVICE / COURSE /
EVENT_TICKET / SUBSCRIPTION, 3 registered identifiers, 8 indexed cover images):

- `GET /search/unified?q=ankara` → 5 real results with prices, currencies and
  vendor; `q=cleaning` → 2 services; `q=tailor` → the tailoring course (partial
  match); `GET /search/autocomplete?q=ank` → product + tag + vendor groups.
- `POST /search/image` with a real PNG → `matches[0]` = *Ankara Two-Piece Set*,
  `similarity 100`, `matchedOn "visual-hash"`, `index {indexedProducts: 8,
  activeProducts: 8, coverage: 1}`.
- `POST /search/barcode` `5901234123457` → **found**, `matchedBy "barcode"`,
  `format EAN_13`, product + `/products/9` link. `WMPC-SKU-0042` → found.
  `2000000000015` (valid EAN-13, not in catalog) → `found: false`, "Product not
  found — no published WMPC listing carries this code." `5901234123456` (bad
  check digit) → "That barcode failed its GS1 check digit — it was probably
  mis-scanned."
- `POST /search/barcode/decode` with **real rendered symbol images** (`bwip-js`
  EAN-13 / EAN-8 / Code 128, `qrcode` QR): engine `zxing-wasm (in-process)`,
  decoded `5901234123457` EAN_13 → Ankara Two-Piece Set; `WMPC-SKU-0042`
  CODE_128 → Steel Water Bottle; `96385074` EAN_8 → Adire Indigo Scarf.
- QR safety, live: `https://app.windels.com/products/9` → `kind WMPC_PRODUCT`,
  `action OPEN_LISTING`, resolved to product 9. `https://example.test/promo` →
  `kind EXTERNAL_URL`, `action COPY`, "WMPC did not open it and will not
  redirect you automatically." `javascript:alert(1)` → `kind UNSAFE_SCHEME`,
  `action NONE`, "Blocked: a QR code tried to pass a \"javascript:\" payload.
  WMPC never executes these."
- `POST /search/voice` with a browser transcript → `provider "web-speech"`,
  `language "en-NG"` + real results. With `audioBase64` and **no STT
  configured** → `503 STT_UNAVAILABLE`. With a blank transcript → `400
  NO_VOICE_INPUT`. No path returned fabricated results.
- `POST /ai/assistant/public/turn`: "ankara" → *Ankara Two-Piece Set — ₦24,500
  by Windels Demo Store*; "steel bottle" → *WMPC Steel Water Bottle 750ml —
  USD 12.99* (currency preserved); "cleaning services" → the real service with
  its price unit; "ankara dress under 30000 naira" → 5 listings, **all under
  ₦30,000** (the ₦35,000 course correctly excluded). Every product group item
  carries `id`, `title`, `price`, `currency`, `url`, `rating`, `vendor` from the
  grounding row.
- `GET /search/capabilities` → all five modes `available: true`, each with its
  real engine and privacy line; voice additionally reports
  `reason: "No server-side speech-to-text provider is configured…"` and the
  exact env vars to set; `ai.runtimeAvailable: false, provider LOCAL,
  grounded: true`; `relevance {provider: "postgres", ok: true}`.
- Earlier, offline: UPC-A `036000291452` and UPC-E `01234565` decoded through
  the production reader and expanded to the correct 13-digit GTINs.

**Still required before sign-off (needs hardware this sandbox does not have):**
camera and microphone permission prompts on a physical iOS/Android device,
torch and stop-control behaviour, on-device scan performance, and a real browser
pass for Web Speech in Chrome/Edge/Safari — plus a visual check that the new
controls clear the announcement bar, mobile footer, cart and AI assistant on a
small screen (see §7).

---

## 6. Privacy and retention (reported by `/search/capabilities`)

Uploaded search images and voice audio are processed in memory and **not
stored**; EXIF/GPS metadata is stripped before hashing; only the derived hash
and the OCR/STT text are used, then discarded. Search queries are retained per
the published `retention.searchQueries` window and are deletable by the shopper;
assistant history is kept 90 days. No search media is written to disk or sent to
a third party unless an operator configures the optional OCR/STT provider.

---

## 7. Remaining configuration, credentials, indexing and deployment steps

1. **Run the migrations.** `20261025090000_product_barcode_search` (new
   `product_barcodes` table, RLS-enabled, idempotent).
   The `vendor_profiles.cover_image_url` **schema-drift repair** this branch
   originally shipped as `20261025120000_vendor_profile_cover_image` was
   **dropped when merging `main`**: PR #109 independently landed the identical
   idempotent repair as `20261025170000_schema_drift_repair_vendor_profiles`,
   and keeping both would have left two migrations for one column plus a
   timestamp collision with `20261025120000_vendor_payout_automation`. Main's
   migration is now the single source of that repair. (The drift was a column
   mapped in `schema.prisma` that no migration ever created, so every
   vendor-profile INSERT failed with "column does not exist".) It stays guarded
   by `tests/schemaDriftDb.test.ts`.
2. **Backfill audits.** Two SELECT-only audits were added and are wired into the
   coverage test: `backend/scripts/tenant-rls-gift-card-store-backfill-audit.sql`
   and `backend/scripts/tenant-rls-product-barcode-search-backfill-audit.sql`.
   Run them against production and clear any `null_tenant_rows` before cutover.
3. **Index existing product images** (image search is empty until this runs):
   `POST /api/v1/search/image/reindex` with `admin.manage`. Coverage is then
   visible at `GET /search/capabilities → index.visual`.
4. **Attach barcodes to catalog items.** Vendors use `PUT /search/barcodes`
   (permission `products.update`); until a code is attached, a scan falls back to
   SKU/serial matching and then to "not found + alternatives".
5. **Optional credentials** (all server-side only, all off by default):
   `AI_STT_API_URL` + `AI_STT_API_KEY` (server STT), `SEARCH_OCR_API_URL` +
   `SEARCH_OCR_API_KEY` (OCR), `MEILISEARCH_URL` + `MEILISEARCH_API_KEY` +
   `MEILISEARCH_INDEX` + `SEARCH_BACKEND=meilisearch` (typo-tolerant ranking).
   Each requires the documented cost + approval before it is turned on.
6. **Tune the limits** if needed: `SEARCH_VOICE_LANGUAGES`,
   `SEARCH_VOICE_MAX_AUDIO_BYTES`, `SEARCH_IMAGE_MAX_BYTES`,
   `SEARCH_QR_TRUSTED_HOSTS` (add any host whose QR links WMPC should treat as
   internal — currently `windelslife.com`, `www.windelslife.com`,
   `app.windels.com`).
7. **Mobile build:** `expo-barcode-scanner` is a native module — it needs a
   development build / EAS build (it is not available in Expo Go). The sheet
   detects this and falls back to photo decode + manual entry, so nothing breaks
   in Expo Go, but camera scanning requires the rebuild.
8. **Device + browser manual pass** (cannot be done in this sandbox): camera and
   mic permission prompts on iOS/Android, torch and stop control, Web Speech in
   Chrome/Edge/Safari, denied-permission copy, and a visual check that the new
   controls clear the announcement bar, mobile footer, cart and AI assistant.
9. **Regenerate derived artifacts after any further source change:**
   `openapi:generate`, `graphql:generate`, `sdk:generate`, `docs-portal:generate`,
   `node scripts/generate-sbom.mjs`, `node scripts/generate-diagrams.mjs`,
   `db:migrate:baseline`, and `node scripts/generate-public-api-reference.mjs`
   (the last one requires review + `--accept-source-changes`; never in CI).

---

## 8. Fixes made to pre-existing failures found while verifying

These were failing **before** this work and are unrelated to search, but a green
regression suite was an acceptance requirement, so they were fixed rather than
left red:

- `tests/routeReachability.test.ts` counted exported **helpers**
  (`giftCardStore.controller.ts::maskedPreview`, `::previewCodeMask`) as
  unreachable route handlers. The census now requires a request-shaped first
  parameter, and a new test pins the exemption list so a real handler can never
  be silently reclassified.
- `tests/goldenPathOnboarding.test.ts` asserted the literal
  `whatAreYouSelling: form.whatAreYouSelling`, which correct code no longer
  contains (the answer is composed from service categories first). It now pins
  the payload key **and** the composition.
- `frontend/src/app/vendor/products/page.tsx`: the infinite-scroll cleanup
  aborted the in-flight "load more" request but never released
  `inFlightMoreRef`, so a filter change or realtime catalog revision could wedge
  pagination permanently. This was the cause of the intermittently failing
  `VendorCatalog` test; the latch is now cleared on cleanup.
- `frontend/src/components/giftCardStore/GiftCardStore.tsx` advertised "Wallet
  redemption" on a guest-visible page, violating the guest wallet-privacy test;
  reworded to "Instant balance redemption".
- `tests/lib/navigation.test.ts`: `/gift-cards/claim` (a `noindex` emailed-token
  landing page, never menu-linked) is now in the system-route allowlist with the
  reason recorded.
- `backend/src/services/auth.service.ts`: `SessionUser` did not declare
  `country_code` although the login response already sent it — a real
  `tsc --noEmit` failure.
- Tenant RLS censuses re-pinned to the new reality (730 tenant-bound tables,
  1087 tenant-context spans across 237 files) with the deltas explained in
  comments, and `SEARCH_OCR_API_KEY` plus the two pre-existing gift-card secrets
  registered in the super-admin configuration registry.

---

## 9. Real defects found by verifying against a running platform

§5's suites were green before these were found. They surfaced only when the API
was actually started against a FORCE-RLS database with a real catalog and
exercised — which is the point of the acceptance rule that a passing test or a
rendered icon is not evidence. All three are fixed; the tests that pinned the
old behaviour were re-pinned with the reason recorded.

### 9.1 `indexProductImage` could never index anything (image search was structurally empty)

`imageSearch.service.ts` read the product under
`getServiceContext('imageSearch.service')`, whose tenant GUC is **NULL**. Under
FORCE RLS a NULL-GUC read of a tenant-owned row returns *no row*, so the
function threw `404 PRODUCT_NOT_FOUND` for products that exist. Its only
production caller is `scheduleVisualIndex`, a post-commit hook that deliberately
swallows errors (`.catch(() => null)`) — so on any FORCE-RLS deployment the
visual index silently stayed empty forever and `GET /search/capabilities`
reported `indexedProducts: 0`. The image-search UI was *truthfully* empty; it
was truthfully empty because of a bug.

`reindexAllProductImages` had already been promoted to the platform posture for
exactly this reason (its comment says so); the per-product indexer was missed.
It now reads the product platform-scoped — the same Module 14 posture as
`searchByImage` — and writes the hash row under the **product's own** tenant GUC,
so the `tenant_isolation` WITH CHECK still stamps the product's tenant.

Proven: after the fix, seeding 8 products produced `indexedImages: 8` and
`coverage: 1`, and a photo search returned a 100%-similarity match.

### 9.2 `indexProductBarcode` had the identical NULL-GUC defect

Same shape, same fix: resolve the product platform-scoped, then upsert the
identifier under the product's tenant. This is the documented entry point for
seeding and admin tooling, and it threw `PRODUCT_NOT_FOUND` for a product
created one line earlier in the same script.

Proven: `5901234123457` (EAN-13), `96385074` (EAN-8) and `WMPC-SKU-0042`
(Code 128) now register and resolve to their real listings.

`tests/tenantIsolationTenantContextAdoption.test.ts` was re-pinned for both:
ambient-census spans 1087 → **1085**, participating files 237 → **235** (neither
module calls `getServiceContext` any more), and the Module 45 assertion now
requires **4** platform-scoped reads in `imageSearch.service.ts` and **zero**
ambient ones, with the reason recorded in the test.

### 9.3 The AI assistant found a product and then denied it

`deterministicAnswer` — the grounded fallback used whenever the model runtime is
unavailable (i.e. always, with the default `WMPC_AI_PROVIDER=LOCAL`) — rendered
`comparison`, `services`, `providers`, `bookings` and `account`, but **not
`products`**. So a shopper who asked for "ankara" received

> "I couldn't find a published product, professional service or provider for
> "ankara"."

while `groups.products` in the very same response contained the Ankara
Two-Piece Set at ₦24,500. The UI showed the card and the text contradicted it.
That is precisely the failure mode this task forbids, in reverse: real data
present, answer claiming none.

Fixed by adding the products branch (title, price, currency, vendor and rating
all taken from the grounding row — never from model text), passing
`groups.products` into the *authenticated* grounded fallback too, and offering
each grounded product as a real `VIEW_PRODUCT` action link.

### 9.4 The assistant also inherited discovery's relevance floor

`searchDiscovery` drops anything scoring below 20, so a two-word ask like
"ankara dress" grounded **nothing** even though `GET /search/unified?q=ankara+dress`
returns the listing. An assistant that searches less well than the search bar is
not "connected to the real search service", so an empty discovery result now
falls back to `searchUnified` — the exact service behind `/search/unified`,
tenant rules and visibility included — carrying over any price/rating band the
shopper typed. The response says which grounding produced the answer
(`grounding.source`: `discovery.public` or `catalog.public`). This widens
recall; it does not loosen any rule, and an empty catalog result is still
reported as "not found".

### 9.5 `IdentitySequence.updated_at` had no database default (found by the merged baseline)

`@updatedAt` makes Prisma emit `updated_at TIMESTAMP NOT NULL` **without** a
database default, because the client supplies the value. That is fine for a
schema Prisma owns end to end, and it broke the moment two branches met:
`scripts/generate-baseline-migration.ts` regenerates DDL for all 767 models, so
the baseline now creates `identity_sequences` first — and the later migration
`20261025160000_security_identity_payout_protection` does
`CREATE TABLE IF NOT EXISTS … DEFAULT CURRENT_TIMESTAMP`, which became a no-op,
then a bare `INSERT` that named no `updated_at` and failed with a NOT NULL
violation. Every migration after it was blocked.

The model now carries `@default(now())`, so the regenerated baseline matches the
default the migration assumed. **No merged migration was edited** — rewriting one
would change its checksum for everyone who already applied it. Verified:
`db:local:migrate` applies 115 migrations, skips 0.

### 9.6 A barcode-search test bypassed the catalog cache and then blamed the code

`barcodeSearchDb` unpublishes a product and asserts the barcode stops resolving.
It mutated the row with `tx.product.update(...)` directly, which skips the
service layer — and the service layer is where catalog-cache invalidation lives
(`invalidateCatalogCaches` clears `wmpc:cache:search:` and
`wmpc:cache:storefront:feed:`). Public non-geographic search results are cached
for 30 s (`SEARCH_RESULT_TTL_SECONDS`) with an in-process fallback when Redis is
unavailable, so the unpublished product kept being served from cache and the
test failed against correct code.

The test now goes through `updateProduct()` and awaits
`cacheInvalidatePrefix(`${CACHE_NAMESPACE}:search:`)` — invalidation is
fire-and-forget after commit, so awaiting it is what makes the assertion
deterministic rather than timing-dependent. 20/20.

### 9.7 Professional-services changes wrote no realtime events at all (RLS rejection, swallowed five times)

`publishRealtime()` in `professionalService.service.ts` handed
`appendRealtimeEvent` the **module-level** Prisma client while the caller's
tenant context was still ambient. `withTenantId()` stamped the vendor's
`tenant_id` onto the row, but no connection GUC backed it, so the
`tenant_isolation` policy on `realtime_events` (ENABLE **and** FORCE) rejected
the insert:

```
new row violates row-level security policy for table "realtime_events"
```

All five call sites wrapped the call in `.catch(() => undefined)`, so profile
updates, listing creation, listing update/pause, booking creation and booking
update emitted **nothing** — and nothing anywhere said so. It surfaced only as an
empty outbox in `professionalServicesDiscoveryDb.test.ts`. The function even
accepted a `tenantId` argument and then dropped it.

Fixed by running the append under the `realtime.outbox` service identity — the
identity that policy admits explicitly, and the one `realtimeEvent.service.ts`
already uses for its own outbox access — with the tenant forced to the
**aggregate's** tenant rather than the ambient one, so a cross-tenant call cannot
attribute an event to the wrong tenant. Emission stays best-effort (the business
write has already committed) but the swallow is now a log line naming the event
and the aggregate.

Search relevance: this outbox is what tells subscribed clients that a listing or
its availability changed, so until it was fixed a shopper's realtime view of
professional-services results could stay stale indefinitely rather than converge
within the documented indexing delay.

## 10. Making the merged backend suite green (30 failing files → 0)

After merging `main` into this branch the backend suite reported **30 failed
files / 23 failed tests / 4137 passed / 181 skipped**. All 30 are now fixed. Two
thirds of them were not code defects at all, and the honest lesson is about how
the failures were read.

### 10.1 Two environment causes accounted for 17 files

**No Redis.** 17 files failed at *suite* level with every test skipped and zero
assertion failures — BullMQ/ioredis emitted 99 unhandled
`ECONNREFUSED 127.0.0.1:6379` errors and vitest attributes those to the file.
This sandbox has no `redis-server` binary and no Docker, but the repository
already ships `backend/scripts/miniredis.mjs` (a RESP2 server with Lua support)
for exactly that situation, and `notificationQueueDeliveryRlsDb.test.ts` already
referenced it. Starting it removed every connection error.

**A seeded database.** With Redis up, the gift-card and commerce suites still
failed — with `duplicate key value violates unique constraint "roles_name_key"`.
They insert fixtures with fixed ids:

```sql
INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW())
ON CONFLICT (id) DO NOTHING
```

The conflict guard covers `id`, not `name`. `db:local:reference` had been run to
seed the demo catalog used for the live verification in §5, so a `CUSTOMER` role
already existed at id 5 and the insert violated the *name* index instead. The
suite must run against a clean **migrated** database, not a seeded one
(drop/recreate, then `db:local:migrate`: 115 applied, 0 skipped).

Both were my setup, not the code. Worth stating plainly because a test file can
be reported FAILED with zero failed tests, and the `(N tests | M failed)` summary
plus a grep for connection errors is what distinguishes that from real breakage.

### 10.2 The interesting failures only appeared once tests actually ran

After those two fixes: **17 files / 27 tests failing and 0 skipped** — the 181
tests that had been silently skipping ran for the first time. Several suites had
been skipping on `main` too, which is how the defects below reached a merge.

Product code (7 real defects):

| File | Defect |
| --- | --- |
| `professionalService.service.ts` | Realtime outbox appends rejected by FORCE RLS and swallowed by `.catch(() => undefined)` at all five call sites (§9.7) |
| `vendorPayout.service.ts` | Settlement-id list and `LIMIT` interpolated into raw SQL; now bound through `Prisma.sql`/`Prisma.join`/`$queryRaw` |
| `vendorPayout.service.ts` | Rejected-webhook audit row created with no `tenant_id`; now an explicit, explained NULL |
| `identitySecurity/securityAudit.service.ts` | Advisory-lock key interpolated into raw SQL; now bound as `$1` |
| `financialEvents.service.ts` | Per-consumer savepoint name interpolated into raw SQL; now a constant (Postgres cannot bind an identifier) with a release after rollback so reuse is unambiguous |
| `dataSubjectRights.service.ts` | Five Session-40 tables absent from the personal-data registry, so they had no disposition and no stated legal basis |
| `superAdminConfiguration.registry.ts` | `PAYOUT_SANDBOX_WEBHOOK_SECRET` existed in the validated config schema but was invisible to administrators |

The three raw-SQL fixes were what turned `security:check` green — the gate bans
`${}` inside `$queryRawUnsafe`/`$executeRawUnsafe` outright, and it was right to:
the settlement ids were numerically coerced at the call site, but coercion at the
call site is not a guard, it just happened to hold.

The five newly classified tables were placed by what they actually contain, not
by name: `payment_holds` and `payout_destination_changes` carry `risk_level`,
`risk_flags`, `ownership_evidence`, `review_history` and `decision_reason`, so
they are fraud material — retained under AML/CFT and deliberately **not**
exported, since handing a subject the reviewer's reasoning is tipping-off.
`security_audit_events` is retained *and* exported (an audit trail the subject can
delete is not an audit trail, but they are entitled to see what was recorded),
linked by `actor_id` because it has no `user_id` column. `user_security_pins` and
`support_verification_challenges` hold `pin_hmac`/`pin_ciphertext` and `code_hmac`
— credentials, erased first and never exported.

Test code (8 fixes):

- `tests/dbGate.ts` gained two shared helpers, because both traps were general.
  `uniqueHandle()` replaces `` `sec${uniq().replace(/[^0-9]/g,'')}`.slice(0,18) ``:
  `uniq()` is `${pid}-${ms}-${counter}`, so taking the *first* digits throws away
  the counter and all but the top 10 of 13 timestamp digits — every fixture
  created in the same second got the same username and died on
  `users_username_key`. A longer prefix was worse (`renamed` left digits stable
  for hours). The counter now goes first, where no slice can remove it.
  `startTestNotificationWorker()` exists because `notify()` only **enqueues**: a
  BullMQ worker writes the row, so a suite asserting that an owner, vendor or
  finance admin "was told" needs a worker in its own process. Four suites polled
  for up to 30 s for a row nothing was ever going to write.
- `giftCardFirstParty` redeemed a platform-minted card with no PIN. Cards have
  carried a CSPRNG activation PIN since the gift-card store issuance change and
  `checkCardPin()` gates every redemption path; the test now resolves the PIN the
  way the buyer's delivery package does, on both the first-party and checkout
  paths.
- `sweepSchedulerWiring` counted only `setInterval` but compared against every
  `.unref()`, so two files that also unref a `setTimeout` primer looked like
  outliers while an un-unref'd `setTimeout` — the same shutdown-blocking bug the
  test exists for — would have passed unnoticed.
- `tenantIsolationTenantContextAdoption`: the two escrow writers the payout engine
  added (`releaseEscrowAmountToVendor`, `retainEscrowPlatformShare`), a fifth
  scoped wrapper in `escrowRelease.job.ts`, the phase-5a span census 27 → 28, and
  the auth identity helpers, which Session 40 moved to `authContext.ts` so the
  auth and rbac middleware can import them without a cycle.
- `tenantIsolationWebhooksIntegrationsFinish`: `identity_sequences` is
  platform-global by design — one counter space, because a per-tenant row would
  let two tenants be handed the same customer id.
- `typescriptRunner`: Session 40 moved the heap headroom fraction 0.875 → 0.95
  (the old budget OOM-aborted on a 3.9 GiB host) without updating the three
  numbers it derives.

Configuration and prose: `docs/ops/production-status.json` and `README.md`
claimed pre-merge counts (754 models, 1467 paths, 1872 operations, 818 queries,
1054 mutations, 730 RLS tables) against a merged tree that has 767 / 1522 / 1931
/ 841 / 1090 / 731. `inventory:check` exists to catch exactly this, and each
number was confirmed against the generator output before being updated.

> **Correction (2026-10-27):** the RLS figure above (**731**) was itself an
> undercount in the checker, not in the database. `verify-inventory.mjs` counted
> only static `ALTER TABLE "t" ENABLE ROW LEVEL SECURITY` statements and missed
> the PL/pgSQL `FOREACH ... EXECUTE format('ALTER TABLE %I …')` form used by the
> additive verticals (vendor payout, pharmacy/healthcare, private security,
> vendor invoicing). A migrated database reports **768** FORCE/ENABLE tables and
> the checker now reads both spellings; every other number in this table was
> re-verified unchanged. See §Session 42 in `SESSION_TRACKER.md`.

### 10.3 The gates, and one I initially read wrong

All 14 backend release gates pass: `db:migrate:baseline`, `openapi`, `events`,
`diagrams`, `sbom`, `graphql`, `infra`, `observability`, `security`, `privacy`,
`sdk`, `api-reference`, `inventory`, `docs-portal`.

An earlier pass reported all 14 green, and that report was wrong: the loop
captured `$?` **after a pipeline**, so it recorded `sed`'s exit status rather than
`npm`'s. `security`, `privacy` and `inventory` had been failing the whole time.
Every gate has since been re-run capturing the real exit code.

### 10.4 Typechecking the backend needs more memory than this sandbox has

`tsc --noEmit` over `src/**` (857 files, and a Prisma client generated from 767
models) does not fit in 3.9 GiB: a 2 GiB heap aborts with a JS heap OOM even for
a 107-file shard, and a 3.5 GiB heap is OOM-killed by the kernel. That is why
`scripts/typecheck.mjs` shards the program at all. An 8 GiB swapfile let the real
gate run to completion here — and it immediately earned its keep, reporting 8
errors the test suite could not see: `country_code` declared two and three times
in `auth.service.ts` and `oauthFlow.service.ts`, because the merge kept my
documented addition alongside `main`'s. Vitest strips types without checking
them, so every suite passed while the branch did not compile. One declaration per
interface now, keeping the required-but-nullable form (Prisma's `include` always
selects the column, so it is present and possibly null — an optional member would
let a caller omit it and quietly drop `countryCode` from a session response).

### 10.5 What this branch changes about `main`'s baseline

Clean `main` was **40 files red**, including its own `db:migrate:baseline:check`
gate (the committed baseline did not contain `identity_sequences`, while the
generator builds all 767 tables). This branch repairs that gate, fixes the seven
files that were red on `main` and green here, removes a false alarm from the
RLS-completeness guard (eleven tables install their policy from a PL/pgSQL
`FOREACH … EXECUTE format('CREATE POLICY tenant_isolation ON %I …')` loop, which
the census regex could not read — verified against live `pg_policies` and
`pg_class` before the census was taught both spellings), and adds the missing
backfill audit for `vendor_delivery_confirmations`.

### 10.6 The frontend failures were one bug class: `x?.y.z` is not a guard

The frontend suite had 13 failing tests across three files, and every one was
`main`'s new code crashing on an *empty success* response — a `200` whose body is
`{ data: {} }`. Optional chaining on the first hop does not help: the types
declare `funding`, `policy` and `queue` as non-optional, so `tsc` and eslint are
both silent, but at runtime `overview?.funding.payoutPoolNgn` throws on
`undefined.payoutPoolNgn`. Because the throw happens during render, it does not
degrade one panel — it takes the whole page down. `PayoutFundingPanel` alone
failed all ten `SuperAdminConfiguration` tests, because the panel renders inside
that screen.

Four sites, fixed at the boundary rather than by sprinkling `?.` through the
markup:

- `src/components/super-admin/PayoutFundingPanel.tsx` — seven unguarded
  `overview?.{funding,revenue,liabilities,unreconciled}.*` reads.
- `src/components/wallet/GiftCardWalletStatus.tsx` — now returns `null` unless the
  payload actually has the `policy` and `holds` it renders.
- `src/app/dashboard/gift-card-trading/page.tsx` — five list setters used
  `res.data?.data ?? []`, which only covers `null`/`undefined`; they now use the
  idiom the auctions and control-admin dashboards already use,
  `Array.isArray(res.data?.data) ? res.data.data : []`. The same loader cast
  `availability.data?.data as Withdrawability | null`, so `{}` became a
  `Withdrawability` with no `policy` and the render threw on
  `withdrawability.policy.paused`.
- `src/components/super-admin/GiftCardWithdrawalPanel.tsx` — the loader assigned
  unconditional casts straight into state, so `{}` set `policy` and `draft` to
  `undefined` and `queue` to a non-array (`queue.filter is not a function`,
  surfacing later as `visibleQueue.map is not a function`). It now applies only
  what the response carries and leaves the `null` / `[]` initial state alone
  otherwise; that state already renders safely.

The last one is worth more than the test it fixed. Guarding the shape means an
empty payload leaves `withdrawability` null, so the page shows nothing it cannot
support. Chasing the type with `?.` instead would have kept rendering
`policy.paused === undefined` as a *paused* badge and
`instant_withdrawals_enabled === undefined` as *disabled* — an admin screen
asserting a payout freeze it had no evidence for.

Frontend after the fixes: **123 files / 1122 tests pass**, lint 0 errors (2
pre-existing warnings), `next build` 277/277 static pages, `tsc --noEmit` clean.

### 10.7 Mobile, and one failure that was my environment, not the code

`mobile/node_modules` did not exist in this sandbox, so `npm test` exited 127
(`jest: not found`). After `npm ci` (1591 packages) and
`scripts/ensure-single-react-native.cjs`: **28 suites / 240 tests pass**, plus
`verify:imports` and `check:footer-copy`.

Two suites failed on the first full mobile run — a 5 s timeout in `app.smoke` and
an "Element type is invalid … `SafeAreaProviderCompat`" in `loading.test.tsx`.
Both pass in isolation, and the complete suite passes on an otherwise idle box.
They were contention: that run started while the frontend suite was still winding
down on a 3.9 GiB machine. Recorded here rather than quietly re-run, because
"passes the second time" is only evidence if you say what changed.

The backend's last red file was mine, and it is the reason this section exists.
After the fixes above the suite reported one failure —
`vendorPayoutFundingDb > an under-funded source keeps the settlement pending,
alerts finance, and pays once funded`, `expected 0 to be greater than 0` at the
finance-notification assertion. The same file passed alone, and passed when run
behind the three suites that preceded it.

Redis had the answer, and it was still holding the evidence: 298 completed
notification jobs, **0 failed**, and four `payout_funding_alert` job records
created at 16:50 and 17:46 UTC for users 13/14 and settlements 52/56 — while the
failing run (18:38:12–18:44:42 UTC) created **no funding-alert job at all**.
`notify()` deduplicates by `jobId = notify-<userId>-<eventKey>`, and the event key
is `payout_funding_alert:<settlementId>:<date>`; BullMQ silently ignores an `add()`
whose `jobId` still exists, and completed jobs are retained
(`removeOnComplete: { count: 500 }`). I had recreated Postgres before the run but
not flushed the long-lived `miniredis`, so the fresh database restarted its
sequences, regenerated the *same* small user and settlement ids, and collided
with the previous run's job records. Nothing was enqueued, nothing was logged,
the 30 s poll expired. `FLUSHALL` (311 → 0 keys) before a recreated-database run
is the fix.

The product behaviour is correct and should stay: a retried sweep on the same day
must not re-alert finance for the same settlement. The operational rule is the
part worth remembering — **recreate Postgres and flush Redis together, or
neither.** Any idempotency key that embeds a sequence id and a date will
otherwise collide across runs on a fresh database, and it fails silently, because
deduplication is supposed to be silent.

### 10.8 A dead null-guard that `main`'s CI was already failing on

`npm run lint` is not one of the fourteen `:check` gates, so the gate loop in
§10.3 never ran it. Running it anyway found one error, in code inherited from
`main` (`vendorPayout.service.ts:980`, blame `0ecb2ce50`):

```ts
const reserve = Number(settlement.other_fees) ?? 0;
```

`Number()` always returns a number, so the `?? 0` can never fire — that is what
eslint's `no-constant-binary-expression` reports. It was also aimed at the wrong
hazard: `Number(null)` is `0`, but `Number(undefined)` is `NaN`, and `NaN ?? 0`
is still `NaN`. The fallback could not have rescued the case it was written for.

In practice the bug was latent rather than live, because `other_fees` is
`Decimal @db.Decimal(12,2) @default(0)` and therefore non-nullable, so the value
was always finite. That is why 4341 tests passed with it in place. It was not
invisible, though: `.github/workflows/ci.yml` runs `npm run lint` in `backend`
with no `continue-on-error`, so `main`'s backend CI job was failing on this line.
Fixed to `Number(settlement.other_fees ?? 0)`, matching the idiom already used at
line 809 of the same file (`Number(settlement.gross_amount ?? 0)`).

This is the third time this pass that a check nobody ran locally turned out to be
red — the gates (§10.3, where my own loop reported `sed`'s exit status instead of
npm's), the typecheck (§10.4, which needed more memory than the sandbox has), and
now lint. The pattern is worth more than any single fix: a repository with 14
named gates still has checks living outside them, and "all gates pass" is not the
same sentence as "the repository is green".

### 10.9 A test that failed depending on how long the machine had been up

The last red file in the final full run was `payoutProtectionDb`, AC-05 ("support
verification is one-time, short-lived"), on `expect(verified.verified).toBe(true)`
— the *correct* code being rejected. The code is deliberately never returned by
the API (it is delivered only to the customer's own channel, so an agent cannot
read it back), which is the whole point of the control, so the test reads it out
of the notification body:

```ts
const code = (notice!.match(/\b(\d{6})\b/) ?? [])[1];
```

That body also quotes the case reference, and the case reference is
`SUP-${uniq()}` — `SUP-<pid>-<ms>-<counter>`. So the first six-digit run in the
message is the **pid**, whenever the pid happens to have exactly six digits, and
the hyphens on both sides satisfy `\b`. Measured directly at pid 112880:

```
old /\b(\d{6})\b/          -> 112880   (the pid)
new /one-time code is (\d{6})/ -> 483920   (the code)
```

Every earlier run passed because this sandbox's pids were still five digits. By
the final run they had crossed 100000, so the failure was deterministic — and
would have stayed deterministic until pids reached seven digits. A CI runner that
has been up for a while sits in the same window, which is what makes this worth
more than a shrug: the test's outcome depended on the machine's uptime, not on
the code under test.

Fixed by anchoring to the sentence that carries the code and keeping the
`^\d{6}$` assertion after it, so a wording change still fails loudly instead of
quietly scraping a different number. `payoutProtectionDb` is 7/7 at a six-digit
pid.

The general rule is the same one §10.2 reached from the other direction:
`uniq()` puts the pid first, and the pid and the timestamp are precisely the
parts that stay constant across a run while the counter is the part that differs.
Anything that parses a string containing `uniq()` is parsing the environment —
`uniqueHandle()` had to put the counter first for the same reason.
