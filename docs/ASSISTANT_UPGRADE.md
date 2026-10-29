# WMPC assistant — implementation and acceptance evidence

Date: 2026-10-29. **Release verdict: neither staging-release-ready nor production-ready.** The local app is available for evaluation, and targeted tests pass, but the full backend compiler/build gates remain unresolved: local memory exhaustion prevented completion, and hosted execution is blocked before runner startup by account billing/spending limits. This is not complete website-wide semantic intelligence.

## Intelligence-upgrade phase 1 evidence (2026-10-29)

See [ai/AI_INTELLIGENCE_UPGRADE.md](ai/AI_INTELLIGENCE_UPGRADE.md) for the root-cause audit (11 causes, with file:line), the changed-file table, the 20-file / 309-passed test run, the recorded multi-turn demo transcript, the measured baseline-vs-current quality and latency table (`docs/ai/assistant-eval-baseline.json` → `assistant-eval-current.json`), the blocked-action proof table and the remaining-limitations list. The release verdict above is unchanged: prerequisite compiler/build gates are still open.

## Latest gift-card discovery follow-up

See [GIFT_CARD_DISCOVERY_FIX.md](GIFT_CARD_DISCOVERY_FIX.md) for the specialized-source fix, actual pre/post-store database audit, the genuine local NGN/FX configuration gap, final 266-test regression, desktop/mobile and outage evidence, changed files and remaining compiler/release blockers. Earlier counts below are historical, not verification of the new gift-card work.

## Release-blocker follow-up (2026-10-29)

**Verdict remains NOT staging-release-ready / NOT production-ready.** Working retrieval fixes were preserved in commit `3f5efc4` before this follow-up. This section supersedes the earlier 153-test baseline below.

### Compiler runner: external account blocker, not a compiler result

Added `.github/workflows/assistant-release-verification.yml` and pushed the session branch. It uses Ubuntu/Node 22, a 6 GiB compiler heap and an explicit 8 GiB swap provision on runners below 12 GiB RAM. It runs the unchanged full backend typecheck and build independently, captures `/usr/bin/time -v`, exact command exit codes and runner facts, and uploads evidence even on failure. No `noCheck`, excluded source files, weakened TypeScript options or substituted compiler gate.

Hosted run: https://github.com/subwindels-hash/WMPC/actions/runs/40792059419 — job `123179418768` failed **before any step started**, with `steps: []`. GitHub's check annotation:

> The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings

| Intended command | Actual execution | Command exit code |
| --- | --- | --- |
| `WMPC_TSC_HEAP_MB=6144 npm --prefix backend run typecheck` | Not started; account billing/spending block | **None** |
| `WMPC_TSC_HEAP_MB=6144 npm --prefix backend run build` | Not started; account billing/spending block | **None** |

The workflow's `failure` conclusion is **not** a compiler failure or pass. Memory provisioning itself never ran. The account owner must restore Actions billing/spending or supply an appropriate runner, then rerun on the final commit and resolve all diagnostics. Authentication/push succeeded; no credential workaround or account-billing change was attempted.

### Analytics and community fixes

- Anonymous telemetry now uses server-derived attribution: published entity owner/tenant, verified account tenant, or platform-null telemetry. A fresh scope performs the bounded lookup and one INSERT, not a caller-directed database query. Request tenant headers and JSON user/vendor/tenant fields do not establish attribution. Draft/missing product probes return 404. Existing admin-read permissions remain required.
- **No migrations, RLS policies, FORCE settings or runtime-role privileges were relaxed.** The real DB negative test still rejects a direct guest `analytics_events` INSERT; the public HTTP endpoint returns 201 for legitimate telemetry.
- Community feeds require an ACTIVE, explicitly FREE product for public access. PAID/INVITE feeds require the actual vendor owner or verified unbanned membership; PAID also requires a qualifying order for that exact community or an included paid bundle. Pending, refunded and another customer's orders do not qualify. Rosters require authentication and membership, and expose only member ID/role/join time.
- Removed the placeholder paid-join bypass. Checkout passes its verified transaction through to membership creation so payment/entitlement transaction visibility is preserved. Membership upsert/count is idempotent and serialized per community to avoid stale counts from concurrent distinct joins. Public join requests also require ACTIVE publication; only verified checkout fulfillment can grant a previously purchased unpublished community, without making its feed readable. Existing INVITE membership admits an unbanned member; this change does not introduce an invitation-issuing endpoint.
- Post authors come from the verified request identity. Bans and refunded paid entitlements block posting/moderation. Moderators cannot promote at/above their role or grant OWNER; the product vendor remains the actual owner.
- Updated the old module-31 source contract that incorrectly required public paid-community reads. Re-measured ambient-wrapper census: 1,202 spans/248 files; fresh, authorized scopes replace four old ambient writers while two assistant writers were tenant-wrapped. Explicit authorization-order assertions and real DB/HTTP negatives replace the permissive contract. The historical SQL probe is labelled as SQL visibility, not HTTP authorization proof.

