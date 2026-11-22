# Assistant intelligence: matching, references, specifications and refinements

Date: 2026-11-22. Extends the reliability and evidence-comparison maintenance
updates. Existing endpoints, tenant/public-visibility checks, confirmation gates
and financial restrictions remain in place. No database migration, model install,
new backend service module or third-party inference provider was added.

## Delivered behavior

1. **Product-role matching.** A device search rejects public-title contradictions
   such as a phone case, charger, repair course or phone guide. Explicit accessory
   searches still work. Subject matching uses public title/category/tag evidence,
   existing aliases and plural/singular forms, not vendor names or marketing
   descriptions. Two supported category subjects can remain one search.
2. **Bounded deeper retrieval.** When strict eligibility leaves too few results,
   the assistant performs one additional read with a result limit of 30 and the
   same user filters. Records are deduplicated and rechecked. This does not exhaust
   the catalogue or establish marketplace-wide optimality. Expansion failure does
   not discard successfully retrieved candidates.
3. **Listing references.** Numbered sources follow the actual product/service card
   order. “The second one”, a unique displayed partial name, an explicit WMPC
   product/service link, and a previously selected “it” can be resolved. “This” may
   refer to the current product page. Ambiguity prompts instead of guessing.
   Selected IDs are reloaded through public discovery, not trusted from history.
   An inaccessible, inactive or newly non-qualifying row is not returned. Explicit
   exclusions survive ordinary transcript replay. Cart/payment mutations retain
   their existing separate authorization and confirmation paths.
4. **No-match explanations.** A further bounded public diagnostic read (at most 24
   results, only when explicit constraints caused an empty result) can identify
   observed budget, currency, verification, location, stock or subject mismatches.
   Diagnostic rows never populate recommendation cards. Counts describe the
   checked pool only; an empty pool is not proof of catalogue-wide absence.
5. **Specification evidence.** Discovery carries existing public ProductAttribute
   name/value pairs and warranty text. Battery, camera, RAM, storage and warranty
   answers reproduce requested fields per listing, identify missing fields and
   link the source. Marketing prose is not converted into specifications. The
   assistant does not compare incompatible units or invent a battery/camera
   winner. Example: `Show RAM specs for Samsung phones`; after results:
   `What battery and camera does the first one have?`.
6. **Multi-slot corrections.** `Keep Lagos, raise the budget to ₦300k, and exclude
   Tecno`, `Change city to Abuja and only Samsung`, `brand Fairphone`, and explicit
   filter removals are supported. Recognized multi-edits are atomic: a later
   unrecognized clause asks for clarification rather than partly applying them.
   Unsupported grammar can still require rephrasing. Common bounded expressions
   (`abeg`, `oya`, `no pass`) and selected phone/brand misspellings are covered.
7. **Visible editable filters.** Both assistant surfaces show the active subject,
   recognized brand, budget, vendor city, verification and exclusions. Edit fills
   the question box; remove issues a new read-only request through the existing
   text endpoint. Controls disable during pending requests; the floating chat also
   observes its existing rate-limit cooldown. Anonymous history preserves the
   numbered listing sources when long prose is truncated.
8. **Model-assisted interpretation behind validation.** Optional
   `WMPC_AI_SHOPPING_INTERPRETER=true` enables the existing private Ollama provider
   for unsupported shopping-refinement phrasing. Default is **false**. The
   operation has a two-second deadline bounded by the configured runtime timeout.
   The model may propose only brand, supported city, maximum budget,
   verified-only=true and explicit excluded terms. Values require evidence in the
   user's own text; unknown keys, tools, permissions, IDs, invented values,
   negated positive proposals and malformed JSON are rejected. Refusals,
   account/financial commands and instruction-override text do not use this path.
   Validated changes are disclosed as `Interpreted filter changes: {...}` in the
   ordinary answer; replay revalidates that disclosure against the corresponding
   user message and pre-turn search state. This adds no cross-session memory.

## Location and data limitations

Vendor/listed city and delivery destination remain separate constraints. Missing
physical-product city metadata is still missing: no private vendor address is
read, no store-name location is guessed, and shipping coverage does not establish
vendor location. Existing delivery-rule lookups remain the source for delivery
questions. The chips and shortfall explanations make that distinction explicit.

The product-role guard is conservative and vocabulary-based, not a universal
product classifier. Unusual product bundles and poorly categorized listings may
require a precise listing link. Published attribute values are seller/listing
claims, not independently tested specifications or enforceable warranty advice.
Current illustrative inventory may have no specification evidence; the live
assistant correctly labels those fields missing. Comparisons label recognized
WMPC demonstration listings as sample data rather than confirmed live inventory.

No private model was installed or benchmarked. The optional interpreter is tested
with controlled provider responses and its production transport deadline is
covered separately; deployment requires the configured model to be installed.

## Validation

Expanded backend run:

```sh
cd backend
WMPC_ASSISTANT_EVAL_REPORT=/tmp/wmpc-intelligence-eval-report.json npx vitest run \
  tests/assistant tests/aiPlatformAssistant.test.ts tests/aiAgentRuntime.test.ts \
  tests/aiInferenceReliability.test.ts tests/aiWorkforceOrchestration.test.ts \
  tests/aiAgentAutonomy.test.ts tests/discoveryIntent.test.ts tests/searchAlias.test.ts \
  tests/aiProductDiscovery.test.ts --maxWorkers=1
```

Frontend run:

