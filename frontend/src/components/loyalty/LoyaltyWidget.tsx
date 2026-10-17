'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';

interface LoyaltyAccount {
  points_balance: number;
  lifetime_points: number;
  tier: string;
}

/**
 * Session 6 follow-up — Customer loyalty widget (Step 66). Shown on the
 * customer dashboard. Points accrue automatically on paid wallet orders.
 */
export default function LoyaltyWidget() {
  const [account, setAccount] = useState<LoyaltyAccount | null>(null);
  const [redeeming, setRedeeming] = useState(false);

  const loadAccount = useCallback(() => {
    api.get('/loyalty/account').then((res) => setAccount(res.data?.data ?? null)).catch(() => setAccount(null));
  }, []);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  const redeemPoints = async () => {
    if (!account || account.points_balance < 100) return;
    setRedeeming(true);
    try {
      await api.post('/loyalty/redeem', { points: 100 });
      loadAccount();
    } catch {
      // ignore error
    } finally {
      setRedeeming(false);
    }
  };

  if (!account) return null;

  const tierColor: Record<string, string> = {
    BRONZE: 'bg-amber-100 text-amber-700',
    SILVER: 'bg-gray-200 text-gray-700',
    GOLD: 'bg-yellow-100 text-yellow-700',
    PLATINUM: 'bg-primary-100 text-primary-700',
  };

  return (
    <Card title="Loyalty rewards">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-3xl font-bold text-primary-700">{account.points_balance}</p>
          <p className="text-xs text-gray-500">points available</p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${tierColor[account.tier] || 'bg-gray-100 text-gray-600'}`}>
          {account.tier}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <p className="text-xs text-gray-400">{account.lifetime_points} lifetime points · earn 1 pt per ₦100 spent</p>
        {account.points_balance >= 100 && (
          <button
            type="button"
            disabled={redeeming}
            onClick={() => void redeemPoints()}
            className="rounded bg-primary-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-50"
          >
            Redeem 100 pts
          </button>
        )}
      </div>
    </Card>
  );
}

