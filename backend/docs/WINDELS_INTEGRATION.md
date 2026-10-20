# WMPC WINDELS AI OS Integration Gateway (Session 34)

> WINDELS is the **intelligence/orchestration layer**. WMPC is the **commerce
> and financial execution layer**. WINDELS communicates ONLY through this
> authorized integration gateway — it never has direct PostgreSQL/Redis,
> ledger/wallet, payment-provider, gift-card or settlement access.

OpenAPI spec: [`windels.openapi.yaml`](./windels.openapi.yaml)

---

## 1. Architecture

```
WINDELS AI OS  ─┐
AI Commerce Agent│
Commerce Tools   │
WINDELS Connector│
                 ▼
      HTTPS / API  (client_credentials → Bearer service JWT)
                 ▼
┌───────────────────────────────────────────────┐
│  WMPC INTEGRATION GATEWAY  /api/v1/integrations/windels │
│  · Service auth (M2M JWT)  · Capability authorization   │
│  · Rate limiting          · Audit logging               │
│  · Idempotency            · Correlation (request/correlation id) │
└──────────────────┬──────────────────────────────────────┘
                   ▼
          EXISTING WMPC SERVICES
   Catalog · Search · Cart · Checkout · Geo-Billing
   Payments · Gift Cards · Orders · Tracking · Refunds
```

Events flow back (WMPC → WINDELS) via the existing BullMQ `events` queue →
HMAC-signed delivery to the configured WINDELS webhook, with retry + dead-letter.

## 2. Authentication (Machine-to-Machine)

1. Super Admin registers the WINDELS service:
   `POST /api/v1/integrations/windels/admin/register`
   - Creates a long-lived `client_secret` stored **encrypted** in the existing
     WMPC `SecretEntry` store (AES-256 via the existing secrets-management
     service — never in source, DB plaintext, logs or responses).
   - The client_id and granted capabilities (safe set) are stored in
     `PlatformSetting`.
2. WINDELS exchanges credentials for a **short-lived service JWT**:
   `POST /api/v1/integrations/windels/auth/token`
   body `{ client_id, client_secret, grant_type: "client_credentials" }`
3. WINDELS sends `Authorization: Bearer <service_token>` on every call.

The token carries a scoped `scope` claim. **Protected capabilities are never
grantable** through this integration: `ledger:write`, `wallet:write`,
`settlement:write`, `payment_verification:override`, `admin:*`,
`inventory:write`, `orders:create_paid`, `refund:execute`.

## 3. Authorization (Capabilities)

| Capability | Endpoints |
|---|---|
| `catalog:read` | `GET /catalog/products/:id`, `GET /catalog/products/:id/inventory` (read-only) |
| `search:read` | `GET /catalog/search` |
| `cart:read` | `GET /cart` |
| `cart:write` | `POST/PATCH/DELETE /cart/...`, `DELETE /cart` |
| `checkout:create` | `POST /checkout`, `POST /payment/initiate` |
| `checkout:read` | `GET /checkout/:orderId`, `POST /checkout/:orderId/refresh` |
| `payment_methods:read` | `GET /payment/methods` |
| `payment_status:read` | `GET /payment/status` |
| `giftcard:validate` | `GET /gift-cards/validate`, `GET /gift-cards/transactions` |
| `giftcard:apply` | `POST /gift-cards/apply` |
| `orders:read` | `GET /orders...` |
| `tracking:read` | `GET /orders/:orderId/tracking` |
| `refund:request` | `POST /refunds`, `GET /refunds/:orderId` |
| `orders:cancel_request` | `POST /orders/:orderId/cancel` (request only — WMPC state machine executes) |
| `customer_context:read` | `GET /customer/context` |
| `events:receive` | (outbound event delivery) |

WMPC independently verifies tenant + user + resource ownership. A
WINDELS-supplied `user_id` is validated against the WMPC user registry and
resource ownership before any operation returns data.

## 4. Request / Response Contract

- Every request may carry: `X-Windels-Request-Id`, `X-Windels-Correlation-Id`,
  `X-Tenant-ID`, `X-Windels-User-Id`.
- State-changing endpoints (`POST /checkout`, `POST /payment/initiate`,
  `POST /gift-cards/apply`, `POST /orders/:orderId/cancel`, `POST /refunds`)
  accept an **`Idempotency-Key`** header. The same key retried within the
  30-minute window replays the cached result **without repeating the side
  effect** (`meta.replayed: true`). Underlying services add DB-level guards
  (unique order `idempotency_key`, payment-intent replay on 409, refund
  dedupe, gift-card ledger) so protection survives a gateway restart.
- Every response carries `request_id` and `correlation_id` in `meta`.
- Responses return DTOs, **never** raw ORM/database structures.
- Standardized error codes:

```
UNAUTHORIZED · FORBIDDEN · RESOURCE_NOT_FOUND · PRODUCT_UNAVAILABLE
OUT_OF_STOCK · INVALID_CART · CHECKOUT_EXPIRED · PAYMENT_FAILED
PAYMENT_PENDING · PAYMENT_NOT_VERIFIED · ORDER_NOT_FOUND
GIFT_CARD_INVALID · GIFT_CARD_INSUFFICIENT_BALANCE · RATE_LIMITED
IDEMPOTENCY_CONFLICT · WMPC_INTERNAL_ERROR · INVALID_REQUEST
```

## 5. Security & Financial Integrity (Non-Negotiable)

- **WINDELS never determines the final payable amount.** Checkout totals come
  from the authoritative WMPC checkout engine (price + qty + discounts +
  coupons + tax + shipping + fees + currency).