```sh
cd frontend
npx vitest run tests/components/AssistantSearchControls.test.tsx \
  tests/components/AssistantComparisonCards.test.tsx tests/components/GlobalAiAgentChat.test.tsx \
  tests/components/PlatformAssistantPanel.test.tsx tests/components/WebsiteContentAssistantCards.test.tsx \
  --maxWorkers=1
npm run typecheck
```

The fixed 54-turn fixture evaluation reports intent accuracy, factual checks,
precision, recall, task completion and latency separately. Those are controlled
fixture measurements, not production conversion, real-world recall or live-model
quality. New adversarial/reference/specification tests complement that evaluation.

A broader TypeScript invocation loading the platform assistant's full transitive
backend graph exceeded the sandbox's default Node heap. It did not complete;
passing targeted helper checks must not be described as a full backend typecheck.
Run heavy checks sequentially: concurrent TypeScript and tests caused one
resource-contention timeout which passed unchanged in isolation.

### Initial results (before follow-on hardening)

- Backend regression: **787 passed**, 52 opt-in database tests skipped; 38 passing
  suites and four fully skipped suites. The new intelligence suite has 42 tests.
- Frontend assistant regression: **41 passed** across five suites, including both
  chip integrations, per-listing evidence, accessibility and transcript truncation.
- Changed-file ESLint, full frontend TypeScript, targeted strict TypeScript for
  conversation/evaluation/inference helpers, feature-freeze and diff whitespace
  checks passed. Broader backend typechecking is incomplete as noted above.
- The 54-turn fixture evaluation recorded 100% intent accuracy, precision,
  monetary/stock factual checks and task completion; mean recall was **88.9%**.
  These fixtures do not establish real-world accuracy or exhaustive semantic
  factuality. Runtime latency numbers from mocked reads are not production SLAs.
- Live checks through the frontend API proxy excluded the phone guide from device
  comparison, reloaded the first displayed listing for a battery/camera question,
  correctly reported missing specifications, explained observed verified-Lagos
  exclusions, and preserved Lagos while changing the budget and excluding Tecno.
  Frontend returned HTTP 200. The demo dataset supplied only one eligible phone,
  which was labelled as a short comparison rather than padded with unrelated rows.
- Nonfatal Vite configuration, React `act` and jsdom navigation warnings remain.

## Follow-on state and validation hardening

- Removing budget, vendor-city or verification filters records a thread-local
  default suppression. Saved personalization defaults cannot immediately restore
  the removed filter, including on a subsequent comparison turn. Saved preferences
  and personalization consent are not deleted or changed by this operation.
- Brand replacement/removal preserves descriptive subject words instead of taking
  only the final noun. Explicit unfamiliar brands carry read-only brand metadata,
  so they can also be shown and removed through the filter chips.
- An unknown edit after a recognized keep-clause asks for clarification atomically.
  Empty-meaning exclusions such as `exclude the` cannot exclude every candidate.
- Long anonymous-history answers retain complete numbered listing identities and
  complete disclosed interpretation JSON. Titles may be abbreviated to fit the
  existing 1,000-character envelope; source URLs are never cut midway.
- If an additional retrieval/diagnostic read fails after the primary read succeeds,
  available evidence remains visible and `searchInsights.incomplete` labels the
  result as incomplete, rather than concealing that failure.

The dependency-aware backend typecheck now supports explicit scoped entries:

```sh
cd backend
npm run typecheck -- --entry src/services/aiPlatformAssistant.service.ts \
  --entry src/services/discovery.service.ts
```

This checks each selected entry's complete local dependency closure, including
cycles and ambient-declaration support, using the existing strict compiler options
and bounded-memory project runner. Unknown entries/flags or incomplete dependency
graphs fail rather than silently reducing coverage. `npm run typecheck` without
entry flags still means the entire backend; scoped success must not be reported as
a full backend check. Temporary compiler configurations/declarations follow the
existing `.cache` lifecycle and are not source deliverables.

### Final hardening validation

- **822 backend tests passed; 52 opt-in database tests skipped** across 40
  passing and four skipped suites. This reran the expanded backend command above
  plus `tests/typecheckProjectGraph.test.ts` and `tests/typescriptRunner.test.ts`.
  The intelligence suite now has 51 passing cases, including nullable page context.
- **42 frontend tests passed** across the five assistant suites above; full frontend
  `tsc --noEmit` passed again.
- The strict **scoped backend dependency check passed**: 223 source files, one
  ambient declaration, two global-support sources and 54 compiler projects.
  Its first run caught two nullable pathname arguments at the reference-resolution
  boundary; these were normalized to `undefined`, regression-tested, and the
  complete scoped command was rerun successfully. This is not a full backend check.
- Changed backend services/tests ESLint, compiler-runner syntax check, feature-freeze
  verification and `git diff --check` passed. No compiler strictness was reduced.
- The rerun 54-turn fixture evaluation retained 100% intent accuracy, precision,
  monetary/stock factual checks and task completion, with 88.9% mean recall. The
  fixture/model-quality limitations above still apply.
- Restarted API and restored frontend preview. Seven live requests through the
  frontend API proxy passed assertions for device-only comparison, explicit missing
  battery/camera fields with a null page pathname, constrained no-match reasons,
  atomic Lagos/budget/exclusion edits, and budget/location removal surviving a
  later comparison turn. The homepage returned HTTP 200. These are real seeded-DB
  reads, not proof of inventory accuracy or a live-model benchmark.
