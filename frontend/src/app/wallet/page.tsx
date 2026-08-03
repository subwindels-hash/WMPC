'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WalletBalance from '@/components/wallet/WalletBalance';
import WalletFund from '@/components/wallet/WalletFund';
import WalletTransactions from '@/components/wallet/WalletTransactions';
import Card from '@/components/ui/Card';

export default function WalletPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Wallet</h1>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-4">
              <WalletBalance />
              <WalletFund />
            </div>
            <div className="lg:col-span-2">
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