### NLU and source contracts

The shared resolver now separates bounded intent-marker correction, subject extraction and structured slot refinement. It handles adjacent-transposition intent typos, greeting-plus-request phrasing, service-vs-policy routing, unit-bearing money spans before punctuation normalization, location/stock/availability follow-ups, explicit entity switches and contradictory ranges. Empty or ambiguous subjects prompt clarification rather than unbounded catalogue search. It still uses the existing SQL discovery infrastructure and does not assert universal semantic understanding.

Assistant access to paid/invite-only content remains **unsupported and excluded**, even when signed in; the secured community API does not silently expand assistant knowledge access. DMs, collaboration records, internal knowledge bases, LandingPage/low-code builders and arbitrary private account data remain excluded. CMS/blog publication/scheduling and FREE-community predicates are rerun against real DB fixtures. The main CI backend job now enforces `assistant:sources:check`, in addition to the dedicated release workflow and drift unit test.

### Final-change verification

The broad run and browser checks below were rerun after the service/concurrency fixes. A final publication-boundary tightening (unpublished joins allowed only inside verified checkout fulfillment, not public join requests) was then verified by the targeted post-change run listed below. Real HTTP security tests use the actual analytics/community routers, auth/RBAC, tenant middleware, database-context wrapper and PostgreSQL RLS; the assistant HTTP tests additionally use the running API.

| Gate | Result / exit code |
| --- | --- |
| Selected backend regression suite, **35 files** | **579 passed, 0 failed, 0 skipped; exit 0** (116.54 s) |
| Targeted final publication-gate rerun (security, checkout, adoption contracts, knowledge DB, conversation) | **315 passed, 0 failed, 0 skipped; exit 0** (5 files, 8.81 s); overlaps the broad run, not 315 additional distinct tests |
| New analytics/private-community real DB + HTTP security suite | **12 passed**, included above |
| Conversation slot/NLU regression suite | **42 passed**, included above |
| Full tenant-context adoption contracts | **228 passed**, included above |
| Real Chromium desktop + Pixel 7 emulation: assistant, customer login/wallet/cart→checkout, vendor login/owned catalogue | **8 passed, 0 failed; exit 0** (1.8 min) |
| Deliberately stopped real PostgreSQL: desktop/mobile outage UI | **2 passed, 0 failed; exit 0** (9.1 s); DB restored afterward |
| Full backend ESLint | **exit 0** |
| Full frontend TypeScript | **exit 0** |
| Changed frontend chat components + browser spec/config ESLint | **exit 0** |
| Public Help/navigation snapshot check | **exit 0**; 35 Help articles / 21 navigation entries |
| Full backend canonical compiler/build on adequate hosted runner | **Blocked before execution**; no command exit codes |
| Frontend production build / complete repository CI / live-provider payment certification | **Not completed; release gates remain open** |

Browser accounts/credentials are randomly generated by the guarded **local-only** fixture seeder, stored only in ignored `.cache`, and never printed or committed. No browser API mocks/interception were used. Checkout smoke stops at the real address/payment UI: **no live charge is submitted**, and a visible checkout screen is not claimed as proof of a settled external payment. Real PostgreSQL payment/ledger/payout mutation is covered separately by the signed sandbox/verification suites; physical-device, WebKit, live-provider and load certification are still outstanding. This environment's outbound access does not include payment-provider hosts, so provider-backed sandbox/live settlement needs an approved environment; no live charges were attempted.