- **Payment is never verified from a client claim.** There is NO endpoint that
  accepts "I paid" / a screenshot / a client confirmation. Payment becomes
  successful only through the provider webhook → signature verification →
  intent verification → WMPC ledger → order paid state. `GET /payment/status`
  only reads authoritative state; a fake success is reported `verified: false`.
  A supplied `intentKey` is not an authorization credential: the intent's
  persisted customer and linked order must belong to the verified acting user,
  and when both `intentKey` and `orderId` are sent they must identify the same
  intent/order pair.
- **Gift-card transaction history respects assigned ownership.**
  `GET /gift-cards/transactions` requires the verified acting user to match an
  assigned card's `owner_id`; an unassigned bearer card retains code-based
  access. Knowing the code alone does not authorize reading an assigned card's
  transaction history.
- **No ledger/wallet/settlement writes.** WINDELS cannot create financial
  records or trigger settlements. Refund *requests* are allowed; refund
  *execution* stays WMPC-controlled.
- **Inventory** is read-only for WINDELS; changes happen only through WMPC
  order workflows.
- **Gift cards**: validate / check balance / apply all go through the WMPC
  gift-card ledger. Secrets are never exposed.

## 6. Audit Logging (spec §34)

Every gateway operation is written to the existing WMPC `auditLog` —
including the actor service, client id, acting user, action
(`WINDELS_CHECKOUT_CREATE`, `WINDELS_PAYMENT_INITIATE`,
`WINDELS_GIFTCARD_APPLY`, `WINDELS_REFUND_REQUEST`,
`WINDELS_ORDER_CANCEL`, `WINDELS_CART_*`, …), resource, request id,
correlation id and result. Audit is best-effort and never blocks commerce,
and secrets are never logged.

## 7. Events (WMPC → WINDELS)

Publishing reuses the existing WMPC BullMQ `events` queue (no second event
bus). Delivery is HMAC-signed against the configured `WebhookGateway`
(`WINDELS_AI_OS`) secret, with:

- Event id + **idempotency** (a duplicate event is not re-delivered)
- **Retry + exponential backoff** (BullMQ) and **dead-letter** handling
- Audit rows in `WebhookInboundEvent` (`provider='windels'`) with
  `PROCESSED / PENDING / FAILED / DLQ` status
- Admin **replay** of pending events

Event types: `payment.created|pending|completed|failed|refunded`,
`checkout.created|completed`, `order.created|updated|shipped|delivered|cancelled`,
`giftcard.applied`, `refund.completed`, `inventory.updated`,
`shipment.updated`, `settlement.updated`.

The gateway publishes the events its own flows trigger: `checkout.created` +
`order.created` (checkout creation), `payment.created` (payment initiation),
`order.cancelled` (cancellation request), `giftcard.applied` (redemption) and
`refund.completed` (refund request). Payment lifecycle events
(`payment.completed|failed|refunded`, order shipped/delivered) originate from
the existing WMPC payment/fraud/financial event consumers — the gateway reads
their authoritative state rather than re-deriving it.

Delivery: `POST <WINDELS endpoint>` with headers
`X-WMPC-Signature: sha256=<HMAC(body)>` and `X-WMPC-Event-Id`.

## 7. Rate Limiting

Per-category limits using the existing `express-rate-limit` infrastructure:
token 100/15m, search 120/min, cart 90/min, checkout 30/min, payment 30/min,
gift-card 40/min. Financial operations are stricter.

## 8. Idempotency

Mutating endpoints accept `idempotencyKey`:
- `POST /checkout` — orders are created via WMPC's idempotent `createOrder`
  (same key returns the original order).
- `POST /payment/initiate` — payment intent key is idempotent (replay returns
  the existing intent, never a duplicate).

## 9. Audit

Every sensitive action (search, cart read/modify, checkout, payment query/
initiate, gift-card op, order access, refund request) is recorded in the
existing `AuditLog` with actor, WINDELS service, user, action, resource,
timestamp, request id, result and failure reason. Secrets are never logged.

## 10. Setup (Super Admin)

```bash
# 1. Register the WINDELS service identity (returns client_id; secret is encrypted server-side)
curl -X POST http://localhost:5000/api/v1/integrations/windels/admin/register \
  -H "Authorization: Bearer <super_admin_jwt>" \
  -H "Content-Type: application/json" \
  -d '{"capabilities":["catalog:read","search:read","cart:read","cart:write","checkout:create","checkout:read","payment_methods:read","payment_status:read","giftcard:validate","giftcard:apply","orders:read","tracking:read","customer_context:read","refund:request","events:receive"]}'

# 2. Configure the WINDELS outbound event webhook
curl -X POST http://localhost:5000/api/v1/integrations/windels/admin/webhook \
  -H "Authorization: Bearer <super_admin_jwt>" -H "Content-Type: application/json" \
  -d '{"url":"https://windels.example.com/events","events":["order.created","payment.completed"]}'

# 3. WINDELS exchanges credentials for a short-lived service token
curl -X POST http://localhost:5000/api/v1/integrations/windels/auth/token \
  -H "Content-Type: application/json" \
  -d '{"client_id":"<client_id>","client_secret":"<client_secret>","grant_type":"client_credentials"}'
```

## 11. Status

Backend integration complete and verified: `tsc` build clean, ESLint clean,
**1083 backend tests passing** (99 files) including 28 new WINDELS tests
(capability/security boundary, standardized error contract, event-signature
verification, and an end-to-end gateway flow with mocked WMPC services:
search → product → cart → checkout authoritative total → payment initiate →
payment status (fake "paid" rejected) → gift card → order → tracking → refund
→ customer context, plus cross-user ownership denial).

Requires the standard WMPC Postgres + Redis runtime and the WINDELS endpoint to
go live (not present in this sandbox). See `tests/windels.core.test.ts` and
`tests/windels.gateway.test.ts` and the OpenAPI spec.
