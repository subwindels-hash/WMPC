# FF-2026-11-27 — Blockonomics callback verification

- **Owner:** Payments / platform owner; sign-off pending.
- **Request:** Make Blockonomics checkout and callback handling match its payment-intent API and prevent untrusted callback fields from marking a payment successful.
- **Scope:** Existing `/api/v1/payments/webhook/blockonomics` and `/api/v1/payment-intent-engine/webhooks/blockonomics` paths; no new business capability or storage model.
- **Feature-freeze impact:** `openApiOperations` +2 because both existing paths now accept GET. No path, service, route module, Prisma, or frontend-page count changes.
- **Implementation:** Create a fiat payment intent and BTC quote, provide the provider checkout widget, persist the provider intent ID in transaction/attempt metadata, require `BLOCKONOMICS_CALLBACK_SECRET` (minimum 32 characters), parse GET `id` query parameters, and verify payment status using the authenticated Blockonomics intent API. Add route and adapter tests for verified and forged callback claims.
- **Verification:** Payment adapter/webhook tests pass; OpenAPI, GraphQL, five SDKs, public API reference, and internal documentation portal regenerated from the route tree.
- **Follow-up:** Owner approval and live sandbox verification remain pending until Blockonomics credentials are available.
