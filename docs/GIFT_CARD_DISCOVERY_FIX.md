# Gift-card discovery and catalogue retrieval — evidence

Date: 2026-10-29. Branch: `arena/490304bc-wmpc`.

**Local functional verification passed. This is NOT staging/production release approval.** The backend compiler gate remains blocked by memory exhaustion. This report supersedes earlier gift-card assumptions, not the standing release blockers in `ASSISTANT_UPGRADE.md`.

## Root cause

1. Native WMPC gift cards are catalogue configuration in `gift_card_products`, `gift_card_denominations` and `gift_card_regions`. A checkout Product is provisioned on demand. Searching only `products` therefore omitted the feature even when gift-card configuration existed. `GIFT_CARD` being a registered ProductType did not register the separate source.
2. Conversation routing treated generic gifting as a recipient/budget question and did not preserve a distinct gift-card purchase source, currency and denomination. Buying, documentation, private redemption/balance and trading needed different routes.
3. Product discovery omitted useful brand/category/type metadata, did not share the website synonym expansion, and could exclude an exact name behind its 300-row popularity pool. SQL matches could subsequently be rejected by the ranking floor.
4. The floating assistant reconstructed `/products/:id`, which is invalid for denomination IDs. Unified website search also lacked a specialized-offer result contract.
5. A second, independent configuration issue was exposed by real browser testing: active migration-seeded non-base denominations were LEGACY_SEED values without audited FX provenance. The canonical store retires these on initialization. Advertising them before that retirement would contradict the real purchase workflow.

## Database audit: configuration is not inventory or a payable quote

Audit was performed with SQL after all 124 migrations and **before calling the application catalogue/seed workflow**:

- `products`: **0**.
- `gift_card_products`: **1 active**, code `WMPC-GIFT-CARD`.
- `gift_card_denominations`: **77 active**, seven each for 11 currencies; all checkout_product_id values NULL.
- `gift_card_regions`: **20**.
- The initial NGN legacy values included 5,000 / 10,000 / 20,000 / **50,000** / 100,000 / 500,000 / 1,000,000.

Calling the existing public store during browser verification legitimately retired 70 non-USD legacy rows. The follow-up SQL audit found **7 active USD rows, 70 inactive legacy rows, and 0 fx_rates rows**. Current USD face values are 5 / 10 / 20 / 50 / 100 / 500 / 1,000. Thus the local ₦50,000 request must NOT be presented as a purchasable offer. It receives a configured-offer/filter explanation and the real store link, not a claim that WMPC has no gift-card feature.

These are isolated local database observations, **not production inventory**. No fake gift-card Product, invented exchange rate, issued card or redemption secret was created to make discovery pass. Ordinary temporary product fixtures exercise generic retrieval and the 300-candidate boundary; synthetic browser accounts/catalogue items remain local test fixtures.

## Architecture and changed files

### Shared read-only catalogue boundary

- `backend/src/services/catalogueSources.service.ts`: specialized public-source registry; explicit selects of the canonical WMPC product, active/non-superseded denominations and purchase-enabled regions; currency, denomination, face-value bands and region restrictions. Rejects filters that do not apply to first-party offers instead of pretending to match a vendor/category/rating/location. Strict configuration/rate reads propagate errors. No seeding, issuing, checkout provisioning or provider refresh.
- `backend/src/services/giftCardCataloguePolicy.ts` and `giftCardCatalog.service.ts`: shared canonical product code and unchanged pure legacy-ladder retirement decision. Discovery mirrors the store decision from stored configuration/rates without changing catalogue rows. Derived/admin-fixed ladders are not retired simply because a provider is unavailable.
- `backend/src/services/catalogueQuery.ts`: shared gift-card/voucher/certificate normalization, currency/denomination extraction and registered-type label matching. Discount/promo/coupon vouchers are not blindly reclassified as gift cards.
- Public offers have `sourceKey=gift-card-denomination:<id>`, a real store deep link/design URL, `priceUnit=face value`, and `availabilityStatus=CONFIGURED_OFFER`. Face value is explicitly NOT the final fee/tax/FX purchase quote. No invented stock quantity or vendor.
- Checkout backing Product IDs are excluded from native Product search, including withdrawn backing rows, so they cannot duplicate the specialized source or bypass withdrawal. The initial real audit had no linked backing rows; no fake backing Product was manufactured for testing.

### Retrieval and conversation

