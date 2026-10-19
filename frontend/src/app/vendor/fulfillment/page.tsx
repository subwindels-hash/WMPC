'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WarehouseManager from '@/components/warehouse/WarehouseManager';

export default function FulfillmentPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-slate-900">Warehouse &amp; fulfilment</h1>
          <p className="text-sm text-slate-600">Track stock, pick and pack orders, and keep delivery promises on time.</p>
          <WarehouseManager />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
