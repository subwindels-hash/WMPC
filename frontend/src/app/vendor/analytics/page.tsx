'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import dynamic from 'next/dynamic';
import VendorApplausePanel from '@/components/applause/VendorApplausePanel';

// VendorAnalytics renders recharts charts. Loading it on demand keeps the
// ~330 kB charting chunk out of the route's initial JS; the panel below
// (plain HTML) renders immediately and the chart area reserves its height.
const VendorAnalytics = dynamic(() => import('@/components/analytics/VendorAnalytics'), {
  ssr: false,
  loading: () => (
    <div className="space-y-3" role="status" aria-label="Loading analytics">
      <div className="h-24 animate-pulse rounded-xl bg-gray-100" />
      <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
      <span className="sr-only">Loading analytics</span>
    </div>
  ),
});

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