- `backend/src/services/discovery.service.ts`, `discoveryIntent.ts`: native brand, category/parent, vendor/store, skills and registered-type retrieval/ranking; shared marketplace and active stored synonyms; exact-name query before the bounded popularity pool; SQL currency/price/rating/stock/active-vendor filters; strict error propagation. General browsing includes eligible specialized offers.
- `backend/src/services/assistantConversation.ts`: separate gift buy/help/send/redeem/balance/sell/ambiguous sell-or-redeem intents; source/currency/denomination follow-up state; explicit all-products browsing; preserve non-WMPC brand subjects rather than substituting WMPC offers.
- `backend/src/services/aiPlatformAssistant.service.ts`: retrieve before answering; use actual configured currencies/denominations; direct private operations to real authenticated workflows; published guidance fallback after a genuine empty catalogue search; database failure remains unavailable/retrieval_error, never product absence. Gift-card listing requests use the bounded 100-item discovery page, rather than the ordinary six-product recommendation limit.
- `backend/src/services/search.service.ts`, `controllers/search.controller.ts`: website unified search shares the adapter and normalization, SQL currency filtering, registered-type predicates and separate offer pagination. Existing native product/service identities remain intact.

### Website and documentation

- `frontend/src/components/search/UnifiedSearchResults.tsx`: separate specialized-offer cards; currency/denomination filters; Gift cards category maps to the real registered GIFT_CARD type, not a fabricated numeric category ID; independent pagination/append/dedup behavior.
- `frontend/src/components/search/PlatformAssistantPanel.tsx`: source-qualified keys, real offer links, image/price-unit display.
- `frontend/src/components/aiAgent/GlobalAiAgentChat.tsx`: preserve returned links/source keys/currency/price units rather than constructing Product links for denomination IDs.
- `frontend/src/components/giftCardStore/GiftCardStore.tsx`: honor currency/country/denomination deep links; currency changes send their new value rather than a stale state closure; stable accessible currency label.
- `frontend/src/components/layout/Sidebar.tsx`: customer Gift cards entry to the existing workflow.
- `frontend/src/lib/helpCenter.ts`, generated `backend/src/data/assistantPublicSources.json`: actual store, quote, recipient-email and secure-redemption guidance. No financial execution through public chat.
- Tests: `backend/tests/giftCardDiscoveryDb.test.ts`, updated `assistantRetrieval.test.ts`, and `frontend/e2e/assistant-real.spec.ts`.

## Checked sources and privacy

Checked the real Prisma models, canonical catalogue/FX/store/checkout/redemption services, mounted store routes, Help source/snapshot, conversation/discovery/website search, floating chat, result components and customer navigation. Database reads covered Products, product categories/brands, vendor profiles, active search synonyms, specialized configuration and stored FX/configuration. Relevant issued-card and redemption services were audited/tested for ownership and validation, **not registered as public retrieval sources**.

Public adapter output selects no issued-card table, code, PIN, encrypted credential, private balance, recipient email or redemption secret. Public chat routes redemption/balance to authentication; ownership, status, PIN, ledger/idempotency and double-spend boundaries remain in existing financial services. Database security/RLS was not weakened.

External gift-card brands/provider offers and gift-card trading are separate implemented domains. Their purchasing catalogues are **not newly registered as public discovery sources in this change**. Trading is routed to the existing authenticated page with no cash-exchange guarantee. An unsupported brand request is not answered with unrelated WMPC-native cards.

## Executed verification

### Final backend regression

`WMPC_RUN_DB_TESTS=1 NODE_ENV=test node --env-file=.env.local node_modules/vitest/vitest.mjs run <18 suites below> --maxWorkers=1`

**266 passed / 18 files / 0 skipped / exit 0**. Log: `/home/user/gift-final-regression.log`.

Suites: giftCardDiscoveryDb; assistantConversation; assistantRetrieval; assistantKnowledge; assistantKnowledgeDb; assistantReleaseSecurityDb; discoveryIntent; professionalServicesDiscoveryDb; aiProductDiscovery; searchRelevance; searchController; searchModes; giftCardCurrencyConversion; giftCardCodeWalletRedemption; giftCardWalletRedemption; windelsGiftCardTransactionOwnershipRlsDb; giftCardPublicApiHardening; giftCardRedemptionSafety.

The 17 new real-DB cases cover:

