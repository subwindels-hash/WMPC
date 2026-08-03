'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import AffiliateDashboard from '@/components/affiliate/AffiliateDashboard';

export default function AffiliatePage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Affiliate program</h1>
          <AffiliateDashboard />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
