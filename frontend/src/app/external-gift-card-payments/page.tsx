'use client';
import ExternalGiftCardPayments from '@/components/externalGiftCardPayments/ExternalGiftCardPayments';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">External Gift Card Payment Integration &amp; Settlement Platform — Session 26 (v4.8 Step 290 expansion)</h1>
      <p className="text-xs text-gray-500">Allow external platforms, applications, websites, merchants and businesses to accept WMPC Gift Cards as a payment method — as an extension of the existing Gift Card, Wallet/Ledger (double-entry), Payment, Fraud, Refund, Developer Platform, Compliance and Admin systems, never a duplicate stack. WMPC controls verification, payment authorization, ledger recording, risk management, refunds and settlement — external platforms can never bypass these controls. Pure paymentSessionState (10 states: CREATED/PENDING/AUTHORIZED/CAPTURED/FAILED/CANCELLED/REFUNDED/PARTIALLY_REFUNDED/DISPUTED/SETTLED), settlementState (7 states), netSettlement (gross − WMPC fee − platform fee − refund/chargeback adjustments), merchantFeeFor (fee resolution by risk/country/currency/business/tx type), idempotencyGuard, holdReasons (FRAUD/INVESTIGATION/REFUND_PENDING/CHARGEBACK/COMPLIANCE), refundEligibility (full/partial + balance restoration), environmentSeparation (sandbox/production), currencyConversion (transparent + auditable), ledgerLegsFor (double-entry legs: gift-card debit, receivable, WMPC fee, merchant payable), webhookEventPayload + signWebhook/verifyWebhook (HMAC + retry).</p>
      <ExternalGiftCardPayments />
    </div>
  );
}
