'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VisitorIntelligenceWorkspace, { type VisitorView } from '@/components/visitorIntelligence/VisitorIntelligenceWorkspace';

/**
 * Traffic Sources
 *
 * Where visitors came from — referrers, campaigns and devices.
 */
export default function AdminTrafficSourcesPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Traffic Sources</h1>
            <p className="mt-1 text-gray-500">Where visitors came from — referrers, campaigns and devices.</p>
          </div>
          <VisitorIntelligenceWorkspace view={'sources' as VisitorView} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
