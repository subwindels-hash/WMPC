# WINDELS AI OS Integration — Stage 2 Final Report (WMPC Side)

Date: 2026-08-12 · Branch: `arena/019ff7cb-shop`
Contract docs: [`WINDELS_INTEGRATION.md`](./WINDELS_INTEGRATION.md) · OpenAPI: [`windels.openapi.yaml`](./windels.openapi.yaml)

---

## 1. WMPC architecture audited

Audited against the Stage 2 checklist before modifying anything. Findings (EXISTING→REUSE / PARTIAL→COMPLETE / MISSING→BUILD):

| Area | Status | Action |
|---|---|---|
| API gateway, auth (JWT), RBAC, tenants, rate limiting | EXISTING | REUSE (`auth.middleware`, `rbac.middleware`, `rateLimit`, `tenant.middleware`) |
| Catalog / search / inventory / vendors | EXISTING | REUSE (`search.service`, `product.service` — read-only adapters) |
| Cart | EXISTING | REUSE (`CartSession` + `cartRecovery.upsertActiveCart` — ONE authoritative cart) |
| Checkout / pricing / discounts / coupons / taxes / shipping | EXISTING | REUSE (`order.service.createOrder` computes authoritative totals; WINDELS submits nothing authoritative) |
| Payment intents / providers / Geo-Billing / currency | EXISTING | REUSE (`paymentIntentEngine.service`) — gateway only initiates + reads |
| Payment verification + provider webhooks | EXISTING | REUSE — verification lives in the WMPC payment engine webhook pipeline; gateway never trusts client claims |
| Gift cards | EXISTING | REUSE (`giftCardPlatform.service.redeemCard` — authoritative gift-card ledger) |
| Ledger / vendor wallet / receivables / settlement | EXISTING | PROTECTED — no gateway write capability exists (spec §24–26) |
| Orders / fulfillment / tracking / refunds | EXISTING | REUSE (`order.service`, `refund.service`, `Shipment`) |
| Events / queue / webhooks / audit logs | EXISTING | REUSE (BullMQ `events` queue, `WebhookGateway`, `WebhookInboundEvent`, `auditLog`) |
| Idempotency | PARTIAL | COMPLETE — gateway `Idempotency-Key` replay layer + existing DB unique guards |
| Secrets management | EXISTING | REUSE (`secretsKeyManagement` `SecretEntry` AES-256) |
| WINDELS integration | PARTIAL | COMPLETE — audit/events/inventory/refresh/cancel/idempotency gaps closed (see §3) |

No commerce, payment, ledger, wallet, gift-card or settlement system was duplicated.

## 2. Existing systems reused

`search.service` · `product.service` · `cartRecovery.service` · `order.service` · `paymentIntentEngine.service` · `giftCardPlatform.service` · `refund.service` · `secretsKeyManagement.service` · `adminAudit.service` · BullMQ `events` queue · `WebhookGateway`/`WebhookInboundEvent` · `auditLog` · express `rateLimit` · `withTenantContext` RLS posture.

## 3. New integration modules created

`backend/src/services/windels/` — `constants.ts` (identity, capabilities, protected ops, event types, error codes, headers), `auth.service.ts` (register/issue/verify M2M JWT), `gateway.service.ts` (commerce adapters + DTOs), `events.service.ts` (publish/deliver/HMAC/retry/replay/health), `errors.ts` (error contract). Plus `middleware/windels.auth.middleware.ts`, `controllers/windels.controller.ts`, `routes/windels.routes.ts`, `queue/windels.events.worker.ts`.

**Stage 2 additions (this pass):**
- `GET /catalog/products/:id/inventory` — read-only inventory DTO (§9).
- `POST /checkout/:orderId/refresh` — authoritative snapshot + renewed expiry (§12).
- `POST /orders/:orderId/cancel` — cancellation **request** through the WMPC order state machine (§23).
- `Idempotency-Key` header contract + gateway replay store on all state-changing endpoints (§31).
- `auditGatewayOperation` — per-operation audit rows (actor service, client id, user, action, resource, request/correlation ids, result) (§34).
- Event publication wired into gateway flows: `checkout.created`, `order.created`, `payment.created`, `order.cancelled` (+ existing `giftcard.applied`, `refund.completed`) (§28).
- `orders:cancel_request` capability added to the safe grantable set (§3/§23).

## 4. API endpoints

`POST /auth/token` · `GET|POST /catalog/search|products/:id|products/:id/inventory` · `GET|POST|PATCH|DELETE /cart…` · `POST /checkout` · `GET /checkout/:orderId` · `POST /checkout/:orderId/refresh` · `GET /payment/methods` · `POST /payment/initiate` · `GET /payment/status` · `GET /gift-cards/validate` · `POST /gift-cards/apply` · `GET /gift-cards/transactions` · `GET /orders…` · `POST /orders/:orderId/cancel` · `POST /refunds` · `GET /refunds/:orderId` · `GET /customer/context` · admin: `POST /admin/register|webhook|replay` · `GET /admin/profile|health`.

