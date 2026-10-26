'use client';

import { Suspense, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useSearchParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WalletBalance from '@/components/wallet/WalletBalance';
import WalletFund from '@/components/wallet/WalletFund';
import RedeemGiftCardToWallet from '@/components/wallet/RedeemGiftCardToWallet';
import WalletTransactions from '@/components/wallet/WalletTransactions';
import GiftCardWalletStatus from '@/components/wallet/GiftCardWalletStatus';
import Card from '@/components/ui/Card';
import toast from 'react-hot-toast';
import { fetchWallet, fetchTransactions, verifyTopUp } from '@/store/walletSlice';

// Complete a gateway top-up when redirected back with ?reference=…
// (Session 5 Deep Batch 2 — verify triggers the Session-3 settle chain,
// which credits the wallet idempotently).
function TopUpReturnHandler() {
  const params = useSearchParams();
  const dispatch = useDispatch<any>();
  const reference = params.get('reference');

  useEffect(() => {
    if (!reference) return;
    (async () => {
      const result = await dispatch(verifyTopUp(reference));
      if (result.meta?.requestStatus === 'fulfilled') {
        toast.success('Top-up confirmed — wallet credited ✅');
      } else {
        toast.error(result.payload || 'Top-up is not confirmed yet');
      }
      dispatch(fetchWallet());
      dispatch(fetchTransactions());
    })();
  }, [dispatch, reference]);

  return null;
}

export default function WalletPage() {
  return (
    <ProtectedRoute redirectTo="/login?redirect=%2Fwallet">
      <Suspense fallback={null}>
        <TopUpReturnHandler />
      </Suspense>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Wallet</h1>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-4">
              <WalletBalance />
              <WalletFund />
              <RedeemGiftCardToWallet />
            </div>
            <div className="lg:col-span-2 space-y-4">
              {/* Session 39: withdrawal reality for gift-card proceeds — what is
                  withdrawable now, what is reserved and what is still held. */}
              <GiftCardWalletStatus />
              <Card title="Transaction History" subtitle="Double-entry ledger records">
                <WalletTransactions />
              </Card>
            </div>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
