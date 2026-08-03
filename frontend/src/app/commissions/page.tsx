'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import CommissionReport from '@/components/commission/CommissionReport';

export default function CommissionsPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Commissions</h1>
          <CommissionReport />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
