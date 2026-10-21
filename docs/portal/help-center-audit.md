# Documentation exposure audit and Help Center migration

Date: 2026-10-21. Scope: the public documentation index, its generated catalog, source documents, direct article URLs, static files, and the internal documentation library API.

## Findings and disposition

- The original public catalog contained 131 full rendered documents in nine sections and advertised 11 artifacts. Filtering filenames or removing cards was not sufficient: the catalog itself contained full bodies and was bundled into the frontend.
- Scanned the actual markdown content of every catalog entry (see SHA-256 and content-signal inventory below), including legal and SDK documents. Signal labels are automated content indicators, not a manual security certification or a claim that every SDK reference is confidential.
- All 131 entries and all 11 artifact links are removed from the marketplace help interface. The generated frontend copy and document-rendering pages are deleted. The generator now emits only the repository-local engineering portal. No original source document is deleted.
- Both retired URL families redirect server-side to the public Help Center, including guessed slugs. Unknown help slugs return 404. The new help search reads only hand-authored articles; it does not query the engineering library.
- The documentation library previously required only authentication. Customers and vendors could pass that check. All four read/write endpoints now require a persisted ADMIN, SUPER_ADMIN or CONTROL_ADMIN role and use private, no-store responses.
- Frontend static public files contain branding, images, icons and the service worker, not repository documents. The backend only serves the configured upload directory (development default: backend/uploads), not the repository or engineering portal. No internal documentation was found in that upload directory.
- Necessary engineering materials stay in their existing repository locations; the full portal and the 16-volume seed remain available to the team. The repository was verified private using repository metadata. Repository access is governed by GitHub/repository permissions, not by this website change. Do not publish the engineering portal with a generic static file server.
- Prometheus runbook links now point to their existing repository files instead of retired public website routes. GitHub access follows repository permissions.

## Public guides and implementation evidence

The public content source is frontend/src/lib/helpCenter.ts. It contains 35 articles in seven categories. Article instructions were cross-checked against these screens/components, not inferred from route names alone:

| Area | Evidence and scope limits |
|---|---|
| Accounts | RegisterForm, LoginForm, profile page, Security page and NotificationCenter. Registration does not currently require an email-confirmation step. Profile editing supports name, phone and country; no saved-address manager is promised. |
| Shopping | Products/search pages, cart page, checkout page, OrderList and TrackOrder. The order list does not supply cancellation/dispute controls, so the guide uses Support requests and Returns instead. Guest live tracking is not promised. |
| Payments | Checkout payment choices, WalletBalance, WalletFund and WalletTransactions. No fixed payment availability, settlement deadline, refund window or automatic refund guarantee is asserted. |
| Shipping | Checkout address form and TrackOrder. No universal delivery time or address-update guarantee. |
| Selling | Vendor registration, vendor onboarding checklist and payment form, product tools, bulk upload, CommissionReport and promotions tools. No invented approval process, fee rate or payout schedule. |
| Digital | Digital library download allowance/expiry display, course-detail enrolment page, events My tickets display, bookings upcoming appointments. No unlimited or perpetual access promise. |
| Support | Support request creation and own-request status screen; CustomerCareWorkforce uses labelled AI conversations with human escalation. No fabricated email address, phone number, response-time guarantee or reply-thread functionality. |

The public help category uses neutral balance/transaction card wording to preserve the existing guest-wallet-promotion rule. The balance article itself explains the real signed-in wallet tools.

## Complete public article inventory

| Category | Article | Public route |
|---|---|---|
| Getting started | Creating your WMPC account | /help/creating-your-wmpc-account |
| Getting started | Signing in and managing your profile | /help/signing-in-and-managing-your-profile |
| Getting started | Understanding the marketplace | /help/understanding-the-marketplace |
| Getting started | Managing account security and notifications | /help/managing-account-security-and-notifications |
| Shopping on WMPC | Finding products and browsing categories | /help/finding-products-and-browsing-categories |
| Shopping on WMPC | Comparing products and vendors | /help/comparing-products-and-vendors |
| Shopping on WMPC | Understanding product prices and availability | /help/understanding-product-prices-and-availability |
| Shopping on WMPC | Adding products to your cart | /help/adding-products-to-your-cart |
| Shopping on WMPC | Placing and tracking orders | /help/placing-and-tracking-orders |
| Shopping on WMPC | Cancelling orders and understanding return eligibility | /help/cancelling-orders-and-return-eligibility |
| Payments and refunds | Available payment methods | /help/available-payment-methods |
| Payments and refunds | Understanding your balance and transactions | /help/understanding-your-balance-and-transactions |
| Payments and refunds | Payment confirmation and failed payments | /help/payment-confirmation-and-failed-payments |
| Payments and refunds | Refunds, disputes and payment support | /help/refunds-disputes-and-payment-support |
| Payments and refunds | Gift cards, where supported | /help/gift-cards-where-supported |
| Shipping and delivery | Entering and checking your delivery address | /help/adding-and-managing-delivery-addresses |
| Shipping and delivery | Understanding shipping options and delivery estimates | /help/understanding-shipping-options-and-delivery-estimates |
| Shipping and delivery | Tracking orders | /help/tracking-orders |
| Shipping and delivery | Reporting missing, delayed or damaged deliveries | /help/reporting-missing-delayed-or-damaged-deliveries |
| Selling on WMPC | Opening a vendor store | /help/opening-a-vendor-store |
| Selling on WMPC | Completing your vendor onboarding checklist | /help/completing-vendor-verification |
| Selling on WMPC | Adding and managing product listings | /help/adding-and-managing-product-listings |
| Selling on WMPC | Managing orders and customer enquiries | /help/managing-orders-and-customer-enquiries |
| Selling on WMPC | Vendor commissions, payouts and settlement | /help/vendor-commissions-payouts-and-settlement |
| Selling on WMPC | Managing store settings and promotions | /help/managing-store-settings-and-promotions |
| Digital products and services | Purchasing digital products | /help/purchasing-digital-products |
| Digital products and services | Accessing purchased downloads | /help/accessing-purchased-downloads |
| Digital products and services | Booking services and appointments | /help/booking-services-and-appointments |
| Digital products and services | Accessing courses, tickets and events | /help/accessing-courses-tickets-and-events |
| Digital products and services | Resolving access or delivery problems | /help/resolving-access-or-delivery-problems |
| Account, safety and support | Updating account information | /help/updating-account-information |
| Account, safety and support | Password recovery and account security | /help/password-recovery-and-account-security |
| Account, safety and support | Reporting suspicious listings or vendors | /help/reporting-suspicious-listings-or-vendors |
| Account, safety and support | Opening a support request | /help/opening-a-support-request |
| Account, safety and support | Frequently asked questions | /help/frequently-asked-questions |

