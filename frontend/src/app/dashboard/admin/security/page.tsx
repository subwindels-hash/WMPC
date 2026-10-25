'use client';

import { useSelector } from 'react-redux';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SecurityReviewCenter from '@/components/security/SecurityReviewCenter';
import type { RootState } from '@/store';

export default function AdminSecurityPage() {
  const roleName = useSelector((state: RootState) => state.auth.user?.roleName);
  // Oversight-only roles see the same evidence and decide nothing financial.
  const isOversight = roleName === 'CONTROL_ADMIN';

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']}>
      <DashboardLayout>
        <div className="mx-auto max-w-7xl space-y-4 p-4">
          <header>
            <h1 className="text-2xl font-semibold">Security &amp; Payout Review Center</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {isOversight
                ? 'Oversight role: you can review every case and the audit trail, but cannot approve money movement.'
                : 'Review payout destination changes, security holds, verification cases and administrative sessions.'}
            </p>
          </header>
          <SecurityReviewCenter canDecide={!isOversight} canStartSupportSession={!isOversight} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
