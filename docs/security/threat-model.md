# WMPC — Threat Model (STRIDE + Attack Trees)

**Artifact:** STEP 209 / STEP 229. **Date:** 2026-08-15.
**Scope:** WINDELS MarketPlace Community (WMPC) — the platform as built (backend
Express/TS + PostgreSQL 17 with FORCE RLS on 671 tenant tables, Next.js
frontend, React Native mobile, Bull/Redis workers, WhatsApp/Telegram commerce
channels, AI discovery surfaces).

> Method: STRIDE per component, then attack trees for the highest-risk flows.
> Every control named below is a REAL implemented mechanism (file references
> given); nothing is aspirational. Items that require external sign-off are
> marked **PENDING** and tracked in `PRODUCTION_READINESS.md` — this document
> never claims a control that was not built.

---

## 1. System decomposition (components)

| # | Component | Technology | Trust boundary |
|---|---|---|---|
| C1 | Web app | Next.js 14.2.35 (frontend) | Browser → API |
| C2 | Mobile app | React Native (mobile) | Device → API |
| C3 | API + workers | Express 4 / BullMQ (backend) | DMZ → data |
| C4 | PostgreSQL | 17.10, FORCE RLS | API → data |
| C5 | Redis | Bull queues | API → queue |
| C6 | Payment providers | Paystack/Flutterwave/Stripe/PayPal | API → external |
| C7 | Messaging channels | Meta WhatsApp / Telegram Bot API | External → API |
| C8 | AI/STT/LLM providers | external HTTP | API → external |
| C9 | Operators | SuperAdmin console | Human → API |

---

## 2. STRIDE analysis

### C1/C2 — Web & mobile clients
| Threat | Risk | Controls (implemented) |
|---|---|---|
| Spoofing | Fake device/impersonation | JWT access + refresh with rotation; OTP 2FA (`auth.service.ts`); tenant header `X-Tenant-ID` is an authority, never body-supplied (`tenant.middleware.ts`) |
| Tampering | Client-quoted prices/quantities | Checkout re-prices server-side from DB (`order.service.ts` `resolveOrderPricing`); coupons/promotions validated server-side |
| Repudiation | Deny placing order | `order_status_history`, `audit_log` tenant-stamped writes (`order.service.ts`) |
| Information disclosure | Leak another tenant's data | FORCE RLS with GUC-scoped transactions; every service write runs in `withTenantContext` (934 wrappers, census-pinned) |
| DoS | Request floods | `express-rate-limit`; multer 8 MB upload cap (`search.controller.ts`) |
| Elevation | Client claims admin | RBAC middleware `requirePermission`/`requireRoles` on every admin route |

### C3 — API / workers
| Threat | Risk | Controls |
|---|---|---|
| Spoofing | Forged webhook payloads | WhatsApp `x-hub-signature-256` HMAC + raw-body capture; Telegram `x-telegram-bot-api-secret-token`; payment `WebhookInboundEvent` idempotency |
| Tampering | Replay of a payment/order | Idempotency keys on orders (`idempotency_key` unique) and payment intents (`intent_key`); conditional `updateMany` claims with 409 on lost race |
| Info disclosure | Error details leak | Central `errorHandler` maps to safe codes/messages |
| DoS | Queue poisoning | Bull jobs try/catch best-effort; queue names without `:` (regression-fixed session 36) |
| Elevation | Worker writes cross-tenant | Jobs/workers run per-row tenant-scoped transactions (`escrowRelease.job`, `notification.worker`, … — phase-5a adoption, pinned) |

### C4 — PostgreSQL (highest value)
| Threat | Risk | Controls |
|---|---|---|
| Spoofing | Direct DB access as another tenant | `wmpc_runtime` role + `SET LOCAL ROLE` + GUC `app.tenant_id`; FORCE RLS on **671/671** tenant tables (verified count) |
| Tampering | Unstamped row injection | `withTenantId()` on every create path; WITH CHECK policy; **money-ledger rows are immutable** — corrections are compensating entries |
| Info disclosure | NULL-GUC read returns everything | Policy returns ZERO rows with no GUC; platform reads require explicit `SUPER_ADMIN` context (constructed directly, ambient-always-wins) |
| DoS | Heavy aggregate balance reads | Documented schema note: `gift_cards` balance is recomputed from ledger (auditable); watch-item for denormalization |
| Elevation | Owner-role bypass | FORCE closes the table-owner bypass; negative tests 20/20 (`two-tenant-negative-tests.mjs`) |

### C5 — Redis / queues
| Threat | Risk | Controls |
|---|---|---|
| Tampering | Queue injection | Bull job payloads are internal; enqueue sites fire-and-forget with try/catch |
| DoS | Queue outage | All queue calls are best-effort — an outage never breaks commerce (session-36 fix) |

### C6 — Payment providers
| Threat | Risk | Controls |
|---|---|---|
| Spoofing | Fake provider callbacks | Signature verification + `WebhookInboundEvent` idempotency; intents move state via guarded claims (SUCCEEDED gates money landing) |
| Tampering | Double-settle | `payment_intents.intent_key` unique; `settleCommissionForOrder` PENDING→PAID claim |
| Elevation | Gateway refund without adapter | `approveRefund` FAILS CLOSED with `GATEWAY_REFUND_REQUIRED` — never silently completes |

