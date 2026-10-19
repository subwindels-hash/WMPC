'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import VendorSuccessDashboard from '@/components/vendorSuccess/VendorSuccessDashboard';

export default function VendorSuccessPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-slate-900">Vendor success centre</h1>
          <p className="text-sm text-slate-600">Performance insight, guidance and growth programmes to help your store succeed.</p>
          <VendorSuccessDashboard />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
