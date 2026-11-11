'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VisitorIntelligenceWorkspace, { type VisitorView } from '@/components/visitorIntelligence/VisitorIntelligenceWorkspace';

/**
 * Visitor Analytics
 *
 * Totals, trends and breakdowns from actual recorded activity — no estimates.
 */
export default function AdminVisitorAnalyticsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Visitor Analytics</h1>
            <p className="mt-1 text-gray-500">Totals, trends and breakdowns from actual recorded activity — no estimates.</p>
          </div>
          <VisitorIntelligenceWorkspace view={'analytics' as VisitorView} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
