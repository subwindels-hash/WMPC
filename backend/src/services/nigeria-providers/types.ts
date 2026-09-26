// ============================================================
// Nigerian Services provider contract.
// Every adapter receives an immutable WMPC request id and the provider-facing
// face value (never the customer charge/markup). Providers must forward the
// request id as their idempotency key/reference whenever their API supports it.
// ============================================================

export interface PurchaseInput {
  orderId: number;
  /** Stable across retries. Never replace with a timestamp. */
  requestId: string;
  /** Original WMPC order/request timestamp; provider request ids derive from it. */
  requestedAt: Date;
  serviceType: string;
  destination: string; // phone / meter / smartcard / beneficiary (not persisted raw for sensitive types)
  productCode?: string; // network/plan/biller code
  amount: number; // provider-facing face value, excluding WMPC markup
  currency: string;
  units?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderResult {
  status: 'SUCCESS' | 'PROCESSING' | 'FAILED';
  externalRef?: string;
  message?: string;
  /** Raw provider payload for reconciliation. Callers redact it before storage. */
  raw?: Record<string, unknown>;
  /** Tokens/PINs/cards to encrypt separately from provider logs. */
  fulfillment?: Record<string, unknown>;
}

export interface ProviderStatusContext {
  serviceType?: string;
  orderId?: number;
}

export interface ProviderQuoteInput {
  serviceType: string;
  productCode?: string;
  destination?: string;
  amount?: number;
  currency?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderQuote {
  faceValue: number;
  currency: string;
  productCode: string;
  label?: string;
  details?: Record<string, unknown>;
}

export interface Provider {
  name: string;
  /** Service types implemented by this adapter, or '*' for a sandbox/generic adapter. */
  supportedServices: readonly string[] | '*';
  /** False until the adapter has usable secret-backed credentials. */
  isConfigured(): boolean | Promise<boolean>;
  /** Validate provider-specific fields before any customer wallet debit. */
  validatePurchase?(input: PurchaseInput): void;
  /** Optional provider-owned catalog price; overrides client-supplied face value. */
  quotePurchase?(input: ProviderQuoteInput): Promise<ProviderQuote>;
  /** Optional external biller/customer verification before wallet debit. */
  preflightPurchase?(input: PurchaseInput): Promise<void>;
  /** Purchase/fulfil a service. May be async (returns PROCESSING + externalRef). */
  purchase(input: PurchaseInput): Promise<ProviderResult>;
  /** Poll the status of a previously initiated order. */
  checkStatus(externalRef: string, context?: ProviderStatusContext): Promise<ProviderResult>;
  /**
   * Top up an existing provider-managed resource (1GLOBAL/Airalo eSIM data
   * bundles). Optional: adapters that cannot top up simply omit it, and the
   * service layer rejects the capability before charging rather than pretending.
   */
  topUpResource?(input: ResourceTopUpInput): Promise<ProviderResult>;
  /**
   * Ask the provider to refund/void a fulfilled order. Optional for the same
   * reason. Returning SUCCESS authorises the WALLET refund — the wallet is
   * never credited on an unconfirmed provider refund.
   */
  refundOrder?(input: ProviderRefundInput): Promise<ProviderResult>;
}

export interface ResourceTopUpInput {
  /** WMPC order that owns the resource being topped up. */
  orderId: number;
  requestId: string;
  /** Provider resource identifier (ICCID for eSIM, number sid, …). */
  resourceId: string;
  /** Provider package/plan code to apply. */
  packageCode: string;
  amount?: number;
  currency?: string;
}

export interface ProviderRefundInput {
  orderId: number;
  requestId: string;
  externalRef: string;
  amount: number;
  currency: string;
  reason: string;
}

export function providerSupports(provider: Provider, serviceType: string): boolean {
  return provider.supportedServices === '*' || provider.supportedServices.includes(serviceType);
}