Initial broader run: 328 passed/19 skipped, exit 1, because the payout engine's setup timed out without Redis. Provisioned local loopback Redis 6.2.14 using an external-to-Git runtime; the full final selection reran without skips. Initial mobile vendor browser test had a harness race: its destination regex also matched `/vendor/login`, allowing navigation to abort the login POST. Tightened the destination assertion; final complete eight-journey rerun passed. No app auth checks were bypassed.

Exact regression command (from `backend`, with local PostgreSQL/Redis and API running):

```bash
NODE_ENV=test WMPC_RUN_DB_TESTS=1 WMPC_RUN_HTTP_TESTS=1 \
node --env-file=.env.local node_modules/vitest/vitest.mjs run \
  tests/checkoutEntitlement.test.ts \
  tests/giftCardCheckout.test.ts \
  tests/paymentVerification.test.ts \
  tests/paymentAdapterVerification.test.ts \
  tests/paymentAndSettlementHttpApiRlsDb.test.ts \
  tests/paymentGatewayVerificationRlsDb.test.ts \
  tests/paymentGatewayWebhookRlsDb.test.ts \
  tests/paymentIntentAttemptRlsDb.test.ts \
  tests/paymentIntentCreationRlsDb.test.ts \
  tests/paymentWebhookRlsDb.test.ts \
  tests/vendorPayoutAcceptanceDb.test.ts \
  tests/vendorPayoutEngineDb.test.ts \
  tests/vendorPayoutFundingDb.test.ts \
  tests/vendorPayoutHttpApiRlsDb.test.ts \
  tests/vendorStore.test.ts \
  tests/vendorSuccess.test.ts \
  tests/productVendorWrite.test.ts \
  tests/productVendorContext.test.ts \
  tests/windelsPaymentStatusOwnershipRlsDb.test.ts \
  tests/walletRealtimeInvalidation.test.ts \
  tests/assistantReleaseSecurityDb.test.ts \
  tests/tenantIsolationEventsCommunity.test.ts \
  tests/tenantIsolationCoreCommerce.test.ts \
  tests/tenantIsolationAnalyticsBi.test.ts \
  tests/assistantConversation.test.ts \
  tests/assistantKnowledge.test.ts \
  tests/assistantKnowledgeDb.test.ts \
  tests/assistantRetrieval.test.ts \
  tests/aiPlatformAssistant.test.ts \
  tests/aiAgentRuntime.test.ts \
  tests/orderIdempotencyScoping.test.ts \
  tests/orderReadScoping.test.ts \
  tests/professionalServicesDiscoveryDb.test.ts \
  tests/discoveryIntent.test.ts \
  tests/tenantIsolationTenantContextAdoption.test.ts \
  --maxWorkers=1
```

Browser commands (from `frontend`):

```bash
LD_LIBRARY_PATH=/home/user/browser-runtime/libraries/lib \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
npx playwright test --config playwright.assistant.config.ts --grep-invert 'real database outage'

# Only while the isolated local test PostgreSQL instance is deliberately stopped:
WMPC_TEST_DB_OUTAGE=1 LD_LIBRARY_PATH=/home/user/browser-runtime/libraries/lib \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
npx playwright test --config playwright.assistant.config.ts --grep 'real database outage'
```

Final publication-gate rerun (from `backend`):

```bash
NODE_ENV=test WMPC_RUN_DB_TESTS=1 WMPC_RUN_HTTP_TESTS=1 \
node --env-file=.env.local node_modules/vitest/vitest.mjs run \
  tests/assistantReleaseSecurityDb.test.ts tests/checkoutEntitlement.test.ts \
  tests/tenantIsolationTenantContextAdoption.test.ts tests/assistantKnowledgeDb.test.ts \
  tests/assistantConversation.test.ts --maxWorkers=1
```

