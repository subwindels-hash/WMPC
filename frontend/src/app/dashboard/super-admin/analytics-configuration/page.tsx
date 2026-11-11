'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VisitorIntelligenceWorkspace, { type VisitorView } from '@/components/visitorIntelligence/VisitorIntelligenceWorkspace';

/**
 * Analytics Configuration
 *
 * Tracking, map, monitoring, timeout, retention, exclusions, privacy notice and export permissions — Super Admin only.
 */
export default function SuperAdminAnalyticsConfigurationPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Analytics Configuration</h1>
            <p className="mt-1 text-gray-500">Tracking, map, monitoring, timeout, retention, exclusions, privacy notice and export permissions — Super Admin only.</p>
          </div>
          <VisitorIntelligenceWorkspace view={'configuration' as VisitorView} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