## Complete removed-publication inventory

| Section | Entries preserved internally |
|---|---|
| Platform & Engineering | 41 |
| Commerce, Channels & Payments | 12 |
| Progress, Audits & Reports | 9 |
| Specifications (Parts I–XXII) | 22 |
| API & Integration Documentation | 4 |
| SDKs | 10 |
| Operations & Evidence | 29 |
| Security | 3 |
| Legal, Privacy & Compliance | 1 |

Every entry below is no longer published by the frontend. The source remains at its original repository path. Hashes identify content inspected at this audit; existing historical record references may be updated as needed.

| Source | Title | Content signals | SHA-256 |
|---|---|---|---|
| AI_WORKFORCE_AUDIT.md | WMPC Native AI Workforce — Phase 1 Audit & Gap Report | build/development, operations/deployment, security/configuration, technical interface | edad99af4d5d2d6e2a57675f7262545d27983c75484a2bdac049b6fde72cee08 |
| AI_WORKFORCE_CHANGES.md | WMPC Native AI Workforce — Implementation Record | build/development, operations/deployment, security/configuration, technical interface | 56a0f24b6b554e72b31ac69546536679de597849f68006ed341829416253ba64 |
| AI_WORKFORCE_STAGING_REPORT.md | AI Workforce — Staging Verification Report | build/development, security/configuration | 250cb7604fccbc1628aaf140adc7077f4377c918f449f6fcf9fc0b74cfb747e6 |
| API_INTEGRATION_MAP.md | WMPC — Complete API Integration Map | build/development, operations/deployment, security/configuration, technical interface | 5c57f4502604b061a9271655adf27424780ac7eb2946b626d0aa8f2d68fbc650 |
| ARCH_DECISION_LOG.md | WMPC — Architecture Decision Log | build/development, operations/deployment, security/configuration, technical interface | a36cfac514724489cb14d589fde65da16349fbe2e71092838be22330556bce8b |
| ARCHITECTURE.md | WINDELS Marketplace Community — Architecture (2026-08-11) | build/development, operations/deployment, security/configuration, technical interface | c274f3b7968e159c0403cbc1beb37ee0a9bdeae112ea4ee4410269eae9ce8825 |
| AUCTIONS.md | WMPC — Product Bidding & Highest-Bidder-Win Auctions (Session 37) | build/development, operations/deployment, security/configuration, technical interface | 57e6803441f64c9b2211c5044745e04099dfa298dfbdb27dfc2bfb7304cb6af9 |
| CHANNEL_ACTIVATION_GUIDE.md | Activating WhatsApp + Telegram on a WMPC Server | security/configuration, technical interface | 45006cc9a34449ca81caa50f4e7084aae5d7064c652bdbd3969c3b879d80026b |
| CLAUDE (1).md | CLAUDE.md — WINDELS MarketPlace Community | build/development, operations/deployment, security/configuration, technical interface | ce12b0f756bad977b4bc0c4b44ac4287f597a96733259294f22473ddee7099f1 |
| COMPLIANCE_READINESS.md | WINDELS Compliance Readiness | build/development, operations/deployment, security/configuration | da41626b072a8a55673f204bbf2ea5c9c778bb321cdd4193974a979c8e4a66b8 |
| DELIVERY_FRAMEWORK.md | WMPC — Enterprise Delivery Framework | build/development, operations/deployment, security/configuration, technical interface | 642fdaf98425e0def4776abdaa72669301ecd0d46d1217fe0c7c29faceaec348 |
| docs/auctions/01-architecture-and-reuse-map.md | 01 — Architecture and reuse map | security/configuration, technical interface | d6dde4b53ef8ed998a1aedf40f67fed76ac2965a43001c670540ecf4215a8ad4 |
| docs/auctions/02-data-model-and-migrations.md | 02 — Data model and migrations | build/development, operations/deployment, security/configuration, technical interface | 5d3248276b0637712202b6a37230e316d6ebfecf0719914995d7113c049c0466 |
| docs/auctions/03-api-reference.md | 03 — API reference | technical interface | ba526815a98623f94879e195d25fc9503794e1a27cf8959964762bcbb2451c1a |
| docs/auctions/04-state-machine.md | 04 — Auction state machine | build/development, technical interface | faf1cbc16b9bcd58ea9726ffa8db3b7b98013b9b3155b1fbb556a413a10aee0a |
| docs/auctions/05-concurrency-and-bid-integrity.md | 05 — Concurrency and bid integrity | build/development, technical interface | 0ed4fd12a57f168a69ef02deb2f81d6d0eb7a2dffc80068ea13ad57ff0de5486 |
| docs/auctions/06-payment-orders-and-ledger.md | 06 — Payment, orders and ledger | operations/deployment, technical interface | 5c486bf5ffccd9b1dfeafffc56b6ac4cb96d12959ac6265723e184a8f49fe862 |
| docs/auctions/07-fraud-and-safety-controls.md | 07 — Fraud and safety controls | operations/deployment | e266043aaccec9081da179fb6ed23f5307b6ccc72de8d56953d023a5f70b23e7 |
| docs/auctions/08-frontend-integration.md | 08 — Frontend integration | technical interface | 491c053de96f832226930ac25e52df48d34e06551fdc1af084f2daa4e6e55dc7 |
| docs/auctions/09-test-plan.md | 09 — Test plan and coverage matrix | build/development, operations/deployment, technical interface | 0d288c26e397e8fa12b50e76201bdcb1cd32b0972aba8b69b26a264d1bd276b2 |
| docs/auctions/10-operations-runbook.md | 10 — Operations runbook, rollout and limits | build/development, operations/deployment, security/configuration, technical interface | 89e6ae14d8a21be5b710ac424a869e8c8d401dc0f7d95e7d08d7cddd38171aa1 |
| docs/auctions/README.md | Auction module — developer deliverables | build/development, operations/deployment, technical interface | 32ecff26476b24da44d093161158661805e5acb721f67737dd7b32d618dc538a |
| docs/CAPABILITY_MATRIX.md | WMPC capability and status matrix | operations/deployment, technical interface | e324b911e83efa3644c6a74f3dc847ef4ffa2d945e9484fab6e937bacf8730cf |
| docs/dashboard-audit-report.md | Dashboard audit — findings, fixes and evidence | build/development, security/configuration, technical interface | 4b4fd23df46f00528499b60f4953e0609a963e466ca7f815f280503674f07a99 |
| docs/external-gift-card-payment-api.md | WMPC Gift Card — External Merchant Payment API | security/configuration, technical interface | c1cf8d449be829db690176e6136297953bf57339367783cd5bdae012179efb07 |
| docs/ROADMAP.md | WMPC roadmap | build/development, operations/deployment, security/configuration | 74de856ee7fd045235c3d142670603e1a6f91d8c390f26618f2a1241097b4fd9 |
| docs/vendor-affiliate-commission-controls.md | Vendor-controlled affiliate commissions | operations/deployment, technical interface | 13c1db1736331318f582eabab7f98052fc477846d87664a38deec370d95ac717 |
| docs/WMPC_AI_AGENT_VALIDATION_REPORT.md | WMPC AI Agent — Validation Report | build/development, technical interface | 4068ca4926b11bccae8b0bc024a35278790a1f84f47f3cc12ad3e2b249c84d93 |
| docs/WMPC_NATIVE_AI_AGENT.md | WMPC Native AI Agent | build/development, technical interface | f262fb968ec31a532750e2ba8b482a75a022143601c7352459fc3e37416323e4 |
| docs/WMPC_NATIVE_AI_WORKFORCE_UPDATE.md | WMPC Native AI Workforce — Repository-Fit Update | build/development, operations/deployment, security/configuration, technical interface | e243a9184bd9a87139a17ffdab352bcfe00610ee9147f1eda32f1c74dc651b96 |
| docs/WMPC_NEWSLETTER_BUILDER.md | WMPC Newsletter Email Builder | build/development, technical interface | c087521ade0d83b0df0390b0e03a0c52765e97c56f40674eadcc935f2b5ac818 |
| docs/WMPC_SITE_INSTALLATION_REPORT.md | WINDELS Site, SEO, Native Agent and Media Installation | build/development, technical interface | ddf7205eea4cccb47858968355608dc8c0f25080590a3b2dfa9d2f7e54f9f94f |
| ENGINEERING_STANDARDS.md | WMPC — Engineering Standards | build/development, operations/deployment, security/configuration, technical interface | 3c393f5e629340306a4743b3645819e127d69981026f6ed7a5c345661c3e1480 |
| GAP_ANALYSIS.md | WMPC Gap Analysis — 2026-08-11 | build/development, operations/deployment, security/configuration, technical interface | 764657ad2cab335f75f210f7e7f697ed2a9a02045d1c3b69525e8cf4454d4677 |
| GIFT_CARD_TRADING.md | WMPC — Third-Party Gift Card Trading, Redemption & Payout | build/development, operations/deployment, security/configuration, technical interface | 0526d4a85accc2cb7a9fbb59baeaeaf0f70a85075487e53f96ee32708c003880 |
| MARKETPLACE_APPLAUSE.md | Marketplace Applause — Live Clap-to-Engage | operations/deployment, technical interface | 605366a0bd7445c447ad9ae2f191f07b5547dc6bc2f38c482a9ad83a73bf3169 |
| PRODUCTION_READINESS_STATUS.md | WINDELS Production Readiness Status | build/development, operations/deployment, security/configuration, technical interface | 2d0d99b930414a9af1f792573d0901a73059b3aca0aa092aaaf3ce76e9034f3e |
| PRODUCTION_READINESS.md | WMPC Production Readiness — 2026-08-11 | build/development, operations/deployment, security/configuration, technical interface | dc4a77d467f6d4bf84fa7007ad082ea486946c114a8c6210e931cf4a1362951d |
| README.md | WINDELS MarketPlace Community (WMPC) | build/development, operations/deployment, security/configuration, technical interface | e393757d01c2b7b7e6324e11e0d2f9f9694649306ee40e97cb222e5b1e4faa95 |
| SEO_AEO_GEO_IMPLEMENTATION.md | Unified SEO + AEO + GEO System — Implementation Report | build/development, operations/deployment, security/configuration, technical interface | adcb9b4034240ae5a56cba340535d25a42ac734f64478580437f5960f5d918ea |
| SUPER_ADMIN_CONFIGURATION.md | Super Admin Configuration | build/development, security/configuration, technical interface | ac0c31189db18c97189c2ee0c2cacc9e528a633eb31bc41a49720a6fcff4d98d |
| B2B_HOMEPAGE.md | WMPC Global B2B Marketplace | build/development, technical interface | 9259ae7b6779fd0f439cd174781c1a3a89dff2bbc63109215dbc77fddeb2ea3c |
| CHRISTMAS_HOMEPAGE.md | WMPC Merry Christmas Seasonal Homepage Variant (HOMEPAGE 6) | build/development, operations/deployment, security/configuration, technical interface | 15c62354298a6b374b136bd0842e7ce61ae226cdd1a61d31fbf8b38912b12c4b |
| COMMERCE_HOMEPAGE.md | WMPC Marketplace Commerce Homepage Variant (HOMEPAGE 3) | build/development, operations/deployment, technical interface | 40f532510685662915865aed0003046a611ee455fc5490fb658584be3b00d5aa |
| ENTERPRISE_HOMEPAGE.md | WMPC Enterprise Marketplace Homepage Variant (HOMEPAGE 2) | build/development, operations/deployment, technical interface | 6e871bf179c80fe3c3cd0c9e937203ca9586e8dfb813fbf9c457f979b1edfe8f |
| EXTERNAL_GIFT_CARD_MARKETPLACE.md | WMPC — External Gift Card Marketplace Integration | build/development, operations/deployment, security/configuration, technical interface | 39e68095e706f1c53b89230abee831bc554d9e68faeae0a768c39a4519ace096 |
| GIFT_CARD_PLATFORM_AUDIT.md | Gift Card Platform — Completeness Audit (Part XXII, Steps 281–290) | build/development, operations/deployment, security/configuration, technical interface | 2af999a8278de6b7e0de3e58ccc39f7c2362fff97a47d282579228866e0217a9 |
| MARKETPLACE_HOMEPAGE.md | WMPC Premium Marketplace Homepage Variant | build/development, technical interface | d88703fe25c04ba298c4b0bf6810ef3c0dc65a6e4de9d533471b9cf6a3e2a870 |
| MOBILE_APP.md | WMPC Official Mobile Application (Session 36) | build/development, security/configuration, technical interface | 6a4046f69fb4f62ad669e5b5a2acd48234cbb0b22ef75840ee7a20a05a9fee98 |
| NIGERIAN_SERVICES.md | WMPC Nigerian Services | build/development, operations/deployment, security/configuration, technical interface | 2d2a029ddab9a59910a6403cbd2afcde83b72250d4e42a0c5c429d2d3254c052 |
| SMM_PANEL.md | WMPC SMM Panel | operations/deployment, security/configuration, technical interface | bb265a0134b8e32dedd861f5c530acdf290a56c40a5b194b32bb8458d930311e |
| STORE_BUILDER.md | WINDELS Visual Store & Page Builder | build/development, operations/deployment, security/configuration, technical interface | db944ccd3f1eed2380a0dd4c3c3f904927a58f661dcc450f007b2b9651d69fcb |
| TELEGRAM_COMMERCE.md | WMPC Telegram Commerce Channel (Session 35) | build/development, operations/deployment, security/configuration, technical interface | 2d07ef72ec3b0b47bc64a8eae6a5ae648545100f21f0f1fa6f86d55b93c07987 |
| COMPLETED_MODULES.md | WMPC P3 Unfinished Modules — Completed One By One | build/development, operations/deployment, security/configuration, technical interface | 7d09310b66c6d93629870f0288b75f696d8d15b76ee4451fcd8eb0968e00e9c7 |
| FEATURE_CONTROL_SYSTEM.md | WMPC Platform Feature Control System — Evidence & Seam Map | build/development, operations/deployment | c8639dee2a7405408e4356660eba933ec4ad7d1d72695bda55934c1d752ff0fa |
| PRODUCT_TYPE_ENGINE_AUDIT.md | WMPC — PRODUCT COMMERCE TYPE ENGINE UPDATE: AUDIT → MAP → CLASSIFY | build/development, operations/deployment, technical interface | 5c37b03e197f29e89abeef8103222e88d622e8b2c7285c38421bc3a78e4254fd |
| SESSION_34_AUDIT.md | SESSION34AUDIT.md — Unfinished-Module Completion Pass | build/development, operations/deployment, security/configuration, technical interface | 694d225c28f0d65a4e47552f5e59e0a5128578b8b1de9ada9445d3aa1e753ba9 |
| SESSION_35_AUDIT.md | SESSION35AUDIT.md — DB-Gated Suite Completion & Full FORCE-RLS Verification | build/development, operations/deployment, security/configuration, technical interface | 9c7c6977de864f0131965d87975880373068f66c813ec96dba86d442d7505fbf |
| SESSION_TRACKER.md | WMPC — Session Tracker | build/development, operations/deployment, security/configuration, technical interface | 6b73c748eac41a8155e1209fc38dba5fd75ee72c43f2dc5d1f133cb9dca824fb |
| SPEC_V31_V46_COVERAGE_AUDIT.md | Spec Coverage Audit — Parts IX–XXII (Steps 129–290) | build/development, operations/deployment, security/configuration, technical interface | 5124f8371ba373e1a26ec1f1d350cf04b521ac7670d3d56936493ae5aee16288 |
| STAMPS_BATCH.md | Batch Service Stamp (2026-08-11) | operations/deployment, technical interface | 6ed0c898b98f8eb410af7d4bfc5c118a0f2956f8fddc26a984ba84d26b4c413a |
| TEST_REPORT.md | WMPC Test Report — 2026-08-11 | build/development, operations/deployment, security/configuration, technical interface | 9f8560179c118db1a622e30f41e7d0f9ad41961299e3c058330763c77b22be1b |
| docs/part-xvi-xvii-specification.md | WINDELS Marketplace Community | build/development, operations/deployment, security/configuration | 44914a2c4c000e26ef8ebe20e8a02d578fcca4e08c7b1a74df8b79a0b09829bb |
| docs/part-xvi-xxi-coverage.md | Parts XVI & XXI — Proper Implementation Coverage (Session 42, 2026-08-15) | build/development, operations/deployment, technical interface | 67de97fa6e5f1845927b0b37c471aab13e700f52f1ddcaa0b31aa8c0fcb32cc6 |
| docs/part-xvi/step-191-ai-commerce-assistant.md | Step 191: AI Commerce Assistant | build/development, technical interface | 58666837baf99f390cb5b9e3dcaeed5256cf6fa67fefdfc1d1d9c86dccc4a771 |
| docs/part-xvi/step-192-advanced-product-discovery.md | Step 192: Advanced Product Discovery | build/development, technical interface | a5dd73281c08cf2f601aeabbe07c04e424fa328cbc474aacc93c840a1bc0058f |
| docs/part-xvi/step-193-dynamic-pricing-promotions.md | Step 193: Dynamic Pricing & Promotions Engine | build/development, technical interface | 307bbe44fbf7be79158b10919b84f2a81acbbf0fc522e493258a8e795d9a5cf6 |
| docs/part-xvi/step-194-loyalty-rewards-engine.md | Step 194: Loyalty & Rewards Engine | build/development | 69f8a3c2d75000db7a621f9345bf8ac02c3242da087a27e2fef072b36b40bc6b |
| docs/part-xvi/step-195-affiliate-referral-commerce.md | Step 195: Affiliate & Referral Commerce | build/development | 48d84d5cdd7b49c0f17290f86460b2c8f3ab981597ed2a94541d89168138fa56 |
| docs/part-xvi/step-196-vendor-growth-intelligence.md | Step 196: Vendor Growth & Intelligence | build/development | 238161477335b0e7c66b80f7b89af9499e4ef628162ad7b9d7e6e5002e68c776 |
| docs/part-xvi/step-197-commerce-automation-engine.md | Step 197: Commerce Automation Engine | build/development | fcfaac5fe80347decedc1494c46e6794b3dfded2976285288843d3e93cf61e92 |
| docs/part-xvi/step-198-subscription-recurring-commerce.md | Step 198: Subscription & Recurring Commerce | build/development | e4f5e5ed1e8b191583105f891697a622cca561bf33fba17185880853f6b2391e |
| docs/part-xvi/step-199-gift-card-digital-goods-expansion.md | Step 199: External Gift Card & Digital Goods Expansion | build/development | cd5b76c28bdbf8bbe13f3e0fdbee758feee04343faa1e83b4de382bc00349c7f |
| docs/part-xvi/step-200-omnichannel-commerce.md | Step 200: Omnichannel Commerce | build/development, technical interface | c38f08a94855f425f0e5c84ff7d4b922aca79e1879d59f0daa5473a5543a8eca |
| docs/part-xxi/step-271-wmpc-public-api-platform.md | Step 271: WMPC Public API Platform | build/development, security/configuration, technical interface | 5efa86307692a8573ea36d7491109cef4f36bcf213892132d26d9438874c48de |
| docs/part-xxi/step-272-developer-portal-app-marketplace.md | Step 272: Developer Portal & App Marketplace | build/development, security/configuration, technical interface | ba52efdc686e5159b07e656f00d340cebe03d3779ba6658cb1241babaaa5d5af |
| docs/part-xxi/step-273-webhooks-event-platform.md | Step 273: Webhook & Event Platform | build/development, security/configuration, technical interface | 19c3c0749d81c04b3e0afd56ce079e16831e2e405d73af522f0ad3f086c35323 |
| docs/part-xxi/step-274-third-party-integration-hub.md | Step 274: Third-Party Integration Hub | build/development, security/configuration | a2ab79256b7cfa51670df6c13ffec1d58fc4ac439d545a524ee28a8e4036310e |
| docs/part-xxi/step-275-multi-tenant-enterprise-commerce.md | Step 275: Multi-Tenant Enterprise Commerce | build/development, technical interface | a2b6e1738d5611a784d40470f05e9e0313a553467ce2b39d37c872bada402054 |
| docs/part-xxi/step-276-ai-commerce-agent-ecosystem.md | Step 276: AI Commerce Agent Ecosystem | build/development, technical interface | 368c0bf2285116cef47eeefa9a8182075f2367b3a208a0e9c7ad728d5cb899c4 |
| docs/part-xxi/step-277-global-commerce-multi-currency.md | Step 277: Global Commerce & Multi-Currency | build/development | a8d632915c2f77938131ff52c7daf66772941f2235b642ae7b6128ba5ddc7559 |
| docs/part-xxi/step-278-advanced-fraud-risk-trust-engine.md | Step 278: Advanced Fraud, Risk & Trust Engine | build/development | 71ad24227577b0786d6d1834ffa4e8c6e68b3bc82e52a17fd9662ce4dc283450 |
| docs/part-xxi/step-279-commerce-data-business-intelligence.md | Step 279: Commerce Data & Business Intelligence | build/development | 91a8ec2b47a12c20a1cd838c6a87682aa20f7ccb45397db9021933b34c101d79 |
| docs/part-xxi/step-280-commerce-platform-certification-disaster-recovery.md | Step 280: Commerce Platform Certification & Disaster Recovery | build/development, operations/deployment | 872f3a5fb9ee05c3728eeeec9c25b2fc40325b5c314fd43f867a787167878cd2 |
| backend/docs/event-catalog.md | Enterprise Event Catalog | build/development, technical interface | 1712b0452e0296c11500e309fbd061c05f61aae8ce5bdde2152bdbdd779b8dff |
| backend/docs/graphql/README.md | WMPC GraphQL Schema (STEP 201 / STEP 222) | build/development, technical interface | 390965ac760d72b51c3e6ff30cee272ffa68717a905938a1915becd3abbeab4e |
| backend/docs/WINDELS_INTEGRATION.md | WMPC WINDELS AI OS Integration Gateway (Session 34) | build/development, operations/deployment, security/configuration, technical interface | 84344b366b5ba658cbf43f066eb9f83bd264660e7107eb33fd9ae0fbd50add00 |
| backend/docs/WINDELS_STAGE2_REPORT.md | WINDELS AI OS Integration — Stage 2 Final Report (WMPC Side) | build/development, operations/deployment, security/configuration, technical interface | 2d943904a8e3b37b93660a8b712bc748a6474192352dbdf5f49f959f3aec8a46 |
| sdk/dotnet/GENERATED.md | WMPC SDK — .NET (C) | build/development, security/configuration, technical interface | 1c059b282c99d3d1c4b3c2bda4bbb1dc05088aaa8d928993aabf84a1a5d7b671 |
| sdk/dotnet/README.md | WMPC .NET SDK | build/development, security/configuration, technical interface | ab4f53b51ec12c62227c603e03b8e90cca3643b365694b72e9d9060116279359 |
| sdk/java/GENERATED.md | WMPC SDK — Java | build/development, security/configuration, technical interface | d1b884e127f6823dcc703c8eaa30d7a8bc9b769e256b5facb530392c0e42370d |
| sdk/java/README.md | WMPC Java SDK | build/development, technical interface | 056dd0580005ce7337ee62352536cbe7ef7a89a1e468c87a933957c6b7b2e4bf |
| sdk/php/GENERATED.md | WMPC SDK — PHP | build/development, security/configuration, technical interface | 2c999d79fa523781e2220e6573ea93e9bfa2950e83162bd4242e5b4e3638cc03 |
| sdk/php/README.md | WMPC PHP SDK | technical interface | 4e7fe325b8fc2ef16c71c7b3c276d5a1868e51977020e9d44ad66317eefedccc |
| sdk/python/GENERATED.md | WMPC SDK — Python | build/development, security/configuration, technical interface | e87bfe3be940cd75f8b640bcba3c04661778fd48143b2386e5b7f128a15ce752 |
| sdk/python/README.md | WMPC Python SDK | security/configuration, technical interface | f25509fbbfe37d611e1d851919f0cddecbeff151312f2bf54ec824e67b53936e |
| sdk/typescript/GENERATED.md | WMPC SDK — TypeScript | build/development, security/configuration, technical interface | a07ff091699437724129bbbf24f9d0dc9105586700ca81f0df8b734920560ed8 |
| sdk/typescript/README.md | WMPC TypeScript SDK | security/configuration, technical interface | 58ff31aaf473a4989d5f5a6848bf639c952f6209e38a58f582bb76dd2889b749 |
| docs/ops/accessibility-runbook.md | Accessibility runbook | build/development, operations/deployment | cc2744564f4530002c37b17fae42671a557ce9d46f4cdb909f597eebf322f470 |
| docs/ops/browser-e2e-runbook.md | Browser E2E runbook | build/development, operations/deployment, security/configuration | b526c7970015ea648bf958a00d73111b162892f2bb57349d2190d13f0f110cd9 |
| docs/ops/ci-cd-runbook.md | CI/CD operations runbook | build/development, operations/deployment, security/configuration | ec43e25aaad4977973a3a245f0b82d7362e2b1a22f3556c24b83c9bd6c4fc580 |
| docs/ops/dashboard-audit-2026-10-19.md | Dashboard Audit — 2026-10-19 | build/development, operations/deployment, security/configuration, technical interface | 69ffb2635c5fdf4f81e5688ff73fc562f6a6076b19c274729808a71babfa2973 |
| docs/ops/disaster-recovery-runbook.md | Disaster recovery runbook | operations/deployment, security/configuration, technical interface | 766867d5c2e7201e0f496d5075ec339f437c4faf6c85df059340f488abf07dab |
| docs/ops/documentation-governance-runbook.md | Documentation governance runbook | build/development, operations/deployment, technical interface | f997aa0a8e45eeb9b9da67a9adc36d2e43f21576c2d7097b3ce7191a28f10594 |
| docs/ops/dr-drill-transcript-2026-08-13.md | WMPC DR Restore Drill Transcript — 2026-08-14T21:53:24.352Z | technical interface | a8b76953d89d37b5beb1bd35c4a6c493f548bbf051058766ae4b28ffaef25c39 |
| docs/ops/dr-drill-transcript-2026-08-19.md | WMPC DR Restore Drill Transcript — 2026-08-19T20:45:24.216Z | technical interface | d64f0c6f729c2f94d67446de72cedb6c6493aa9484461023a3f2e0e810260dfc |
| docs/ops/dr-full-catalog-drill-2026-08-14.md | Full-catalog DR restore drill — 667/667 tables | operations/deployment, security/configuration, technical interface | ef4817e770fd63cf3a60d123f76caf5b6b08360ade58b7a2f065c33400c8fc3b |
| docs/ops/embedded-pg-evidence-2026-08-12.md | WMPC Embedded PostgreSQL Evidence — 2026-08-12 | build/development, operations/deployment, security/configuration, technical interface | 46589e726b114399a35c0ac197323672979cf55e77d7f3f580f610916be9395f |
| docs/ops/embedded-pg-evidence-2026-08-13.md | WMPC Embedded PostgreSQL Evidence — 2026-08-13 (unfinished-modules execution) | build/development, operations/deployment, security/configuration, technical interface | 7427f0a2614c3aeaebb5dd4ea24b59442618489d7a8c07ad89c37365567c1510 |
| docs/ops/embedded-pg-evidence-2026-08-16.md | Embedded-PostgreSQL Evidence — Parts XVI/XXI + full suite under FORCE (2026-08-16) | build/development, operations/deployment, security/configuration, technical interface | 8b14ca3f649b82895216875b81e27c059a624ff33e5260838a06461df3108ef9 |
| docs/ops/embedded-pg-evidence-2026-08-19.md | Embedded PostgreSQL evidence — 2026-08-19 | build/development, operations/deployment, security/configuration, technical interface | 335fb33813c51e878782d297f365daf32d60132e521c38fdc0bcce18ef2c0fe5 |
| docs/ops/FINAL_PRODUCTION_COMPLETION_DIRECTIVE.md | FINAL PRODUCTION COMPLETION DIRECTIVE — WINDELS MARKETPLACE COMMUNITY | build/development, operations/deployment, security/configuration, technical interface | 4a4d20709482dad58c7888ef49bd717d825c8124a25625021f96dc3e5abb8669 |
| docs/ops/force-rls-cutover-evidence-2026-08-14.md | FORCE RLS Cutover — Phases 5b + 6 Executed (in-sandbox evidence) | build/development, operations/deployment, security/configuration, technical interface | 1eb6a4d60edcf7d706b31b77b9a0d59f29dea5da0eaddeb7137eef24338ea16a |
| docs/ops/force-rls-cutover-plan.md | FORCE RLS Cutover Plan — withTenantContext Adoption Rollout | build/development, operations/deployment, security/configuration, technical interface | a650d6b7827546a3370b4cf89c00bd0e2e148b5e1758457cd1e7b6d597056ae5 |
| docs/ops/infrastructure-verification-2026-08-19.md | Infrastructure verification — 2026-08-19 (session 2) | build/development, operations/deployment | ad87ed6c231ea8d2bd5282462cddc410bd174dc807f1786bbacdbba484427bcc |
| docs/ops/marketplace-refresh-2026-10-17.md | Global marketplace refresh — 17 October 2026 | build/development, operations/deployment, security/configuration, technical interface | 9acda963d318221c5ff6a7b4032ccda1e79690bb6dbf339a1f66cdf24761e0a1 |
| docs/ops/nigerian-service-capability-runbook.md | Nigerian-service capability routing runbook | build/development, operations/deployment, security/configuration, technical interface | f926b2a694069ba465bbf5a5ed6b5cea9f2f39d883089d09027e5682ab9bfd9e |
| docs/ops/observability-runbook.md | WMPC Production Observability Runbook | operations/deployment, security/configuration, technical interface | 7489ae14d50f35cbf85ef60d04b905511aa25b691acfddb1627223f09a767c14 |
| docs/ops/observability-validation-2026-08-19.md | WMPC Observability Module Validation — 2026-08-19 | build/development, operations/deployment, security/configuration, technical interface | eabe341478f76ff892fb313006f60767ff1a687028cda67ab8115b6451dd1fd4 |
| docs/ops/operations-dashboard-runbook.md | Operations dashboard runbook | operations/deployment, technical interface | fbffa2f241bb3f92e35f41471bb4cd938411fd1de407a1fdbb080a74067043c9 |
| docs/ops/production-readiness-status-2026-09-27.md | WMPC production-readiness status — 2026-09-27 | build/development, operations/deployment, security/configuration, technical interface | 57073d33c88faaf679a255a5d950dd6df327cbbfbff7c768ec6a699c1c69e066 |
| docs/ops/provider-certification-runbook.md | Provider certification runbook | build/development, operations/deployment, security/configuration, technical interface | 9a0c59872b2b1e9024f8e001ddb884d23c4a6184a4c65b7115354fb921e7820c |
| docs/ops/search-measurement-runbook.md | Search measurement runbook | operations/deployment, security/configuration, technical interface | b72a2ac152b8fdd4b5f4dc155ad6e03d72988f09374003af30e2b77233c86d30 |
| docs/ops/staging-runbook.md | Hosted staging environment runbook | operations/deployment, security/configuration, technical interface | 9b4cd19845dd4983b6c69637e7677c4e1dfa3ebf1b2bb4c5cb359cc60461924b |
| docs/ops/support-incident-runbook.md | Support and incident workflow runbook | operations/deployment, technical interface | ca7f1a5ba569a9896ec2736e8ba88b7bcfac0af650617ff4e6d9434753c9b8cd |
| docs/ops/vendor-onboarding-runbook.md | Vendor golden-path onboarding | technical interface | e79db0e50435149647d328db25ea9dcbd1cb620eb3d64a14e6c087c027179e1e |
| docs/ops/worker-queue-runbook.md | Worker and queue operations runbook | operations/deployment, technical interface | cc983fe6d14c0a1ef2e65c4a2c8032698d304ba145ece6301365263a00ce0929 |
| docs/security/hardening-runbook.md | Security hardening runbook | build/development, operations/deployment, security/configuration | 7f043019ec4cdadbddd28041d5bfe062671b9e1f0a9a9086b21c4d35260f8735 |
| docs/security/log-hygiene-runbook.md | Log Hygiene & Delivery Honesty Runbook | build/development, operations/deployment, security/configuration, technical interface | 4f10af2ccedb797167aa5af60d98ed5acb92740bd5ad0455938e651245beec0e |
| docs/security/threat-model.md | WMPC — Threat Model (STRIDE + Attack Trees) | build/development, security/configuration, technical interface | 7fb13a1be80245606e065ef93b3ccee1692af791bd14b26e847c6f08cdd0b420 |
| docs/legal/data-subject-rights-runbook.md | Data Subject Rights Runbook | build/development, operations/deployment, security/configuration, technical interface | 599f6c381b8ba6ef34e0fecf061b93e3c5b7e61a5fc8cc1f85baea9f1a087dae |

