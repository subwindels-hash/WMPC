export interface InitializeInput {
  amount: number;
  currency: string;
  reference: string;
  email: string;
  metadata?: Record<string, unknown>;
}

export interface InitializeResult {
  gateway: 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL' | 'BLOCKONOMICS';
  reference: string;
  authorizationUrl?: string;
  providerTransactionId?: string;
  amount: number;
  currency: string;
  raw?: Record<string, unknown>;
}

/**
 * Normalised verification result.
 *
 * SECURITY CONTRACT (payment verification hardening): a provider-reported
 * `status: 'SUCCESS'` alone authorises NOTHING. Settlement entry points must
 * call `verifyProviderResult()` (see `payments/paymentVerification.ts`) and
 * only grant paid status / downstream financial actions when the outcome has
 * `settled: true` — i.e. the provider's canonical reference, verified amount
 * (with the correct currency units) and currency all match the persisted
 * invoice intent, and the provider reports a final captured state.
 *
 * `reference` is the provider's canonical transaction reference. It must equal
 * the reference the original payment was requested with; a search hit found by
 * a supplied reference is NOT sufficient. `amount`/`currency` are the amounts
 * the provider actually verified/captured, in the major currency units of
 * `currency`. `paidAt` is the real capture/settlement timestamp where the
 * provider reports one, never the order creation/update time.
 */
export interface VerifyResult {
  status: 'SUCCESS' | 'PENDING' | 'FAILED';
  /** Canonical transaction reference reported by the provider (must match the invoice reference). */
  reference?: string;
  /** Provider's own transaction/order/capture/payment-intent id (audit + reconciliation). */
  providerTransactionId?: string;
  /** Verified/captured amount in the major currency units of `currency`. */
  amount?: number;
  /** ISO 4217 currency of the verified amount (uppercase). */
  currency?: string;
  /** Real capture/settlement timestamp (ISO 8601) where the provider reports one. */
  paidAt?: string;
  /** Provenance of `paidAt` — capture time vs an identified fallback timestamp. */
  paidAtSource?: 'provider_capture' | 'provider_update' | 'verification_timestamp';
  /** Blockchain confirmations for crypto rails. */
  confirmations?: number;
  raw?: Record<string, unknown>;
}

/** Optional context passed to `verify()` from the caller's stored provider data. */
export interface VerifyContext {
  /** Provider-side id captured at initialize (e.g. PayPal order id, Stripe PaymentIntent id). */
  providerTransactionId?: string;
}

export interface GatewayAdapter {
  name: 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL' | 'BLOCKONOMICS';
  isConfigured(): boolean;
  initialize(input: InitializeInput): Promise<InitializeResult>;
  verify(reference: string, context?: VerifyContext): Promise<VerifyResult>;
  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null>;
}
