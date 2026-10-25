// ============================================================
// WMPC — payout provider contract (Session 38)
//
// One narrow interface every bank-rail adapter implements. The settlement
// engine never talks to a provider SDK directly: it creates the existing
// `bank_transfer_instruction`, then asks the selected adapter to submit it.
// A payout is only ever marked paid from a *verified provider* callback or a
// verified status query — never from a local wallet write.
// ============================================================

export interface PayoutRecipient {
  vendorId: number;
  accountName: string;
  accountNumber: string;
  bankName: string | null;
  /** Numeric/text bank code required by most African bank rails. */
  bankCode: string | null;
  country: string | null;
  currency: string;
}

export interface PayoutRequest {
  settlementRef: string;
  transferRef: string;
  /** Deterministic key: the same key must never create two bank transfers. */
  idempotencyKey: string;
  amount: number;
  currency: string;
  recipient: PayoutRecipient;
  narrative: string;
}

export type PayoutInitiateResult =
  | {
      ok: true;
      providerTransferId: string;
      /** ACCEPTED = provider queued it; PROCESSING = provider already executing. */
      status: 'ACCEPTED' | 'PROCESSING';
      raw: unknown;
    }
  | {
      ok: false;
      /** true = safe to retry the same idempotency key; false = investigate. */
      retryable: boolean;
      error: string;
      raw?: unknown;
    };

export type NormalizedPayoutEventType = 'TRANSFER_SUCCESS' | 'TRANSFER_FAILED' | 'TRANSFER_REVERSED' | 'IGNORED';

export interface NormalizedPayoutWebhook {
  providerEventId: string;
  eventType: NormalizedPayoutEventType;
  /** Provider's own transfer id (preferred lookup key). */
  providerTransferId: string | null;
  /** Our `transfer_ref` / idempotency reference, echoed by the provider. */
  transferRef: string | null;
  amountMinor: number | null;
  signatureValid: boolean;
  raw: unknown;
}

/**
 * Outcome of asking the provider "what happened to this transfer?".
 *
 * `UNKNOWN` is a first-class answer: it means the provider could not tell us,
 * and the engine must keep waiting (never retry, never mark paid). This is what
 * makes a timed-out submission safe.
 */
export type PayoutStatusOutcome = 'SUCCESS' | 'FAILED' | 'PROCESSING' | 'UNKNOWN';

export interface PayoutStatusResult {
  outcome: PayoutStatusOutcome;
  providerTransferId: string | null;
  amount: number | null;
  currency: string | null;
  reason: string;
  raw?: unknown;
}

export interface PayoutProvider {
  key: string;
  label: string;
  /** False ⇒ the worker must not route to this adapter. */
  isConfigured(): boolean;
  supportsCurrency(currency: string): boolean;
  /** True only for rails that actually move money at a bank. */
  isLive(): boolean;
  initiatePayout(request: PayoutRequest): Promise<PayoutInitiateResult>;
  /**
   * Verify + normalise a provider webhook. Returns null when the payload is not
   * a transfer event. Throws when the signature cannot be verified — the caller
   * records the rejected receipt and never mutates a settlement.
   */
  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<NormalizedPayoutWebhook | null>;
  /**
   * Ask the provider for the authoritative outcome of a transfer. Optional:
   * a rail that cannot answer returns UNKNOWN, and the reconciler then simply
   * waits (it will never create a second transfer on a guess).
   */
  getTransferStatus?(request: { providerTransferId: string | null; transferRef: string }): Promise<PayoutStatusResult>;
}

/** Minor-unit conversion for the currencies WMPC settles in today. */
export function toMinorUnits(amount: number, currency: string): number {
  const zeroDecimal = new Set(['JPY', 'KRW', 'VND', 'CLP', 'XOF', 'XAF']);
  const decimals = zeroDecimal.has(currency.toUpperCase()) ? 0 : 2;
  return Math.round(Number(amount) * Math.pow(10, decimals));
}

export function fromMinorUnits(minor: number, currency: string): number {
  const zeroDecimal = new Set(['JPY', 'KRW', 'VND', 'CLP', 'XOF', 'XAF']);
  const decimals = zeroDecimal.has(currency.toUpperCase()) ? 0 : 2;
  return Math.round(Number(minor)) / Math.pow(10, decimals);
}
