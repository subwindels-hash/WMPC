# WMPC assistant — implementation and acceptance evidence

Date: 2026-10-29. **Release verdict: neither staging-release-ready nor production-ready.** The local app is available for evaluation, and targeted tests pass, but the full backend compiler/build gates remain blocked by memory exhaustion. This is not complete website-wide semantic intelligence.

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

## Remaining limitations and blockers

1. **Full backend typecheck and build have not passed**. A larger-memory CI/staging verification environment is required; production readiness cannot be certified.
2. Assistant intentionally excludes paid/invite-only community discussions, DMs, group collaboration records, internal knowledge-base records without a public publication contract, and arbitrary account data. Authorized membership retrieval is not implemented. Existing legacy community feed access semantics warrant a separate security audit; this assistant does not copy their permissive paid-post behavior.
3. CMS search is lexical over titles/slugs and selected visible JSON text fields, not a full-text/semantic index over every nested block. Exact published pages extract supported visible fields. LandingPage/low-code/documentation builders are separate sources and are not integrated. No internal engineering documents are exposed.
4. Summaries are bounded extractive excerpts, not complete abstractive summaries. References must identify a supported exact source. Result ranking is lexical and bounded. Policies can only be quoted from available published records/Help content; no guarantee that all site-specific policy pages exist or are populated.
5. Language understanding is improved deterministic routing plus existing discovery synonyms/typo tolerance. The local inference model was unavailable in this environment; a model-backed general semantic intent resolver was not added or validated. Uncommon phrasing, multi-intent turns, arbitrary geolocation/radius requests and rich multi-product comparisons remain incomplete.
6. “Cheaper” sorts the current constrained result set by real price; it does not infer a hidden reference item's price or guarantee that a cheaper offer exists. Guest replay is bounded and lost on reload. Authenticated history persists, but the search panel still shows the latest response rather than a full transcript.
7. Published Help/navigation snapshots require the checked generation step when frontend content changes; this task adds a drift test/check command but does not change deployment CI to enforce it everywhere.
8. Some legacy assistant endpoints remain for compatibility; the two tested web chat surfaces now use the shared orchestrator. Mobile-native and third-party-channel clients were not migrated/tested.
9. Browser testing observed unrelated anonymous analytics writes rejected by RLS in the local fixture environment. No RLS policy was weakened to hide this. It should be triaged alongside broader platform regression gates.
10. No physical-device/WebKit test, complete auth/login UI journey, external payment/checkout, wallet-money movement, vendor onboarding/operations E2E, load test, production-model test or full repository test run. Selected regression checks are green, not proof of every existing feature.

**Next release gates:** run full backend compiler/build on adequate memory; resolve diagnostics; run complete CI and authenticated wallet/checkout/vendor browser journeys; audit remaining community access contracts and analytics failures; validate the local model if enabling semantic generation. Only then reassess staging/production release readiness.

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
