'use client';
import FinancialEventBus from '@/components/financialEvents/FinancialEventBus';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Financial Event Bus — Session 32 (Production Hardening Pack)</h1>
      <p className="text-xs text-gray-500">
        Durable, idempotent, auditable domain events connecting the Revenue Guardian (Session 29) ↔ Multi-Provider Payment &amp; Geo-Billing Engine (Session 30) ↔ Automatic Vendor Settlement &amp; Bank Transfer Engine (Session 31) — over the existing Notification Center (Step 152) and BullMQ infrastructure (§16), no second messaging system. Every emission is deduped by a deterministic event_key (never double-settle, never double-notify); every consumer delivery is persisted on the event row for audit and admin replay. Payment Engine events (succeeded/failed/disputed/refunded, reconciliation mismatch, webhook failure) schedule vendor settlements from the authoritative ledger and raise Revenue Guardian leakage alerts; settlement/transfer lifecycle events (created/eligible/approved/held/released/completed/failed/reversed) notify vendors and feed Guardian investigation — AI consumers only raise alerts, recommendations and activity records; ledger, escrow, refunds, credit limits and settlement execution always require human approval (AI_MUST_NOT). Inline dispatch by default; opt-in async via FINANCIAL_EVENTS_ASYNC=true (BullMQ worker, exponential retry, dead-letter → admin replay).
      </p>
      <FinancialEventBus />
    </div>
  );
}
