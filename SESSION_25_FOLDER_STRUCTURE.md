# Session 25 — Part XXII Batch 2: Gift Card Platform Deep Polish (Steps 281–290, v4.6 + v4.8) — Folder/File Structure

**Global Rule Compliance:** structure shown before code. Steps 281–290 vertical slices were delivered in Session 21; this session completes the platform with **Step 290 v4.8 merchant onboarding** (the explicit checklist item "External Gift Card Payment Integration operational: merchant onboarding, sandbox/production separation, payment states, settlement, webhooks, fraud checks") + Batch 2 deep-polish panels over all 10 steps.

## 1. Backend — Prisma schema (additive, 592 → 593 models)

| Model | Purpose |
|---|---|
| `GiftCardMerchantOnboarding` (merchant_id unique, business_name, contact_email, status PENDING_DOCS/SANDBOX/PRODUCTION/REJECTED, sandbox_key/production_key/webhook_secret, approved_by/at) | v4.8 Step 290 merchant onboarding — sandbox/production separation with distinct keys + webhook HMAC secret + approval trail |

Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service / controller / routes (extended)

| File | Action | Additions |
|---|---|---|
| `backend/src/services/giftCardPlatform.service.ts` | EDIT | Pure: `ONBOARDING_STATUSES`, `onboardingProgress` (pct/next/complete), `sandboxProductionState` (NONE/SANDBOX/PRODUCTION/BOTH + note), `keysRotated` (due/daysLeft). Prisma: `createOnboarding` (unique merchant), `updateOnboardingStatus` (SANDBOX→sb key, PRODUCTION→pk + webhook secret + approval), `listOnboardings`. |
| `backend/src/controllers/giftCardPlatform.controller.ts` | EDIT | +3 handlers (createOnboarding, updateOnboarding, listOnboardings) |
| `backend/src/routes/giftCardPlatform.routes.ts` | EDIT | +POST /onboardings, PATCH /onboardings/:id/status, GET /onboardings (25 gift-card routes total) |

## 3. Frontend — `GiftCardPlatformManager.tsx` Batch 2 panels

| Panel | Covers |
|---|---|
| Lifecycle & generation types & security | 282 state machine + 281 card types (16) + 286 security checks (velocity/device/IP/geo, Fraud Step 10 reuse) |
| Distribution • wallet • redemption • analytics | 283 channels + scheduled delivery, 284 balance/partial/combine/Apple-Google Wallet, 287 payment states + refund-to-card, 289 redemption rate/liability/breakage |
| **Merchant onboarding (Step 290 v4.8)** | start onboarding → advance PENDING_DOCS→SANDBOX→PRODUCTION with progress bars + environment state (BOTH/SANDBOX/PRODUCTION) + webhook secret + key rotation |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session25Expanded.test.ts` | NEW | 4 pure tests: statuses, onboardingProgress pct/next/complete, sandboxProductionState separation (NONE/SANDBOX/PRODUCTION/BOTH), keysRotated due/daysLeft |
| `GIFT_CARD_PLATFORM.md` | NEW | The 10 steps + v4.8 merchant onboarding flow + API surface |
| `SESSION_25_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 25 — final session entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **584 passing (53 files)**, +4 new
- `cd frontend && npm run build` — Next build ✅ (149 static pages)
- `npm run typecheck` + `npm run lint` (root) ✅
