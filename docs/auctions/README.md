# Auction module — developer deliverables

Ten documents for engineers taking over, extending or operating the WMPC auction
module (Session 37). The executive summary lives in `docs/modules/AUCTIONS.md`; these are the
working references.

| # | Deliverable | Read it when |
|---|---|---|
| 01 | [Architecture and reuse map](./01-architecture-and-reuse-map.md) | You need to know what already existed and what this module added. |
| 02 | [Data model and migrations](./02-data-model-and-migrations.md) | You are changing the schema, applying the migration or writing a query. |
| 03 | [API reference](./03-api-reference.md) | You are calling or extending the endpoints. |
| 04 | [State machine](./04-state-machine.md) | You are adding a status, action or admin control. |
| 05 | [Concurrency and bid integrity](./05-concurrency-and-bid-integrity.md) | You are touching the bid transaction, locking or the tie-break. |
| 06 | [Payment, orders and ledger](./06-payment-orders-and-ledger.md) | You are touching winner checkout, reconciliation or money. |
| 07 | [Fraud and safety controls](./07-fraud-and-safety-controls.md) | You are tuning risk thresholds or handling an alert. |
| 08 | [Frontend integration](./08-frontend-integration.md) | You are changing the auction pages, polling or sockets. |
| 09 | [Test plan and coverage matrix](./09-test-plan.md) | You need to know what is proven and what is not. |
| 10 | [Operations runbook and limits](./10-operations-runbook.md) | You are deploying, monitoring or promising a customer a date. |

## Source of truth

| Concern | File |
|---|---|
| Schema | `backend/prisma/schema.prisma` |
| Migration | `backend/prisma/migrations/20261020000000_auction_system/migration.sql` |
| Rollback | `backend/scripts/auction-rollback.sql` |
| Config + defaults | `backend/src/services/auctionConfig.service.ts` |
| Bidding, closing, payment | `backend/src/services/auction.service.ts` |
| Fraud glue | `backend/src/services/auctionFraud.service.ts` |
| Scheduled sweep | `backend/src/jobs/auctionLifecycle.job.ts` |
| HTTP layer | `backend/src/controllers/auction.controller.ts`, `backend/src/routes/auction.routes.ts`, `backend/src/routes/auctionAdmin.routes.ts` |
| Tests | `backend/tests/auction.test.ts` |
| Client helpers | `frontend/src/lib/auction.ts` |

Quick start for a new developer:

```bash
npm --prefix backend ci
npm --prefix backend run db:generate:offline
npm --prefix backend test -- auction
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```