Local execution logs (outside Git): `/home/user/release-final-publication.log`, `/home/user/release-final-regressions.log`, `/home/user/release-final-auth-browser.log`, `/home/user/release-final-outage.log`, `/home/user/release-final-lint.log`, `/home/user/release-final-frontend-typecheck.log`, `/home/user/release-final-frontend-lint.log`, `/home/user/release-final-sources.log`. Hosted artifacts do not exist because no job step ran.

## Completed changes

- Shared read-only conversation/retrieval orchestration now serves both the search assistant and the website-wide floating chat. Removed the floating chat's parallel recommendations/literal-search pipeline that could overwrite conversational answers.
- Intent/slot resolution handles greetings, mixed greeting/conversation, vague help, shopping, professional services, vendors, location clarification, account navigation, order guidance and content questions. Reuses discovery synonym/typo handling. Budget/location/stock/availability constraints are passed to structured discovery. New searches reset old item context, while filter-only follow-ups preserve it.
- Guest context is bounded to 12 user messages and is not authorization. Authenticated context comes from an owned session. Read-only message writes now use tenant attribution (a real RLS failure found and fixed during testing).
- Published content is retrieved before answering. Exact recognized local links resolve to a specific source; missing references prompt clarification. No arbitrary URL fetching. Summaries are extractive (up to three source sentences), not model-generated policy assertions. Forum/community excerpts are explicitly labelled as non-policy.
- Result cards use actual prices, images, vendors and stock. Fixed the discovery image parser to accept the product catalogue's direct JSON image arrays as well as the legacy nested shape.
- Opt-in strict discovery errors distinguish failed queries from empty results without changing existing search defaults.
- Private order replies render statuses from authorized tool results, not model prose. Existing role verification, tool confirmation and money-movement restrictions are retained.
- The sharded compiler helper now uses `--noEmit`, as a typecheck should. No compiler options were weakened to fabricate a pass.

## Genuinely integrated sources

| Source | Retrieval and visibility | Verified |
|---|---|---|
| Product catalogue | Existing discovery; exact ACTIVE product ID; real description, price, currency, stock, category, vendor | PostgreSQL, HTTP/browser cards |
| Services | Existing discovery restricted to SERVICE; real provider details; structured price/location/availability filters | PostgreSQL discovery/booking suite, browser |
| Providers/vendors | Existing provider/vendor discovery; actual result links; asks for missing nearby location | PostgreSQL existing discovery suite, browser clarification |
| Categories | Active ProductCategory rows having published products; links to filtered search | PostgreSQL |
| CMS Page/PageBlock | PUBLISHED only; ordered visible block fields including FAQ text; exact slug; title/slug and selected text-block JSON matching | PostgreSQL including cross-public-tenant page; browser exact page |
| BlogPost | PUBLISHED, excluding future published_at; exact slug and lexical title/body search | PostgreSQL drafts/scheduled negatives; browser exact article |
| ForumTopic / ForumPost | Public discussion visibility as in existing forum API; exact topic/reply and lexical search; no private messages | PostgreSQL exact topic and individual reply |
| CommunityPost | Only ACTIVE products with explicit FREE community access. Paid, invite-only, and missing access configurations fail closed | PostgreSQL public/private negatives |
| HelpArticle / FaqItem | Published database records under the existing public-content read posture | PostgreSQL and mocked query assertions |
| Actual public website Help | Synchronized snapshot of all **35** articles from frontend/src/lib/helpCenter.ts, linking to actual /help/:slug pages | Source drift test and CLI check |
| Actual navigation | Snapshot of **21** allowed registered frontend pageDiscovery entries, plus floating-chat navigation from that registry; protected destinations require sign-in | Source drift and unit tests |
| Policies and support guidance | Published CMS/help/FAQ and the actual public Help articles; no fabricated policy windows or refund decisions; policy queries exclude community opinions | Source filters/unit tests and real source retrieval |
| User orders/session history | Existing authenticated tools, DB role re-read, customer/vendor ownership and tenant context; guests denied private endpoints | PostgreSQL + real running HTTP API |

CMS/public content uses the existing public read scope in a **fresh**, isolated transaction; it never authorizes order/account access. No search index or embedding synchronization service was introduced. Database content is read live; checked-in public Help/navigation data is regenerated and checked against its source files.