## Artifact links removed from public help

| Artifact | Preserved path |
|---|---|
| OpenAPI 3.1 (REST surface) | backend/docs/windels-platform.openapi.yaml |
| GraphQL schema (SDL) | backend/docs/windels-platform.graphql |
| AsyncAPI 3.0 (events) | backend/docs/asyncapi.yaml |
| Event catalog | backend/docs/event-catalog.md |
| ER / C4 / DDD / sequence diagrams | backend/docs/diagrams/ |
| SBOM (CycloneDX 1.5) | backend/docs/sbom/wmpc-sbom.json |
| Threat model / STRIDE | docs/security/threat-model.md |
| Design tokens (W3C) | frontend/tokens/design-tokens.json |
| IaC (Docker / Terraform / Helm) | infra/ |
| CI/CD pipeline | .github/workflows/ci.yml |
| SDKs (5 languages) | sdk/ |

## Verification scope

- Real seeded customer/vendor/super-admin identities: internal volumes returned 403 / 403 / 200; logged-out returned 401. Admin success in this sandbox returned an empty library, so non-empty content access is additionally covered with test fixtures.
- Behavioral API regression tests exercise the real router and requireRoles guard, with mocked identity/document storage: guests, customers, vendors and delivery users cannot read or write, even with an administrative token claim. All three authorized administrative roles retain read/write access.
- Browser checks cover search, category-plus-query intersection, empty state, clearing search, opening articles, category breadcrumbs, and the capitalized legacy URL. Help controls and article grids checked at 390, 768 and 1440 pixels. The shared site header has existing horizontal overflow at 390 pixels; the new help sections themselves fit. No unrelated header redesign was performed.
- Test/build results and sandbox limitations are reported in the completion response. Full backend TypeScript checks exceed available sandbox memory; this must not be represented as a successful backend typecheck.
- This change removes website publication; it cannot revoke downloads or cached copies already obtained before deployment. Invalidate prior CDN caches when deploying and replace the previous frontend build rather than overlaying its old public chunks.

