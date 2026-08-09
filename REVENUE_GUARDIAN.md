# WMPC — AI Revenue Guardian Module (Session 29)

Enterprise **Accounts Receivable, Revenue Recovery, Collections Management & Revenue Risk** layer inside WMPC — continuously monitors money owed, identifies overdue/at-risk revenue, automates approved follow-up, assists account managers, and improves recovery. **Built as an extension** of the existing Customer/Order/Payment/Wallet/Ledger/Escrow/Subscription/Affiliate/GiftCard/Developer Platform/AiAgent (Step 181)/Customer Care (Session 27)/Workflow/Notification/Analytics/Reporting/Audit/Tenant systems — **no separate financial, payment, wallet, customer, communication, AI-employee, workflow, or reporting system**.

## Architecture

```
WMPC ──▶ AI REVENUE GUARDIAN
          ├─ Revenue Monitor (aging snapshots, outstanding/overdue)
          ├─ Risk Engine (explainable LOW/MEDIUM/HIGH/CRITICAL)
          └─ Revenue Forecast (daily/weekly/monthly, labeled estimates)
                    │
            AI REVENUE EMPLOYEES (8 — AiAgent configs, Step 181)
            Invoice Reminder · Collections · Negotiation · Customer
            Communication · Credit Risk · Revenue Forecast · Debt
            Recovery · Executive Reporting
                    │
            COMMUNICATION HUB (existing: email/SMS/WhatsApp/voice/push/in-app)
                    │
            CUSTOMER → PAYMENT → WMPC PAYMENT SYSTEM → DOUBLE-ENTRY LEDGER
            → WALLET/ESCROW/SETTLEMENT → RECOVERY COMPLETED
```

## Key capabilities

| Capability | Implementation |
|---|---|
| **Executive dashboard** | `dashboardSnapshot` — outstanding, overdue, at-risk, recovered, recovery rate, overdue/at-risk customers, open cases, promises, aging buckets |
| **Customer revenue profile** | `CustomerRevenueProfile` (customer_id unique, extends existing customer — no duplicate profile) — orders/invoices/balances/credit/avg-delay/history/manager/AI-employee/promises/risk/ltv/at-risk |
| **8 AI Revenue Employees** | `registerRevenueWorkforce` — AiAgent rows (agent_type `revenue_guardian`, config.role) + AiAgentPermission grants for `AI_MAY` only |
| **Permissions** | `permissionGuard` — AI MAY read/contact/record/recommend/trigger/escalate; MUST NOT change ledger, modify payments, release escrow, issue refunds, override credit limits, settle — human approval through WMPC financial controls |
| **Payment promises** | `PaymentPromise` + `monitorPromises` — PENDING→FULFILLED (payment ≥ amount) / BROKEN (past due) → follow-up workflow + risk update + activity audit |
| **Risk engine** | `riskScoreFor` — weighted signals (overdue invoices, payment delay, broken promises, outstanding growth, defaults, communication) → score 0–100 + level + **primary factors (explainable)** |
| **Collection workflow** | Workflow Engine integration — every action logged as `RevenueGuardianActivity` (actor type/id, action, result, workflow_id) |
| **Recovery cases** | `RevenueRecoveryCase` — 10 statuses (OPEN/AI_RECOVERY/HUMAN_REVIEW/PAYMENT_PLAN/ESCALATED/RECOVERED/PARTIALLY_RECOVERED/WRITTEN_OFF/DISPUTED/CLOSED), invoice/order refs, aging bucket, risk, AI + human assignees, communication history, escalation history, recovery amount |
| **Communication intelligence** | `nextContactTiming` — channel/frequency limits, preferences, opt-out, local laws, collection policies (`RevenueGuardianConfig`) |
| **Revenue leakage** | `RevenueLeakageAlert` — 10 anomaly types; creates investigation/alert, **never silently changes financial records** |
| **Forecasting** | `RevenueCollectionForecast` (daily/weekly/monthly) + `forecastCollections` + `expectedRecovery` (labeled estimates, never guarantees) |
| **Executive Q&A** | `executiveAnswer` — "revenue at risk?", "who owes most?", "how much did AI recover?", "expected collection?", "why did collections decline?" — answers cite underlying business records |
| **Tenant isolation** | tenant_id on every new table; `RevenueGuardianConfig` per tenant; Super Admin monitors health without violating isolation |
| **Auditability** | every AI/human/system action → `RevenueGuardianActivity` with timestamps, workflow execution, human-approval requirement — no black box |

## Marketplace revenue flows monitored

Customer purchases · vendor invoices · subscriptions · services · courses · memberships · event/tickets · installment payments · affiliate adjustments · gift-card transactions · merchant/platform obligations — all through the existing payment + ledger architecture.

## AI Customer Care integration

Customer Care Agents (Session 27) detect an authorized revenue-recovery issue → route to the Revenue Guardian via `routeToRevenueEmployee` (intent → invoice_reminder/collections/negotiation/customer_communication/credit_risk/revenue_forecast/debt_recovery/executive_reporting) — handoff preserves the full conversation + case context (AiAgentSession + CustomerCareConversation), customer never restarts.

## API surface (`/revenue-guardian`)

`dashboard` · `workforce` (register/list) · `profiles` (+ `:customerId/risk`) · `cases` (+ `:id` status/recovery) · `promises` (+ `monitor`) · `activities` · `leakage` (+ `:id/resolve`) · `forecasts` · `aging` · `config` · `recommendations` · `executive-summaries` — 27 routes, `authenticate`, sensitive writes ADMIN/SUPER_ADMIN.

## Testing coverage (`session29Expanded.test.ts`, 13 tests)

Revenue detection (aging boundaries, explainable risk scoring + levels) · AI recovery (promise status, expected recovery labeled estimate, recovery/collection rates, forecast, contact timing + frequency limits) · financial integration (permissionGuard AI may/must-not incl. escrow/refund/ledger, leakage severity) · AI (8-employee registry, intent routing, recommendations with estimates, executive answers citing records).
