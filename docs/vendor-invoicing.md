# Vendor Invoicing — receivables, secure links, settlement and refunds

**Status:** implemented; verified against a real PostgreSQL 17.10 database. Invoice
payments move real provider money, so they run through the same verified-payment gate
as every other gateway charge — a provider-reported `SUCCESS` alone authorises nothing.

Vendor invoicing lets an approved vendor bill a customer (a registered account or a
guest address) and get paid through the platform's existing payment rail. There is **no
second payment system, ledger or wallet**: an invoice payment is a `PaymentTransaction`
with `invoice_id` set, and its vendor payable is a `VendorSettlement` row keyed
`invoice:<id>` inside the existing payout engine.

---

## 1. Lifecycle

```
DRAFT ──issue──► SENT ──view secure link──► VIEWED ──payment──► PARTIALLY_PAID ──► PAID
                    │                          │                      │              │
                    │  due date passes         │                      │              └─refund─► REFUNDED
                    └──────────────► OVERDUE ◄─┴──────────────────────┘
                    │
                    └─cancel─► CANCELLED   (unpaid only)
```

| Transition | Trigger | Notes |
|---|---|---|
| `DRAFT → SENT` | `POST /api/v1/invoices/{id}/issue` | Mints a secure-link token (stored as sha256 at rest) and delivers it: in-app when the customer is a registered account, always by email. Responds with `delivery: { inApp, emailed }`. |
| resend | `POST /api/v1/invoices/{id}/send` | Rotates the token (the previous link stops working), keeps `VIEWED` / `PARTIALLY_PAID`. Refused with `409 INVOICE_NOT_SENDABLE` for `CANCELLED`, `PAID`, `REFUNDED`. |
| `SENT → VIEWED` | opening `GET /api/v1/public/invoices/{token}` | Read + PDF only; paying requires signing in with the invoiced email. |
| payment | `POST /api/v1/customer/invoices/{id}/pay` | Gateway checkout for the outstanding balance. |
| `→ PAID` / `PARTIALLY_PAID` | verified gateway settlement | Applied by `applyInvoicePayment` **after** the shared verifier matched reference, amount, currency and captured state. |
| `→ OVERDUE` | hourly sweep | `SENT`/`VIEWED`/`PARTIALLY_PAID` past `due_date`; both parties are reminded once (guarded `updateMany`, so a restart cannot double-notify). |
| `PAID → REFUNDED` | `POST /api/v1/invoices/{id}/refund` | Vendor or platform administrator. See §4. |
| `→ CANCELLED` | `POST /api/v1/invoices/{id}/cancel` | Unpaid invoices only. |

## 2. Who can pay

A guest invoice (`customer_id IS NULL`) is payable by **the account whose email matches
`customer_email`** (case-insensitive), and by nobody else — the check exists in
`initiateInvoicePayment` and returns `403` for any other account, so invoice IDs cannot
be enumerated into someone else's payable. A link holder who is not signed in can read
and download the invoice but cannot pay it.

## 3. Settlement (the vendor's receivable)

A verified invoice payment writes, in one transaction:

1. `invoice.amount_paid` / `balance_amount` / `status` (capped at the outstanding
   balance, so an overpayment cannot over-reduce the invoice);
2. a `VendorSettlement` row `settlement_key = invoice:<id>` recording the receivable
   (`trigger_type = PAYMENT_CONFIRMED`). A second instalment **increments** it rather
   than overwriting the first;
3. a `FinancialDomainEvent` keyed `invoice:<id>:payment:<paymentTransactionId>` — the
   exactly-once guard. A webhook retry, a verify/webhook race or the recovery sweep
   loses the insert and becomes a no-op;
4. an audit row and notifications for both parties.

The receivable then follows the **normal payout engine** (`docs/ops/vendor-payout-automation.md`).
Invoice money never auto-releases and never credits the customer wallet — the customer
is the payer.

### When applying the payment fails

The provider has already captured the money at that point, so the failure is not
swallowed: `settleInvoicePayment` writes a `reconciliation_record` (`status = OPEN`,
`provider_transaction_id = invoice-payment:<id>`) plus an audit row, and the hourly
`reconcileInvoicePayments` sweep retries every `SUCCESS` invoice transaction that has
no applied-payment event. Because of the event claim, the retry can never double-apply.

## 4. Refunds

`POST /api/v1/invoices/{id}/refund` records a refund that **has already been issued at
the payment provider** — no payment adapter in this repository exposes a refund API, and
gateway refunds are issued outside the platform (see `refund.service.ts`,
`GATEWAY_REFUND_REQUIRED`). The operation never moves money. It:

- requires `status = PAID` (`409 INVOICE_NOT_REFUNDABLE` otherwise — cancel an unpaid
  invoice instead) and claims `PAID → REFUNDED` with a guarded `updateMany`;
- reverses the receivable: `CANCELLED` (not yet paid out), `REVERSED` with
  `review_flag = INVOICE_REFUND` when the payout already `COMPLETED` (finance must
  recover the funds), or a `REFUND` hold when a transfer is in flight;
- writes `payment_intent.refunded` (`invoice:<id>:refund`), an audit row and
  notifications for both parties;
- stores the reason and optional provider reference in `invoice.metadata.refund`.

Body: `{ "reason": "…", "providerReference": "…" }` (reason 3–500 chars).

## 5. Endpoints

| Method | Path | Access |
|---|---|---|
| `POST` | `/api/v1/invoices` | VENDOR (own) |
| `GET` | `/api/v1/invoices`, `/api/v1/invoices/{id}` | VENDOR (own) |
| `PUT` | `/api/v1/invoices/{id}` | VENDOR (own, `DRAFT` only) |
| `POST` | `/api/v1/invoices/{id}/issue`, `/send`, `/cancel`, `/refund` | VENDOR (own); `/refund` also ADMIN/SUPER_ADMIN |
| `GET` | `/api/v1/invoices/{id}/pdf`, `/receipt` | VENDOR (own) |
| `GET` | `/api/v1/customer/invoices`, `/customer/invoices/{id}`, `…/pdf` | CUSTOMER (own) |
| `POST` | `/api/v1/customer/invoices/{id}/pay` | CUSTOMER (own, or the matching guest email) |
| `GET` | `/api/v1/public/invoices/{token}`, `…/pdf` | public; token is the credential |

## 6. Data and isolation

- `invoices` / `invoice_items` carry `tenant_id` (the vendor's tenant) with `ENABLE` +
  `FORCE` RLS and the standard `tenant_isolation` policy
  (`prisma/migrations/20261027120000_vendor_invoicing_rls`).
- `access_token` stores a sha256 hash; the raw token exists only in the delivered link.
- `NotificationType` includes `INVOICE` (`20261027130000_notification_type_invoice`).
- Rollback (destroys invoice data): `backend/scripts/vendor-invoicing-rollback.sql`.

## 7. Tests

| Suite | Covers |
|---|---|
| `backend/tests/invoiceLifecycle.test.ts` | delivery (guest email, registered in-app), resend + token rotation, `SENT → VIEWED`, overdue sweep (once), payer authorization, payment replay idempotency, receivable accumulation, failed-settlement reconciliation, recovery sweep, refunds |
| `backend/tests/invoiceServiceFlow.test.ts` | create / issue / payment / tenant isolation against a DB-shaped mock |
| `backend/tests/paymentGatewayVerificationRlsDb.test.ts` | the shared verified-payment gate (amount/currency/reference/state mismatch, duplicates) on real PostgreSQL |