## Final validation results

| Check | Result |
|---|---|
| Frontend unit/component suites | 93 files, 722 tests passed |
| Backend offline suites | 234 files, 2,943 tests passed; 74 environment-gated files skipped |
| Help Center browser tests | 6 passed against development and the fresh production standalone server |
| Live personas | Guest, customer, vendor and super-admin can search public help; internal library reads are 401 / 403 / 403 / 200 respectively |
| Guessed direct URLs | Retired URL families redirect without content; guessed document/static/upload paths and unknown help slugs return 404 |
| Frontend lint / backend src+tests lint | Passed |
| Frontend TypeScript | Passed |
| Frontend production build | Passed: 265 static pages; 35 help articles generated |
| Published build scan | No old document catalog or identifying internal source markers in frontend public files, static chunks or app output |
| Article responses and sitemap | All 35 production articles return 200; all 35 listed in sitemap; retired documentation routes absent from sitemap |
| Repository guards | Documentation references, capability-matrix drift, documentation-portal drift and whitespace checks passed |
| Backend full TypeScript | Attempted; blocked by sandbox memory (SIGKILL at default budget, JavaScript heap exhaustion at reduced budget). Must run on a larger runner; not reported as passed. |

No production deployment or CDN invalidation was performed. The live sandbox preview is running the fresh production frontend build, with the development backend and seeded local database.