- “I want WMPC gift card.” and “Show me all WMPC gift cards.”
- Purchase/digital/gift-voucher/bare-voucher/certificate variants, and where-to-buy phrasing.
- Unsupported external brand does not become WMPC inventory.
- “I want a ₦50,000 gift card.”: exact stored offer only if eligible; otherwise honest configuration/filter result, never currency conversion or invented availability.
- USD currency/5 denomination follow-ups, plus leaving gift-card search for shoes.
- Missing denomination, published explanation/sending documentation, distinct redeem/balance/sell/ambiguous intents.
- “Find products.” clarifies the missing subject; “Show me all available products.” actually browses records.
- Known exact product, laptop/computer and stored synonym, brand, parent category, vendor/store, real CourseProduct and course/courses type discovery in assistant and website services.
- More than 300 higher-popularity candidates cannot bury the exact known product.
- Price bands, out-of-stock physical products and suspended vendors fail closed.
- Public payload shape, source identity, pagination and disabled denomination/product/purchase-region restrictions.

### Real API/browser

No mocked API responses:

- Broad desktop + mobile Chromium regression checkpoint: **12 passed**, `/home/user/gift-browser-verified.log`. Includes conversation, floating assistant, customer login/wallet/cart/checkout navigation, customer sidebar link, vendor catalogue, gift-card store and website search. Cart test closes the actual cart drawer before navigating; it does not wait for a nonexistent cart POST (this cart is client-side persisted).
- Subsequent gift-specific desktop/mobile runs: **4 passed, exit 0**, including real image HTTP 200, USD 5 deep link, sign-in purchase boundary, filtered website results and floating-chat specialized links. `/home/user/gift-browser-final-state.log` records the **final-source-state rerun**, 4 passed / exit 0 after restarting the API with all source changes.
- Deliberately stopped the actual isolated PostgreSQL process: **2 browser outage scenarios passed, exit 0**, each querying ordinary products AND WMPC gift cards. HTTP errors rendered unavailable, not empty catalogue text. `/home/user/gift-outage-browser.log`.
- With PostgreSQL stopped, direct adapter rejection and both direct assistant turns also passed assertions: `grounding.source=retrieval_error`, empty product group and explicit temporarily-unavailable answer. `/home/user/gift-outage-direct.log`.
- Database was restarted with its persistent data after outage verification.

### Static gates

- Backend ESLint: exit 0.
- Frontend ESLint: exit 0, one existing unrelated hook dependency warning in admin SEO intelligence.
- Frontend `npm run typecheck`: **exit 0** after final UI changes; `/home/user/gift-frontend-typecheck-final.log`. An earlier attempt while dev servers consumed RAM was stopped for memory pressure and is NOT counted as a pass.
- Generated public-source synchronization is exercised by assistantKnowledge.test.ts and passes.
- Targeted backend compiler: `WMPC_TSC_HEAP_MB=3100 node scripts/run-typescript.mjs --noEmit --pretty false -p .cache/gift-typecheck.json` reached the V8 heap limit and terminated by **SIGABRT; runner exit 1**. `/home/user/gift-backend-targeted-typecheck.log`. This is NOT a passing typecheck and does not establish absence of TypeScript diagnostics. No compiler checks were disabled and no new successful full backend build is claimed.

## Genuine remaining gaps / release decision

1. **NGN/local non-base pricing configuration:** no audited FX rows locally. An authorized administrator must configure/refresh valid rates and derive/approve the intended denominations through the existing audited workflow. Recheck the ₦50,000 request against the resulting actual configuration; do not reactivate arbitrary legacy values or insert a fake Product.
2. **Backend compilation/build:** needs a sufficiently provisioned runner and final-change diagnostics. Historical Actions billing failure is not new compiler evidence. No staging/production readiness claim.
3. **Scope:** source registry is extensible, but only the canonical native gift-card catalogue is added here. Other specialized provider catalogues, arbitrary-depth category ancestry, external index health/reindexing and website-wide semantic intelligence are not certified by these tests. Exact-name protection is added; generic retrieval is still bounded (300 native candidates, 200 specialized offers, maximum 100-item discovery page), not an unbounded inventory export.
4. No live purchase, redemption, withdrawal or provider settlement was submitted by public chat/browser tests. Financial authorization/ownership/ledger behavior is covered by real isolated DB regression suites, not a production payment certification. Physical mobile devices/WebKit and production load were not certified.
