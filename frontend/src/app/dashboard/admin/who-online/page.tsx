'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VisitorIntelligenceWorkspace, { type VisitorView } from '@/components/visitorIntelligence/VisitorIntelligenceWorkspace';

/**
 * Who's Online
 *
 * Real-time sessions: role, device, browser, current page and last activity.
 */
export default function AdminWhosOnlinePage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Who's Online</h1>
            <p className="mt-1 text-gray-500">Real-time sessions: role, device, browser, current page and last activity.</p>
          </div>
          <VisitorIntelligenceWorkspace view={'online' as VisitorView} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
