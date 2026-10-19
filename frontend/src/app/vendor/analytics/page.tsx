'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VendorAnalytics from '@/components/analytics/VendorAnalytics';
import VendorApplausePanel from '@/components/applause/VendorApplausePanel';

export default function VendorAnalyticsPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <VendorAnalytics />
          {/* Marketplace Applause — the vendor's own engagement totals plus the
              per-content kill switch. Scoped server-side to their content. */}
          <VendorApplausePanel />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
