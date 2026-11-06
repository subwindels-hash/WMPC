'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchTransactions } from '@/store/walletSlice';
import Badge from '@/components/ui/Badge';

export default function WalletTransactions() {
  const dispatch = useDispatch();
  const { transactions, isLoading } = useSelector((state: RootState) => state.wallet);

  useEffect(() => {
    dispatch(fetchTransactions() as any);
  }, [dispatch]);

  const fmt = (val: string | number) => `₦${Number(val).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

  const categoryLabels: Record<string, string> = {
    DEPOSIT: 'Deposit',
    WITHDRAWAL: 'Withdrawal',
    PURCHASE: 'Purchase',
    SALE: 'Sale',
    REFUND: 'Refund',
    ESCROW_HOLD: 'Escrow Hold',
    ESCROW_RELEASE: 'Escrow Release',
    COMMISSION: 'Commission',
    AFFILIATE_PAYOUT: 'Affiliate Payout',
    SHOW_LOVE: 'Show Love',
    GIFT_CARD_REDEMPTION: 'Gift Card',
    ADJUSTMENT: 'Adjustment',
  };

  if (isLoading) return <div className="animate-pulse h-40 bg-gray-100 rounded" />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left py-2 px-2 font-medium text-gray-500">Date</th>
            <th className="text-left py-2 px-2 font-medium text-gray-500">Type</th>
            <th className="text-left py-2 px-2 font-medium text-gray-500">Category</th>
            <th className="text-right py-2 px-2 font-medium text-gray-500">Amount</th>
            <th className="text-right py-2 px-2 font-medium text-gray-500">Balance</th>
            <th className="text-left py-2 px-2 font-medium text-gray-500">Description</th>
          </tr>
        </thead>
        <tbody>
          {transactions.length === 0 ? (
            <tr><td colSpan={6} className="py-6 text-center text-gray-400">No transactions yet</td></tr>
          ) : (
            transactions.map((txn: any) => (
              <tr key={txn.id} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="py-2 px-2 text-gray-500">
                  {new Date(txn.created_at || txn.createdAt).toLocaleDateString()}
                </td>
                <td className="py-2 px-2">
                  <Badge variant={txn.type === 'CREDIT' ? 'success' : 'danger'}>
                    {txn.type}
                  </Badge>
                </td>
                <td className="py-2 px-2">{categoryLabels[txn.category] || txn.category}</td>
                <td className={`py-2 px-2 text-right font-medium ${txn.type === 'CREDIT' ? 'text-green-600' : 'text-red-600'}`}>
                  {txn.type === 'CREDIT' ? '+' : '-'}{fmt(txn.amount)}
                </td>
                <td className="py-2 px-2 text-right">{fmt(txn.balance_after || txn.balanceAfter)}</td>
                <td className="py-2 px-2 text-gray-500 truncate max-w-[200px]">{txn.description}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