## Automated results (final runs)

**153 passed, 0 failed, 0 skipped across 12 backend test files**, exit 0:

| Test file | Passed |
|---|---:|
| assistantConversation.test.ts | 24 |
| assistantKnowledge.test.ts | 5 |
| assistantRetrieval.test.ts | 6 |
| assistantKnowledgeDb.test.ts | 16 |
| professionalServicesDiscoveryDb.test.ts | 9 |
| aiPlatformAssistant.test.ts | 25 |
| discoveryIntent.test.ts | 20 |
| aiAgentRuntime.test.ts | 16 |
| orderReadScoping.test.ts | 7 |
| checkoutEntitlement.test.ts | 17 |
| orderIdempotencyScoping.test.ts | 7 |
| walletRealtimeInvalidation.test.ts | 1 |

Of these, **25 tests in the two dedicated DB suites** run against real PostgreSQL 17.10 with repository migrations/RLS, not mocked retrieval. Three tests in assistantKnowledgeDb additionally call the running HTTP API. Other selected regression tests have their existing mixture of real and mocked dependencies; they are not a substitute for full payment/provider E2E verification.

Reproduction (backend directory, API running with the same local environment):

```sh
WMPC_RUN_HTTP_TESTS=1 WMPC_RUN_DB_TESTS=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run \
  tests/assistantKnowledgeDb.test.ts tests/professionalServicesDiscoveryDb.test.ts \
  tests/assistantConversation.test.ts tests/assistantKnowledge.test.ts tests/assistantRetrieval.test.ts \
  tests/aiPlatformAssistant.test.ts tests/discoveryIntent.test.ts tests/aiAgentRuntime.test.ts \
  tests/orderReadScoping.test.ts tests/checkoutEntitlement.test.ts \
  tests/orderIdempotencyScoping.test.ts tests/walletRealtimeInvalidation.test.ts --maxWorkers=1
```

Local database bootstrap initially failed because the embedded npm binary's shared-library symlinks were missing. Local-only library symlinks/LD_LIBRARY_PATH resolved it; no database policies were relaxed. `npm run db:local:migrate`: **exit 0, 124 migrations applied**; reported 773 RLS-enabled tables, 100 FORCE-RLS tables, 773 tenant policies. Synthetic fixtures were created only in the isolated wmpc_local database, not production.

## Browser results

Playwright against the running Next.js app + actual API + actual PostgreSQL, **no route interception or fake catalogue responses**:

- **4 passed / 0 failed**: desktop Chrome profile and Pixel 7 mobile-Chromium profile, each exercising search-panel conversation/retrieval and the floating assistant.
- Covers mixed greeting, vague shopping, actual product/vendor/image cards, budget follow-up, cheaper sort preserving budget, nearby clarification, professional services, exact page and blog extraction/links, missing post reference, tracking instructions, empty results and panel viewport bounds.
- **2 passed / 0 failed** in a separate deliberate real database outage run (database stopped): desktop and mobile both display unavailable rather than no matches, and do not expose raw database errors. A global middleware may return HTTP 5xx before the assistant runs; the UI handles that path. This run does not assert that all DB outages return a 200 assistant envelope.
- Initial browser tests found and drove the image parser fix. The restricted-environment Chromium package needed bundled NSS/NSPR libraries. Removing its single-process launch flag fixed browser-context reuse failures. Final recorded runs pass.
- Mobile coverage is Chromium device emulation, **not a physical phone or Safari/WebKit**. No authenticated browser payment/wallet/vendor-operation journey was completed. Order/session security was tested through real HTTP and PostgreSQL instead.

Reproduction (frontend directory):

```sh
# First: start backend + local DB; run backend/scripts/seed-assistant-evidence.ts
# using the local .env.local. Script refuses non-local/production databases.
LD_LIBRARY_PATH=/home/user/browser-runtime/libraries/lib \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
npx playwright test --config playwright.assistant.config.ts --grep-invert 'real database outage'

# Stop only the isolated test DB, then:
WMPC_TEST_DB_OUTAGE=1 LD_LIBRARY_PATH=/home/user/browser-runtime/libraries/lib \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium \
npx playwright test --config playwright.assistant.config.ts --grep 'real database outage'
# Restart the DB afterwards.
```

