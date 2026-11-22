# Structured shopping requests and evidence-backed comparisons

Date: 2026-11-22. Maintenance of the existing assistant; no new endpoints,
backend service modules, database models, permissions, or financial tools.

## Supported examples

- `Find a Samsung phone under ₦200k from a verified Lagos vendor, then compare the best two`
- `Find phones under ₦200k and compare the cheapest two`
- `Compare Samsung phones under ₦150k`
- After a search: `Compare the best two under ₦150k`, `Only Samsung`,
  `Same budget, but Samsung`, `Change Lagos to Abuja`, `Only verified vendors`.
- `Not that one` asks which listing is meant instead of guessing an identity.

The interpreter is bounded and deterministic. It separates a supported shopping
clause from a comparison clause, preserves compatible conversation constraints,
and generates only a read-only search/comparison decision. It does not let a
language model invent tool names, arguments or permissions. Unsupported wording
continues through the existing assistant routes. This is not a claim of general
language understanding or a new model deployment.

An explicit vendor constraint on a product request does not change the result
type to providers: `phones from verified vendors` still searches products.
Contradictory price limits prompt for clarification rather than silently reverting
to old filters. A comparison without an identifiable subject asks for one.

## Evidence contract

`groups.comparison` already exists on the assistant response. Its shopping rows
now carry their own title, listing URL, price/currency/billing unit, vendor,
verification flag, rating/review count, stock, location, inclusion reasons and
missing-information caveats. Both the floating assistant and search assistant
render this evidence with one source link per listing. The prose is composed
from those same individual records, not a free-form model response.

- Every requested subject token needs supporting public title/category/tag
  evidence, using the existing marketplace alias vocabulary.
- Budget, currency, verification, stock and city constraints are checked again
  before a retrieved item becomes a comparison candidate.
- Missing city data does not establish that a vendor is in the requested city.
  Physical listings that lack public city metadata may therefore be excluded.
  No private vendor address is read or exposed to fill that gap.
- Missing prices are not treated as zero. Ratings require a positive review count.
- “Best” means highest listed rating among eligible retrieved candidates where
  review counts exist, not a guarantee of quality or a marketplace-wide optimum.
- Mixed currencies or billing units do not produce a cheapest-option claim.
- At most five candidates are shown. If only one qualifies, the assistant says a
  two-item comparison is not possible instead of padding with unrelated items.
- Only supported same-origin public listing URLs become comparison source links.
- Prices and availability must still be confirmed on the source listing before
  checkout. No cart, booking, wallet or payment mutation is performed here.

## Implementation and verification

The parser lives in `assistantConversation.ts`; pure evidence composition lives
with the existing grounding/evaluation primitives in `assistantEvaluation.ts`.
`aiPlatformAssistant.service.ts` uses existing discovery under its existing
visibility/tenant policies. No new backend module was added under the active
feature freeze.

Focused verification:

```sh
cd backend
npx vitest run tests/assistantShoppingRequests.test.ts tests/assistantEvaluation.test.ts tests/assistantConversation.test.ts tests/assistantMixedIntent.test.ts tests/assistantConversationalRegression.test.ts tests/assistantFeedbackLoop.test.ts tests/assistantPersonalization.test.ts tests/aiPlatformAssistant.test.ts --maxWorkers=1
cd ../frontend
npx vitest run tests/components/AssistantComparisonCards.test.tsx tests/components/GlobalAiAgentChat.test.tsx tests/components/PlatformAssistantPanel.test.tsx tests/components/WebsiteContentAssistantCards.test.tsx --maxWorkers=1
npm run typecheck
cd ..
npm run freeze:check
```

No private model is needed for this path. The existing Ollama requirement remains
for other model-generated replies; no inference model was installed or benchmarked
as part of this work.

### Recorded results

- Expanded backend assistant/runtime/autonomy regression: **703 passed** across
  34 passing suites; 41 database-integration tests in four opt-in suites skipped.
- Frontend assistant regression: **35 passed** across four suites, including
  per-listing evidence, malicious links/text, missing data and accessibility.
- Changed-file ESLint, full frontend TypeScript, targeted strict TypeScript for
  conversation/evaluation helpers, feature-freeze check and `git diff --check`
  passed. Full backend typechecking and the entire repository suite were not run.
- Live API returned an evidence-backed two-listing comparison without location
  filters. The combined verified-Lagos example returned an honest empty result.
  A brand correction through the frontend API proxy excluded off-brand fuzzy
  matches instead of presenting them as Samsung products.
- Explicit slot corrections use the same eligibility recheck as comparison
  candidates. Tests also cover preserving verification as a search constraint
  rather than merely acknowledging it as a saved preference.

Existing Vite configuration and React test `act`/jsdom navigation warnings are
nonfatal. Catalogue evidence is still only as good as published metadata:
keyword/category matching is not independent product classification or proof of
fitness for a use case. Unsupported use-case attributes are not inferred.
