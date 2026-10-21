'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VendorLiveStudio from '@/components/live/VendorLiveStudio';

export default function VendorLivePage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <VendorLiveStudio />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
