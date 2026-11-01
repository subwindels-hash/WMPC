'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import TripGicManagement from '@/components/super-admin/TripGicManagement';

export default function TripGicAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
      <DashboardLayout>
        <TripGicManagement />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
