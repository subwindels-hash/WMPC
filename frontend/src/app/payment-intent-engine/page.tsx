'use client';
import PaymentIntentEngine from '@/components/paymentIntents/PaymentIntentEngine';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Multi-Provider Payment Gateways &amp; Geo-Billing Engine — Session 30 (central financial transaction infrastructure)</h1>
      <p className="text-xs text-gray-500">Every payment-enabled WMPC module routes through this engine — no module implements its own payment processing. Normalized Payment Intent (11-state machine: CREATED/PENDING/REQUIRES_ACTION/AUTHORIZED/PROCESSING/SUCCEEDED/FAILED/CANCELLED/REFUNDED/PARTIALLY_REFUNDED/DISPUTED) → Geo-Billing &amp; Routing (country/currency/method/product/amount/risk/provider-health/fees/settlement/regulatory) → Provider Selection (availability, geography, currency, method, cost, reliability, risk, settlement — auditable reasons) → provider adapters (existing Step 17 Paystack/Flutterwave/Stripe/PayPal/Blockonomics + bank/local/regional, pluggable) → Webhook Gateway (signature verification, replay protection, event IDs, idempotency, retry/DLQ, normalization) → payment state machine → Reconciliation (missing/duplicate/incorrect/mismatch/webhook-failure → investigation cases, never silent fixes) → Double-Entry Ledger → Wallet/Escrow/Revenue Guardian → Settlement. Multi-currency with integer minor units (never floats); marketplace split payments (vendor/platform/affiliate/tax) all ledgered; provider failover with idempotency keys + attempt history (never overwritten); gift-card payments via the existing Session 26 engine; refunds/disputes auditable; sandbox isolated; tenant-scoped; admin control center (provider health/success/latency/fees/volume). Pure intentState, toMinorUnits/fromMinorUnits, providerEligible, smartProviderScore, geoBillingDecide, failoverSelect, attemptIdempotency, splitAllocation, webhookIdempotency, reconciliationCompare, disputeDeadline, healthScore, feeEstimate, sandboxIsolation, webhookEventNormalize, paymentMethodEligible.</p>
      <PaymentIntentEngine />
    </div>
  );
}
