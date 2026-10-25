// ============================================================
// WMPC — BANK_TRANSFER (manual) payout destination (Session 38)
//
// This is not a live rail: it records the transfer instruction and leaves
// execution to an authorised operator through the existing settlement admin
// endpoints (submit → provider id → complete). The automatic worker never
// marks such a transfer paid, so "queued for manual bank execution" can never
// be mistaken for "vendor paid".
// ============================================================

import type { NormalizedPayoutWebhook, PayoutInitiateResult, PayoutProvider } from './payoutProvider.types.js';

export const bankTransferPayoutProvider: PayoutProvider = {
  key: 'BANK_TRANSFER',
  label: 'Manual bank transfer (operator executed)',
  isConfigured: () => true,
  supportsCurrency: () => true,
  isLive: () => false,

  async initiatePayout(): Promise<PayoutInitiateResult> {
    return {
      ok: false,
      retryable: false,
      error: 'MANUAL_EXECUTION_REQUIRED: transfer instruction queued for an authorised operator — no automatic bank submission is configured for BANK_TRANSFER',
    };
  },

  async verifyWebhook(): Promise<NormalizedPayoutWebhook | null> {
    // A manual rail has no callbacks; confirmations arrive through the admin
    // submit/complete endpoints (which write the audit trail).
    return null;
  },
};
