'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import GiftCardStoreAdmin from '@/components/giftCardStore/GiftCardStoreAdmin';

// Super Admin — WMPC Gift Card store configuration (denominations, premium
// designs, regions, currencies, cross-currency policy, orders, issued cards).
export default function GiftCardStoreAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <GiftCardStoreAdmin />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
