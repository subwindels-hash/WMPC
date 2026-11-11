'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VisitorIntelligenceWorkspace, { type VisitorView } from '@/components/visitorIntelligence/VisitorIntelligenceWorkspace';

/**
 * Live Visitor Map
 *
 * Approximate country-level locations of active sessions.
 */
export default function AdminVisitorMapPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Live Visitor Map</h1>
            <p className="mt-1 text-gray-500">Approximate country-level locations of active sessions.</p>
          </div>
          <VisitorIntelligenceWorkspace view={'map' as VisitorView} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