The explicit browser path/library overrides are environment-specific; a normal CI installation can use Playwright's standard Chromium without them. Screenshots are generated under frontend/test-results/assistant-real (gitignored).

## Lint, compiler and build evidence

| Actual command/check | Exit/outcome |
|---|---|
| `npm --prefix backend run lint` | **0**, full backend src/tests lint passed |
| Frontend ESLint for both changed chat components, assistant-real.spec.ts and playwright.assistant.config.ts | **0** |
| `NODE_OPTIONS=--max-old-space-size=1536 npm --prefix frontend run typecheck` | **0**, full frontend typecheck passed |
| `npm --prefix backend run assistant:sources:check` | **0**, 35 Help articles / 21 navigation entries synchronized |
| TypeScript `--noEmit --strict --skipLibCheck --target ES2022 --module Node16 --esModuleInterop src/services/assistantConversation.ts` | **0**, focused pure-module check only |
| Native TS preview, single-worker/focused assistantKnowledge.service.ts with strict/module/JSON options | **0**, focused knowledge dependency check only; experimental compiler, NOT the production gate |
| `timeout -k 2s 40s env WMPC_TSC_HEAP_MB=1536 npm --prefix backend run typecheck` | **1**, explicit V8 heap exhaustion / compiler SIGABRT; no full typecheck pass |
| `timeout 60s env WMPC_TSC_HEAP_MB=1536 npm run build` (backend) | **1**, explicit V8 heap exhaustion / compiler SIGABRT; no production build pass |
| 8-shard check at 2800 MiB | First shard heap-exhausted; remaining run stopped, no completed overall check |
| Full check at 3200 MiB / focused larger dependency graph | Excessive resident memory/GC; stopped; no completed pass or numeric overall exit claimed |
| Alternative full native-preview check | Initial config incompatibility exit **1**; equivalent config experiment then bounded native run exit **137** (killed). Compatibility edits were reverted. Larger native assistant integration attempt was stopped. Not a substitute pass |
| `git diff --check` | **0** |

Compiler investigation: host has approximately **3,939 MiB RAM and no swap**. Generated Prisma declarations are approximately **53 MiB for 800 models**. Full compiler processes reached roughly 3.3 GiB RSS (V8) or exhausted available memory (native alternative), with GC thrashing. Explicit lower heap budgets produced reproducible `Reached heap limit` errors, establishing memory exhaustion as a blocker rather than silently treating SIGKILL as success. This does **not** establish that the uncompleted full program has no TypeScript errors. A sufficiently sized CI runner must still run the unchanged canonical backend typecheck and build and resolve any diagnostics. Frontend production build was not run.

## Security evidence

- Guest authenticated assistant turn/session routes return HTTP **401**.
- Actual customer order tool returns their order only; another customer's supplied order ID returns no order. Real HTTP owner gets the recorded PENDING state; another customer does not receive its reference/status.
- Cross-customer session history and conversation turns return HTTP **404**; forged guest history/context never authorizes private data.
- Cross-tenant private order read returns no data.
- Draft CMS, draft/scheduled blogs, and paid community posts are excluded.
- Existing real service-booking suite verifies confirmation gating; runtime tests verify permission/money-movement restrictions.
- Public content never gets model authority: extractive summaries do not execute instructions inside a post. Unknown URL hosts are rejected as content references and never fetched.

## Remaining limitations and blockers (updated after follow-up)

