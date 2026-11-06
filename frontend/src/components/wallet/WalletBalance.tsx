'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchWallet } from '@/store/walletSlice';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';

export default function WalletBalance() {
  const dispatch = useDispatch();
  const { wallet, isLoading } = useSelector((state: RootState) => state.wallet);

  useEffect(() => {
    dispatch(fetchWallet() as any);
  }, [dispatch]);

  const fmt = (val: string | number | undefined) => {
    if (!val) return '₦0.00';
    return `₦${Number(val).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  };

  return (
    <Card title="Wallet" subtitle="Your digital wallet">
      {isLoading ? (
        <div className="animate-pulse h-20 bg-gray-100 rounded" />
      ) : (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">Available Balance</span>
            <span className="text-xl font-bold text-gray-900">{fmt(wallet?.availableBalance)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">Total Balance</span>
            <span className="text-sm font-medium">{fmt(wallet?.balance)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">In Escrow</span>
            <span className="text-sm font-medium text-yellow-600">{fmt(wallet?.pendingBalance)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">Frozen</span>
            <span className="text-sm font-medium text-red-600">{fmt(wallet?.frozenBalance)}</span>
          </div>
          {wallet?.isFrozen && (
            <Badge variant="danger">Wallet Frozen</Badge>
          )}
        </div>
      )}
    </Card>
  );
}
