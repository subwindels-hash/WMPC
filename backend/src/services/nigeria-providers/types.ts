// ============================================================
// Session 8 — Nigerian Service Module: provider abstraction (Steps 96–100)
// Swappable adapters (spec: Twilio, Vonage, Airalo, Truphone, + Nigerian
// aggregators like VTPass). Each provider implements one interface so the
// catalog can route a service type to any provider without touching callers.
// ============================================================

export interface PurchaseInput {
  orderId: number;
  serviceType: string;
  destination: string; // phone / meter / smartcard / beneficiary
  productCode?: string; // network/plan/biller code
  amount: number; // face value
  units?: string;
  metadata?: Record<string, unknown>;
}

export interface ProviderResult {
  status: 'SUCCESS' | 'PROCESSING' | 'FAILED';
  externalRef?: string;
  message?: string;
  /** Raw provider payload for the log (no secrets). */
  raw?: Record<string, unknown>;
}

export interface Provider {
  name: string;
  /** Purchase/fulfil a service. May be async (returns PROCESSING + externalRef). */
  purchase(input: PurchaseInput): Promise<ProviderResult>;
  /** Poll the status of a previously-initiated order. */
  checkStatus(externalRef: string): Promise<ProviderResult>;
}
