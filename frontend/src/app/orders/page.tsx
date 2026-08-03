'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import OrderList from '@/components/orders/OrderList';
import TrackOrder from '@/components/shipment/TrackOrder';

export default function OrdersPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
          <OrderList />
          <TrackOrder />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
