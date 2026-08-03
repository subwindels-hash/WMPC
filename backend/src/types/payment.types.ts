// ============================================================
// Session 2: Payment, Order, Escrow, Wallet, Fraud types
// ============================================================

export interface CreateOrderInput {
  vendorId: number;
  items: {
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: number;
  }[];
  paymentMethod: 'WALLET' | 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL';
  shippingAddress?: Record<string, unknown>;
  notes?: string;
  currency?: string;
}

export interface EscrowHoldInput {
  orderId: number;
  amount: number;
  holdReason?: string;
  autoReleaseAfterDays?: number; // Default: 7 days after delivery
}

export interface EscrowReleaseInput {
  escrowId: number;
  releasedBy: number;
  reason?: string;
}

export interface WalletFundInput {
  userId: number;
  amount: number;
  reference?: string;
  description?: string;
}

export interface WalletWithdrawInput {
  userId: number;
  amount: number;
  destination: string; // Bank account, etc.
  reference?: string;
}

export interface FraudScoreInput {
  userId: number;
  ipAddress?: string;
  deviceFingerprint?: string;
  amount?: number;
}
