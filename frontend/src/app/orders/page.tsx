'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import OrderList from '@/components/orders/OrderList';
import OrderDetailPanel from '@/components/orders/OrderDetailPanel';
import TrackOrder from '@/components/shipment/TrackOrder';

function OrdersContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawId = searchParams.get('id');
  const selectedId = rawId && Number.isSafeInteger(Number(rawId)) && Number(rawId) > 0 ? Number(rawId) : null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Orders &amp; Post-Purchase</h1>
      {searchParams.get('licenses')==='1' && <div className="rounded-xl border bg-white p-4 text-sm">Licenses are issued after payment confirmation. <Link className="font-semibold text-orange-800 underline" href="/library/licenses">View My Licenses</Link></div>}
      {selectedId !== null && (
        <OrderDetailPanel
          orderId={selectedId}
          onClose={() => router.push('/orders')}
        />
      )}
      <OrderList selectedOrderId={selectedId} />
      <TrackOrder />
    </div>
  );
}

export default function OrdersPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading orders…</div>}>
          <OrdersContent />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
