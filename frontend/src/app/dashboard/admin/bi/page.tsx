'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ExecutiveDashboard from '@/components/bi/ExecutiveDashboard';

export default function BiDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-slate-900">Business intelligence</h1>
          <p className="text-sm text-slate-600">Executive reporting, scheduled reports and commercial performance across the marketplace.</p>
          <ExecutiveDashboard />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