### C7 — WhatsApp / Telegram
| Threat | Risk | Controls |
|---|---|---|
| Spoofing | Attacker claims a number/user id | `IdentityFederation` mapping; **verified-identity required** for checkout/payment (`requireVerifiedIdentity` → 401); provisional accounts cannot pay |
| Info disclosure | Credentials in chat | Payment NEVER collects card details in chat — short-lived secure link to `/checkout/wa` / `/checkout/tg`; account-ownership enforced (403) |
| Tampering | Double-charge from resume | Resume only pays `wa:checkout:`/`wmpc_tg:`-prefixed PENDING orders; replay → 404 |

### C8 — AI surfaces
| Threat | Risk | Controls |
|---|---|---|
| Tampering | Malicious image upload → parser exploit | `sharp` re-encode to 8×8 grayscale (tiny surface); multer 8 MB cap; `INVALID_IMAGE` 400 |
| Info disclosure | AI invents products / leaks data | `assistantSearch` returns REAL ACTIVE rows only (never fabricated); visual index ACTIVE-only; RLS still applies to every read |
| DoS | Large audio uploads | STT provider call bounded; Web Speech API path client-side |

### C9 — Operators
| Threat | Risk | Controls |
|---|---|---|
| Elevation | SuperAdmin abuse | Audit log on every type-toggle/availability change (`product_type_availability_changed`), escrow admin actions (`recordAdminAudit`) |
| Spoofing | Impersonated admin | RBAC `SUPER_ADMIN`/`ADMIN` roles on all admin routes |

---

## 3. Attack trees (highest-risk flows)

### A. Steal another tenant's wallet/order data
```
1. Direct DB read as victim tenant
   ├── 1.1 Guess GUCs / connect as app role        → SET LOCAL ROLE wmpc_runtime required; FORCE RLS; no-GUC = 0 rows [BLOCKED]
   ├── 1.2 Exploit table-owner bypass               → FORCE closes owner bypass [BLOCKED]
   └── 1.3 SQL injection via API                    → Prisma parameterized queries; GUC sanitization [BLOCKED]
2. Impersonate victim in API
   ├── 2.1 Steal JWT                              → short-lived access + refresh rotation + 2FA [MITIGATED]
   ├── 2.2 Forge X-Tenant-ID                      → tenant middleware validates against tenants table [BLOCKED]
   └── 2.3 Reuse a bot payment link               → ownership check 403 [BLOCKED]
```

### B. Double-spend / double-charge a gift card or wallet
```
1. Concurrent redemption of same card
   └── 1.1 Both requests pass balance check       → conditional updateMany claim, loser gets 409 [BLOCKED — regression-tested]
2. Replay a paid order's entitlement dispatch
   └── 2.1 Re-invoke dispatch                     → idempotent anchors (order_id links, unique grants) → REPLAYED [BLOCKED]
3. Replay a wallet payment
   └── 3.1 Same idempotency key                   → returns original order; payment guarded PENDING→PAID claim [BLOCKED]
```

### C. Take over an account via WhatsApp/Telegram
```
1. Guess the linked account
   └── 1.1 Use a phone number alone               → requires IdentityFederation row + OTP verification [BLOCKED]
2. Pay someone else's bot order
   └── 2.1 Replay victim's checkout link          → authUserId must equal linked identity → 403 [BLOCKED]
```

---

## 4. Residual risks / PENDING items (honest)

| Item | Status |
|---|---|
| External penetration test / independent security audit | **PENDING** (`PRODUCTION_READINESS.md` §5a) |
| PCI SAQ-A + ASV scan (card acceptance) | **PENDING** (needs live provider credentials) |
| NDPR/DPO + sub-processor DPAs | **PENDING** (needs provider selection) |
| CI/CD pipeline execution (`.github/workflows/`) | **PENDING** (`workflows: write` permission) |
| SBOM signing (artifact attestation) | **PENDING** — SBOM generation is DONE (`docs/sbom/wmpc-sbom.json`); signing key not yet provisioned |
| Mobile app security (App Store review, binary hardening) | not yet exercised |

## 5. References (all real files)

- Tenant isolation & FORCE RLS: `docs/ops/force-rls-cutover-plan.md`, `scripts/force-rls-cutover.sql`, `tests/tenantIsolationTenantContextAdoption.test.ts` (934-wrapper census)
- Money-path integrity: `src/services/escrow.service.ts`, `wallet.service.ts`, `giftCardPlatform.service.ts`, `refund.service.ts` (guarded claims, immutable ledger)
- Bot commerce security: `src/services/whatsapp/whatsApp.shopping.service.ts` (`resumeWmpcCheckout`), `telegram/telegram.shopping.service.ts`
- Webhook security: `src/services/whatsapp/whatsApp.webhook.service.ts`, `paymentIntentEngine.service.ts`
- AI discovery: `src/services/aiRecommendation.service.ts`, `imageSearch.service.ts`
- SBOM: `docs/sbom/wmpc-sbom.json` (CycloneDX 1.5, 2,513 components)
- Diagrams: `docs/diagrams/` (ER / DDD / C4 / sequence)
