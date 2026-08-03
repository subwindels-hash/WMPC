'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VendorAnalytics from '@/components/analytics/VendorAnalytics';

export default function VendorAnalyticsPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <VendorAnalytics />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
