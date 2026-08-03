export interface EscrowLedger {
  id: number;
  orderId: number;
  amountHeld: string;
  amountReleased: string;
  amountRefunded: string;
  status: EscrowStatus;
  holdReason?: string;
  releaseReason?: string;
  autoReleaseAt?: string;
  releasedAt?: string;
  frozenAt?: string;
  createdAt: string;
  order?: {
    id: number;
    orderNumber: string;
    customer?: { id: number; firstName: string; lastName: string };
    vendor?: { id: number; firstName: string; lastName: string };
  };
}

export type EscrowStatus = 'HELD' | 'PARTIALLY_RELEASED' | 'RELEASED' | 'REFUNDED' | 'FROZEN' | 'DISPUTED';

export interface FraudAlert {
  id: number;
  alertType: string;
  severity: number;
  status: string;
  targetUserId: number;
  title: string;
  description: string;
  evidence?: any;
  riskFactors?: string[];
  resolvedAt?: string;
  createdAt: string;
  targetUser?: {
    id: number;
    firstName: string;
    lastName: string;
    email: string;
    accountStatus: string;
  };
}
