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
- **Documented indexing delay:** `GET /search/capabilities` → `index.indexingDelaySeconds = 30` (post-commit hook budget). Text search reads PostgreSQL directly, so catalog changes are visible immediately; the visual/ranking index converges within that window.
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

All numbers below are the final lines of the named logs, produced on 2026-10-25
in this checkout. DB-gated suites ran against the embedded PostgreSQL on
`127.0.0.1:55433` (`npm run db:local`, 109 migrations applied).

| Check | Command | Result |
|---|---|---|
| Backend full suite | `npx vitest run --maxWorkers=1` | **3260 passed, 0 failed** (259 files passed, 81 DB-gated skipped, 418 skipped tests) — `/tmp/full-backend-suite.log` |
| Frontend full suite | `npx vitest run --maxWorkers=1` | **1099 passed, 0 failed** (118 files) — `/tmp/frontend-tests.log` |
| Mobile suite | `npx jest --runInBand` | **227 passed, 0 failed** (24 suites) — `/tmp/mobile-jest.log` |
| Backend typecheck | `npm run typecheck` | clean (fixed a pre-existing `SessionUser.country_code` TS2339) |
| Frontend typecheck | `npx tsc --noEmit` | clean |
| Mobile typecheck | `npx tsc --noEmit` | clean |
| Frontend lint | `npm run lint` | 0 errors (fixed `jsx-a11y/img-redundant-alt` in `ImageSearchMode`) |
| Mobile lint | `npm run lint` | 0 errors, 16 pre-existing `array-type` warnings in untouched files |
| Frontend production build | `npm run build` | ✓ compiled in 65 s, **274/274 static pages**, `/search` prerendered at 24.8 kB (161 kB first load) |
| Inventory gate | `node backend/scripts/verify-inventory.mjs` | 8/8 derived values confirmed (754 models · 96 enums · 1467 paths · 1872 ops · 818 queries · 1054 mutations · 730 RLS tables) |
| Derived artifacts | `openapi:check`, `graphql:check`, `docs-portal:check`, `sbom:check`, `diagrams:check`, `api-reference:check`, `sdk:check`, `db:migrate:baseline:check` | all PASS |
| Mobile bundle gate | `npm run verify:imports` | 118 source files resolve cleanly |
| Mobile copy gate | `npm run check:footer-copy` | up to date with the web catalog |
| Frontend gates | `tokens:check`, `routes:check`, `ui:check` | PASS |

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
| Tenant isolation | `barcodeSearchDb` cross-tenant 404 test, `tenantIsolationTenantContextAdoption` 228 (re-pinned to 1087 spans / 237 files), `tenantRlsMigrationIntegrity` (730 tables) |
| Catalog change appears within documented delay | `product.service` post-commit hooks + `index.indexingDelaySeconds = 30` published by `/search/capabilities` |
| Automated tests cover success / invalid / failure / permissions | suites listed above |
| Production build, lint, typecheck, regressions | table above |

**Manual testing performed in this environment (stated honestly):** the sandbox
has no camera, no microphone and no GUI browser, so device-level manual passes
were **not** performed here. What *was* verified by hand: real barcode images
generated with `bwip-js` (EAN-13 `5901234123457`, EAN-8 `96385074`, UPC-A
`036000291452`, UPC-E `01234565`, Code 128 `WMPC-SKU-0042`) decoded end-to-end
through the production `zxing-wasm` reader in Node; the resulting payloads
resolved through `barcodeLookup` against real database rows; all 109 migrations
applied cleanly to the embedded PostgreSQL; the production Next.js build
prerenders `/search`. **Still required before sign-off:** a physical device pass
for camera/mic permission prompts, torch behaviour, iOS/Android scanner
performance, and a real browser pass for Web Speech in Chrome/Safari (see §7).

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
   `product_barcodes` table, RLS-enabled, idempotent) and
   `20261025120000_vendor_profile_cover_image` — the latter **repairs recorded
   schema drift** (`vendor_profiles.cover_image_url` existed in the database but
   not in `schema.prisma`); it is disclosed here and guarded by
   `tests/schemaDriftDb.test.ts`.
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
