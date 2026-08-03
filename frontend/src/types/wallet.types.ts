export interface Wallet {
  id: number;
  userId: number;
  balance: string;
  pendingBalance: string;
  frozenBalance: string;
  availableBalance: string;
  currency: string;
  isFrozen: boolean;
  createdAt: string;
}

export interface WalletTransaction {
  id: number;
  walletId: number;
  type: 'CREDIT' | 'DEBIT';
  category: string;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  status: string;
  reference?: string;
  description?: string;
  createdAt: string;
}
