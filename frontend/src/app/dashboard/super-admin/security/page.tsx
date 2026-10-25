'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SecurityReviewCenter from '@/components/security/SecurityReviewCenter';

export default function SuperAdminSecurityPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN']}>
      <DashboardLayout>
        <div className="mx-auto max-w-7xl space-y-4 p-4">
          <header>
            <h1 className="text-2xl font-semibold">Security &amp; Payout Protection</h1>
            <p className="mt-1 text-sm text-neutral-600">
              Super Admin view. Every action here is capability-gated on the server and recorded in the
              immutable audit trail.
            </p>
          </header>
          <SecurityReviewCenter canDecide canStartSupportSession />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
