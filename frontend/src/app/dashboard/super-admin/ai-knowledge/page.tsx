'use client';

import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import AIKnowledgeDashboard from '@/components/super-admin/AIKnowledgeDashboard';

export default function AIKnowledgeAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <DashboardLayout>
        <AIKnowledgeDashboard />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
