# AI assistant reliability improvements — 2026-11-22

This is a focused maintenance update to existing assistant paths. It adds no
models, endpoints, schema changes, financial tools, or autonomous permissions.

## Behavior changes

- `more options` raises the catalogue result limit without silently clearing
  budget, location, stock, verified-vendor, or other explicit constraints.
- Contextual catalogue requests (`more options`, `try again`, price feedback,
  comparisons) are not reinterpreted as names of unrelated website content after
  retrieval. For example, `more options` must not become a shipping-help article.
- The model-output guard and evaluation helpers share structured monetary checks.
  An amount must match a full monetary field with the matching currency, rather
  than a substring of an ID, description, or larger price. Common explicit
  currency codes and NGN/USD/GBP/EUR symbols are recognized; legacy records
  without currency retain the NGN default. Structured stock counts are checked
  too. This is a conservative guard, not a full semantic factuality proof: it
  does not establish which item a sentence's price refers to.
- Native inference deadlines cover both headers and JSON body consumption.
  Invalid responses become typed runtime-unavailable errors, preserving existing
  deterministic fallbacks. Requests are not automatically replayed.
- Runtime readiness checks inspect the Ollama model inventory for the configured
  model (including exact tags), with a maximum three-second deadline. An omitted
  tag is equivalent to `:latest`. Installed-model readiness is not an inference
  benchmark or a guarantee that the model can load within hardware limits.
- The floating chat no longer automatically repeats rate-limited POSTs. It honors
  `Retry-After` seconds or HTTP dates, shows a countdown, and enables an explicit
  retry after the cooldown. Missing/invalid headers use five seconds. The input
  handler also prevents bypassing the cooldown via form submission.

## Validation

Run from `backend`, with one worker to avoid memory contention with the preview:

```sh
npx vitest run tests/aiInferenceReliability.test.ts tests/assistantGrounding.test.ts tests/assistantFeedbackLoop.test.ts tests/aiPlatformAssistant.test.ts tests/aiAgentRuntime.test.ts tests/assistantConversation.test.ts tests/assistantPersonalization.test.ts tests/aiWorkforceOrchestration.test.ts tests/aiAgentAutonomy.test.ts --maxWorkers=1
npx vitest run tests/assistantEvaluation.test.ts --maxWorkers=1
```

Run from `frontend`:

```sh
npx vitest run tests/components/GlobalAiAgentChat.test.tsx tests/components/PlatformAssistantPanel.test.tsx tests/components/WebsiteContentAssistantCards.test.tsx --maxWorkers=1
npm run typecheck
```

Changed files also pass targeted ESLint. Native inference and evaluation helpers
pass a targeted strict TypeScript check. Full backend typechecking and the entire
repository test suite are not part of this verification.

## Runtime requirement

No local language model was installed by this update. To enable model-generated
answers, operators still need the private Ollama runtime and configured model
specified by `WMPC_AI_BASE_URL` and `WMPC_AI_MODEL`. Existing grounded catalogue
and deterministic answers remain available without it. No public external model
provider has been introduced.
