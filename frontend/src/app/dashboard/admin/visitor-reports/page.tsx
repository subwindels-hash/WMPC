'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VisitorIntelligenceWorkspace, { type VisitorView } from '@/components/visitorIntelligence/VisitorIntelligenceWorkspace';

/**
 * Visitor Reports
 *
 * Daily aggregate reports with role-gated, audit-logged CSV export.
 */
export default function AdminVisitorReportsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Visitor Reports</h1>
            <p className="mt-1 text-gray-500">Daily aggregate reports with role-gated, audit-logged CSV export.</p>
          </div>
          <VisitorIntelligenceWorkspace view={'reports' as VisitorView} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
