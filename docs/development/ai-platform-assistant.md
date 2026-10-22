# Platform assistant (Session 40)

One assistant, one backend, one set of rules. The assistant is wired into the
existing interface (search page panel + mobile Assistant screen + the existing global
agent chat); it does **not** replace the search bar and there is no second chatbot
stack: it reuses `aiAgent.service.ts`, `aiAgentRuntime.service.ts` and the existing
`ai_copilot_sessions` storage.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/ai/assistant/health` | public | runtime availability (model present?) |
| POST | `/api/v1/ai/assistant/public/turn` | public | read-only discovery, no account data, no history |
| POST | `/api/v1/ai/assistant/turn` | auth | context-aware turn with tools, permissions and confirmation |
| GET | `/api/v1/ai/assistant/sessions` | auth | caller's own sessions |
| GET | `/api/v1/ai/assistant/sessions/:id` | auth | caller's own messages (ownership enforced) |
| POST | `/api/v1/ai/assistant/sessions/:id/messages/:messageId/confirm` | auth | explicit confirmation of a prepared action |
| DELETE | `/api/v1/ai/assistant/history?days=` | auth | retention purge (1–365 days, default 90) |
| POST | `/api/v1/ai/assistant/retention/purge` | ADMIN+ | scheduled retention sweep |

A turn returns `{ answer, intent, permission, groups{products,services,providers,bookings,comparison},
actions[], requiresConfirmation, pendingApproval, fallbackSearch, grounding, runtime, blocked? }`.

## Permission model (READ / RECOMMEND / PREPARE / EXECUTE / ESCALATE)

| Role | Allowed | Confirmation | Restricted |
| --- | --- | --- | --- |
| CUSTOMER | READ, RECOMMEND, PREPARE, EXECUTE, ESCALATE | every EXECUTE | wallet mutations, refund approval, role/permission changes, order status overrides |
| VENDOR | same | every EXECUTE | wallet mutations, refund approval, role changes, payment-verification bypass |
| ADMIN / SUPER_ADMIN / CONTROL_ADMIN | same | every EXECUTE | wallet balance changes, self-approved permissions, payment-verification bypass |
| unknown / anonymous | READ, RECOMMEND | n/a | all writes (no escalation path) |

Tool tiers: `services.search` READ, `services.compare` RECOMMEND,
`bookings.list`/`account.summary` READ, `service.booking_prepare` and
`service.listing_prepare` EXECUTE (approval required), `support.escalate` ESCALATE.

## Grounding rules (nothing invented)

1. Every recommendation comes from `searchDiscovery()` — the **same** function the
   search bar uses, with the same ACTIVE-only, tenant and location rules.
2. Answers are validated with `validateGroundedAnswer()`: any `₦` amount or
   availability claim that is not present in the tool results is rejected and the
   deterministic answer (built only from real rows) is used instead.
3. If no model runtime is configured the assistant still answers — deterministically
   from the same rows. `runtime.available=false` is surfaced to the client as
   "grounded on live data".
4. It never asserts order status, payment status, credentials or ratings that the
   business APIs did not return; unverified credentials are labelled unverified.

## Consequential actions

- A booking is **prepared** as a plan; the plan is stored on the message and
  `pendingApproval=true` is returned. Nothing is written until
  `POST …/confirm`, which runs the same tools with `approved=true` and revalidates
  the slot server-side (a taken slot returns 409, never a duplicate).
- A booking request with no resolvable slot reports `pendingApproval=false` with
  guidance ("tell me a day and time"), so the UI never shows a phantom confirmation.
- Blocked intents (`money movement`, `financial approval`, `access control`,
  `security bypass`) short-circuit **before** any tool runs: `permission=ESCALATE`,
  `blocked.reason` set, no session is created, and the client shows an escalation
  instead of an action.
- The assistant cannot call wallet endpoints at all; money remains ledger-backed and
  human-gated.

## Context, history and privacy

- Context is derived from the current screen (`assistantContextFromPath`:
  `/services/listings/:id` → SERVICE_LISTING, `/search` → SEARCH, `/products/:id` →
  PRODUCT, `/stores/:id` → VENDOR_PROFILE, `/dashboard/vendor` → VENDOR_DASHBOARD,
  `/` → HOME) and passed with every turn.
- Follow-up refinement works through session history (`aiAgent.service.ts` replays
  the session's own messages).
- History is per-user and tenant-scoped (`ai_copilot_sessions` is FORCE RLS);
  cross-user reads return 404. Anonymous turns are stateless and receive no account
  data. Default retention is 90 days with an explicit purge endpoint.

## Client entry points

- **Web search page** – `PlatformAssistantPanel` (answers, labelled groups, actions,
  explicit Confirm button, escalation notice, "search normally instead").
  `/search?ai=1&q=…` still deep-links into it.
- **Mobile** – `AssistantScreen` (same contract, same confirm gate), reachable from
  the Search screen tools; a failing/expired token falls back to the public turn.
- **Graceful fallback** – network/assistant failure keeps the normal search bar and
  catalogue untouched and shows a "use normal search" action.

## Tests

- `tests/aiPlatformAssistant.test.ts` (25, DB-free): permission ladder for every role,
  blocked intents, screen/context mapping, slot parsing incl. provider timezone,
  grounding acceptance/rejection, deterministic fallback text.
- `tests/professionalServicesDiscoveryDb.test.ts` (3 assistant cases, real PostgreSQL):
  answer grounded in the seeded listing price (no invented price), wallet/permission
  refusal before tools, booking prepared → confirm → exactly one appointment.
- Manual end-to-end smoke during development (`appointments` row 1, product 21,
  slot `2026-10-23T10:00:00Z`) — see the acceptance doc.

## Known limitations

- No streaming responses (the panel waits for the full grounded turn).
- Image understanding is only wired for product image search; the assistant does not
  yet accept an image attachment of its own.
- Vendor drafting (`service.listing_prepare`) produces a draft; publishing still
  happens in the vendor dashboard so prices/categories are validated by the listing
  API, not by the model.
- The model is optional by design; when absent, answers are deterministic and shorter.