1. **Full backend typecheck and build have not passed**. A larger-memory CI/staging verification environment is required; production readiness cannot be certified.
2. Assistant intentionally excludes paid/invite-only community discussions, DMs, group collaboration records, internal knowledge-base records without a public publication contract, and arbitrary account data. Authorized membership retrieval is not implemented. The legacy feed/roster/join bypasses found during this task are fixed and covered by the new 12-test DB/HTTP suite; assistant retrieval still intentionally excludes paid/invite content.
3. CMS search is lexical over titles/slugs and selected visible JSON text fields, not a full-text/semantic index over every nested block. Exact published pages extract supported visible fields. LandingPage/low-code/documentation builders are separate sources and are not integrated. No internal engineering documents are exposed.
4. Summaries are bounded extractive excerpts, not complete abstractive summaries. References must identify a supported exact source. Result ranking is lexical and bounded. Policies can only be quoted from available published records/Help content; no guarantee that all site-specific policy pages exist or are populated.
5. Language understanding is improved deterministic routing plus existing discovery synonyms/typo tolerance. The local inference model was unavailable in this environment; a model-backed general semantic intent resolver was not added or validated. Uncommon phrasing, multi-intent turns, arbitrary geolocation/radius requests and rich multi-product comparisons remain incomplete.
6. “Cheaper” sorts the current constrained result set by real price; it does not infer a hidden reference item's price or guarantee that a cheaper offer exists. Guest replay is bounded and lost on reload. Authenticated history persists, but the search panel still shows the latest response rather than a full transcript.
7. Published Help/navigation snapshots require regeneration when frontend content changes. Drift checking is now enforced in the main CI backend job and dedicated release workflow; execution of hosted CI remains account-blocked.
8. Some legacy assistant endpoints remain for compatibility; the two tested web chat surfaces now use the shared orchestrator. Mobile-native and third-party-channel clients were not migrated/tested.
9. Anonymous analytics RLS failures are fixed with server-derived attribution and bounded fresh INSERT scope; the new actual HTTP and direct-RLS negative tests pass. Public telemetry remains untrusted event data, never authority to settle payments or mutate order/wallet state.
10. Real desktop/mobile-emulated customer/vendor login, wallet reads, cart-to-checkout navigation and owned vendor catalogue journeys now pass. There is still no physical-device/WebKit, live-provider payment, full vendor onboarding/operations, load, production-model or full repository CI certification. Database payment/wallet/payout tests use trusted sandbox fixtures, not actual live-provider settlement. Selected regression checks are green, not proof of every existing feature.

**Next release gates:** restore hosted Actions billing/spending or provide an adequate runner; run full backend compiler/build on the final commit and resolve diagnostics; complete repository CI/frontend production build, real-provider sandbox checkout/settlement and remaining device/operations gates; validate the local model if enabling semantic generation. Only then reassess staging/production release readiness.

## Files changed

- backend/package.json
- backend/scripts/typecheck.mjs
- backend/scripts/generate-assistant-public-sources.mjs
- backend/scripts/seed-assistant-evidence.ts
- backend/src/data/assistantPublicSources.json
- backend/src/controllers/aiAssistant.controller.ts
- backend/src/services/assistantConversation.ts
- backend/src/services/assistantKnowledge.service.ts
- backend/src/services/aiPlatformAssistant.service.ts
- backend/src/services/discovery.service.ts
- backend/src/services/discoveryIntent.ts
- backend/tests/assistantConversation.test.ts
- backend/tests/assistantKnowledge.test.ts
- backend/tests/assistantKnowledgeDb.test.ts
- backend/tests/assistantRetrieval.test.ts
- frontend/src/components/aiAgent/GlobalAiAgentChat.tsx
- frontend/src/components/search/PlatformAssistantPanel.tsx
- frontend/e2e/assistant-real.spec.ts
- frontend/playwright.assistant.config.ts
- docs/ASSISTANT_UPGRADE.md

### Additional follow-up files

- .github/workflows/assistant-release-verification.yml
- .github/workflows/ci.yml
- backend/scripts/pg-evidence/forum-read-probe.mjs
- backend/src/controllers/analytics.controller.ts
- backend/src/controllers/community.controller.ts
- backend/src/routes/community.routes.ts
- backend/src/services/analytics.service.ts
- backend/src/services/communityAccess.service.ts
- backend/src/services/communityMember.service.ts
- backend/src/services/checkoutEntitlement.service.ts
- backend/tests/assistantReleaseSecurityDb.test.ts
- backend/tests/tenantIsolationTenantContextAdoption.test.ts