## 5. Authentication

First-party service identity `WINDELS_AI_OS` (`FIRST_PARTY_SERVICE`, `ACTIVE`). Client credentials (`client_id` + `client_secret`) exchange → short-lived scoped JWT (`issuer: wmpc`, `audience: wmpc-service`, 15-min expiry). Secret stored AES-256-encrypted in the existing `SecretEntry` store. Never in source, logs or responses.

## 6. Authorization

Per-route capability checks (`requireCapability`). Grantable set: `catalog:read`, `search:read`, `cart:read|write`, `checkout:create|read`, `payment_methods:read`, `payment_status:read`, `giftcard:validate|apply`, `orders:read`, `tracking:read`, `customer_context:read`, `refund:request`, `orders:cancel_request`, `events:receive`. **Never grantable**: `ledger:write`, `wallet:write`, `settlement:write`, `payment_verification:override`, `admin:*`, `inventory:write`, `orders:create_paid`, `refund:execute`. WINDELS-supplied user/tenant ids are validated against the WMPC registry; resource ownership is enforced per operation.

## 7–13. Product / Cart / Checkout / Payment / Gift card / Order / Tracking integrations

All implemented as thin adapters over the authoritative services (see `windels.gateway.service.ts`). Checkout totals are WMPC-calculated; payment status is read-only; gift cards run on the WMPC redemption ledger; orders/tracking are ownership-scoped.

## 14. Event / webhook implementation

`publishWindelsEvent` → `WebhookInboundEvent` audit row → BullMQ `events` queue (`windels:event:*`, 5 attempts, exponential backoff, dead-letter) → HMAC-signed `POST` to the `WebhookGateway(WINDELS_AI_OS)` endpoint with `X-WMPC-Signature` + `X-WMPC-Event-Id`. Duplicate publishes are no-ops; admin replay + health endpoints exist.

## 15. Idempotency

Gateway-level `Idempotency-Key` replay (30-min TTL, `meta.replayed`) plus DB-level unique guards (order `idempotency_key`, payment-intent 409 replay, refund dedupe, gift-card ledger).

## 16. Security

No DB credentials, no direct ledger/wallet/settlement/provider access from WINDELS; capability clamp on registration; protected-capability guard; HMAC delivery signing; payment verification read-only; uploads/params validated with zod.

## 17. Audit

`auditLog` rows for registration, webhook config, and every gateway commerce operation (`WINDELS_CHECKOUT_CREATE`, `WINDELS_PAYMENT_INITIATE`, `WINDELS_GIFTCARD_APPLY`, `WINDELS_REFUND_REQUEST`, `WINDELS_ORDER_CANCEL`, `WINDELS_CART_*`), with actor service + user + action + resource + request/correlation ids + result. Best-effort, secrets never logged.

## 18. OpenAPI documentation

`backend/docs/windels.openapi.yaml` — 29 paths, all new endpoints included, `Idempotency-Key` parameter and conflict response documented. YAML validated. `backend/docs/WINDELS_INTEGRATION.md` updated to match.

## 19–21. Tests created / passed / failed

- Created: `tests/windels.core.test.ts` (15), `tests/windels.gateway.test.ts` (22), `tests/windels.stage2.test.ts` (12) → **49 WINDELS tests, all passing**.
- Updated census pins consciously (adoption 861→862, audit sites 31→32, `STAMPS_BATCH.md`).
- **Full backend suite: 1697 passed / 0 failed** (31 skipped files are pre-existing).
- Failed during development (then fixed): 4 initial stage2 contract mismatches (doc path, comment-string, event-call spelling, OpenAPI path convention).

## 22. Existing WMPC regressions

None. Full suite green after census pin updates; frontend untouched this pass.

## 23. End-to-end WINDELS → WMPC test result

The gateway test suite drives the full lifecycle through **real service functions** (search → product → cart → checkout (WMPC-computed total) → payment initiation → payment status (fake "paid" rejected, `verified:false`) → gift card validate/apply → refund request → tracking → customer context) with faked persistence, plus ownership (User B blocked from User A's payment), idempotency replay, event publication and HMAC verification. **Live provider-webhook E2E against staging Postgres/Redis/payment sandboxes is pending environment availability** (this sandbox has no Docker/PostgreSQL/Redis); the lifecycle seams are verified at the unit/contract level and the pipeline reuses the existing payment engine unchanged.

## 24. Remaining issues

- Pre-existing (not introduced here): `nigerianService.service.ts:910` typecheck error.
- Staging-infra E2E run (real DB + provider sandbox webhook) when an environment is available.
- `POST /marketplace/rfq` seam from the homepage variants remains a documented frontend seam (unrelated module).

## 25. Production-readiness status

**CERTIFY-PENDING-STAGING.** All 25 Stage 2 Definition-of-Done items are implemented and unit/contract-tested; the only open item is the live staging E2E + provider-webhook verification, which requires infrastructure unavailable in this sandbox. No duplicate authoritative commerce/financial systems exist, and existing WMPC functionality remains intact.
