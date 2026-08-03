// ---- Gateway adapter contract (Step 17) ----
// Every gateway implements the same interface; the registry in
// paymentGateway.service.ts routes by name. Sandbox keys via env.

export interface InitializeInput {
  amount: number;          // in minor-currency units where applicable (handled per gateway)
  currency: string;        // ISO 4217, e.g. NGN, USD, BTC (crypto)
  reference: string;       // our idempotency reference
  email: string;
  metadata?: Record<string, unknown>;
}

export interface InitializeResult {
  reference: string;
  authorizationUrl?: string;
  raw?: Record<string, unknown>;
}

export interface VerifyResult {
  status: 'SUCCESS' | 'PENDING' | 'FAILED';
  reference?: string;
  amount?: number;
  currency?: string;
  paidAt?: string;
  raw?: Record<string, unknown>;
}

export interface GatewayAdapter {
  readonly name: 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL' | 'BLOCKONOMICS';
  isConfigured(): boolean;
  initialize(input: InitializeInput): Promise<InitializeResult>;
  verify(reference: string): Promise<VerifyResult>;
  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null>;
}
