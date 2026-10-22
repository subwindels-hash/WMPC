# Real-time acceptance run — 2026-10-22

Transcript of `node --env-file=.env.local --import tsx scripts/realtime-e2e.mjs`
against the embedded PostgreSQL (`npm run db:local`, migrations applied) and a
live API (`npm run dev:local`). Four independent Socket.IO clients stand in for
the admin dashboard, the shopper phone, the vendor phone and an unrelated
shopper.

Reproduce:

```bash
cd backend
npm run db:local && npm run db:local:migrate
npm run db:local:reference && npm run db:seed:demo
npm run dev:local                 # separate terminal
npm run test:e2e:realtime
```

```
=== WMPC real-time acceptance run (web ⇄ mobile) ===

  • four devices connected (web/admin, mobile/customer, mobile/vendor, mobile/stranger)

  ✅ 1. admin creates a product — id 13
  ✅ 1. product appears on mobile without reload — envelope 100 via topic:catalog
  ✅ 1. event carries no credentials/PII
  ✅ 2. the catalogue owner changes the price — status 200
  ✅ 2. price change reaches mobile live — ₦3100
  ✅ 2. inventory signal is published too — product.updated,inventory.updated
  ✅ 3. vendor stock change from mobile reaches web — stock 7
  ✅ 4. customer places an order — order 7
  ✅ 4. order notifies the vendor
  ✅ 4. order notifies the admin
  ✅ 4. unrelated customer receives no order event
  ✅ 5. wallet credit reaches the customer phone — balance 25000
  ✅ 5. ledger entry is announced separately — ref E2E-CREDIT-1792667067077
  ✅ 5. UI can re-read the authoritative balance — API balance ₦25000
  ✅ 5. stranger phone never sees the wallet event
  ✅ 6. admin publishes an announcement — id 5
  ✅ 6. announcement is switched to ACTIVE (published) — status 200
  ✅ 6. announcement reaches mobile — id 5
  ✅ 7. restricted feature is still blocked after the toggle — state DISABLED
  ✅ 7. super admin toggles a platform feature — key marketplace
  ✅ 7. feature toggle reaches mobile — DISABLED
  ✅ 8. missed events are replayed after reconnect — 2 product.updated since cursor 110
  ✅ 8. replay is authorised and scoped — 4 events, all owned by this account
  ✅ 8. replaying again yields no duplicates — cursor advanced correctly
  ✅ 8. mobile reconnects without a full reload
  ✅ 9. conflicting catalogue edits resolve deterministically (last write wins) — final price ₦3600
  ✅ 9. wallet balance is never overwritten by a client value — ₦25000
  ✅ 10. unauthorized accounts receive no private events — 70 public events only
  ✅ 10. room subscription is server-authorised — denied ["user:5","role:SUPER_ADMIN"]
  ✅ 11. a retried order does not duplicate the order — original 7, retry 7
  ✅ 11. only one order exists for that idempotency key — 1 row(s)
  ✅ 12. outbox is durable and drained (survives process restarts) — pending 0, dispatched 19
  ✅ 12. a fresh client resumes from the durable cursor — cursor 118

=== 33/33 checks passed ===
Real-time web ⇄ mobile synchronization verified against PostgreSQL.
```

Notes:

* Check numbering follows the acceptance criteria in
  [`docs/development/realtime-web-mobile-sync.md`](../development/realtime-web-mobile-sync.md).
* Some checks are branch-dependent (for example the feature-toggle block only
  runs when the feature registry returns a key), so the total is 33–34.
* `dispatched` in check 12 counts deliveries in the current dispatcher tick
  window, not a lifetime total.
