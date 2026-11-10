# Integration Reliability Review (Task 3) — 2026-11-05

Scope: payment providers, delivery providers, gift-card merchant/reseller APIs, messaging webhooks. **No external provider was contacted and no production credential was read, rotated or modified.** Evidence is code review plus existing test suites; provider-side behaviour is NOT TESTED.

## Delivery providers
- **Authentication configuration:** provider credentials are stored AES-256-GCM-sealed (`backend/src/services/delivery/credentials.ts`, domain-separated key from `DELIVERY_CREDENTIALS_KEY` or HKDF of the app secret). Admin APIs return only masked field names (`maskCredentialFields`); plaintext leaves the module only into an adapter call.
- **Request validation:** outbound/inbound payloads are adapted per provider (`backend/src/services/delivery/adapters/genericHttp.ts`, `backend/src/services/delivery/adapters/manual.ts`, `backend/src/services/delivery/adapters/sandbox.ts`); webhook handler resolves the provider first and refuses providers without webhook capability (`409 DELIVERY_WEBHOOK_UNSUPPORTED`).
- **Duplicate-event handling:** webhooks are persisted before processing; a UNIQUE `dedupe_key` (`provider:eventRef`, falling back to payload hash) makes retries idempotent. Invalid-signature attempts are stored under a separate `invalid:` dedupe namespace so they cannot poison the legitimate event's key — a deliberate anti-blocking design.
- **Error handling:** signature verification uses HMAC with `timingSafeEqual` (`genericHttp.ts:360-378`); missing secret fails closed (`webhook_secret_not_configured`). Invalid signatures → stored as evidence, then `401 DELIVERY_WEBHOOK_SIGNATURE_INVALID`. Unmatched tracking references are stored, not dropped.
- **Credential management:** rotation = re-seal via admin service (`credentials_updated_at` stamped). Legacy plaintext courier configs from the older `/logistics` surface may still exist in the database — redaction is enforced at the API, but **historical secret audit/rotation is NOT TESTED** and remains an open operations task.
- **Test coverage:** `deliveryWorkflow.db.test.ts` covers webhook signature rejection/acceptance and replay dedupe (currently blocked by the pre-existing sequence-grant fixture failure, F-07); `deliveryEngine.test.ts` covers pricing invariants offline.

## Payment providers
- **Authentication/signature:** gateway webhooks are verified through the adapter before any state trust (`paymentExecution.service.ts:568`, `paymentGateway.service.ts:349`).
- **Duplicate-event handling / validation:** extensive existing RLS DB suites (`paymentWebhookRlsDb`, `paymentGatewayWebhookRlsDb`, `paymentIntent*`, `paymentAndSettlementHttpApiRlsDb`) cover webhook processing, idempotent intent creation and reconciliation cases. These suites were not re-run in this maintenance pass — **coverage exists; fresh execution evidence is NOT CLAIMED here**.
- **Credential management:** gateway secrets are environment/secret-store configuration; no credential material appears in route responses (admin surfaces select non-secret fields). Rotation procedure is provider-console + env redeploy — **not rehearsed**.

## Gift-card merchant & SMM reseller APIs
- **Authentication:** merchant API uses dedicated client-credential middleware (`giftCardMerchantAuthMiddleware`), not user JWTs. SMM reseller keys are SHA-256-hashed at rest, scope-checked (`smm:reseller`), minimum-length enforced, plaintext shown exactly once at issuance (`smmPanel.service.ts:1922-1942`).
- **Validation/dedup:** merchant operations require `Idempotency-Key`-style deterministic keys (zod-validated, 8–128 chars); SMM order placement derives a deterministic idempotency key per reseller/service/link/quantity so client retries cannot double-order.
- **Error handling:** invalid/short keys → `401 INVALID_API_KEY` without revealing whether a key exists; last-used stamping is fire-and-forget and never blocks the call.
- **Residual risk:** API keys travel in request bodies for SMM panel compatibility (industry-standard for that ecosystem) — TLS is mandatory; key-in-body means proxies must not log bodies. **Log-scrubbing verification NOT TESTED.**

## Summary
| Area | Auth | Validation | Dedup | Errors | Credentials | Coverage |
|---|---|---|---|---|---|---|
| Delivery webhooks | HMAC + timingSafeEqual, fail-closed | Adapter-parsed | UNIQUE dedupe, invalid-namespace | Stored-then-401 | AES-GCM sealed, masked API | Partial (F-07 blocks workflow suite) |
| Payments | Adapter-verified | Zod + intent engine | Idempotent intents | Reconciliation cases | Env/secret-store | Suites exist, not re-run |
| Merchant API | Client credentials | Zod, idempotency keys | Deterministic keys | Generic 401s | Hashed at rest | Partial |
| SMM reseller | Hashed scoped keys | Zod schemas | Deterministic order keys | Generic 401s | Hash-only storage | Partial |
