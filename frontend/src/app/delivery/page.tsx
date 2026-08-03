'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchDeliveryJobs } from '@/store/session3Slices';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import OrderTracking from '@/components/shipment/OrderTracking';
import { formatNaira } from '@/lib/constants';

export default function DeliveryPage() {
  const dispatch = useDispatch();
  const { shipments, loading } = useSelector((state: RootState) => state.shipments);

  useEffect(() => {
    dispatch(fetchDeliveryJobs() as never);
    const interval = setInterval(() => dispatch(fetchDeliveryJobs() as never), 30000);
    return () => clearInterval(interval);
  }, [dispatch]);

  const active = shipments.filter((s) => !['DELIVERED', 'CANCELLED'].includes(s.status));
  const completed = shipments.filter((s) => ['DELIVERED', 'CANCELLED'].includes(s.status));

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">🚚 Delivery jobs</h1>

          {loading && shipments.length === 0 && <div className="text-center py-16 text-gray-500">Loading jobs…</div>}

          <section>
            <h2 className="text-lg font-bold text-gray-900 mb-3">Active ({active.length})</h2>
            {active.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-500 text-sm">
                No active jobs. New shipments will appear here when assigned.
              </div>
            ) : (
              <div className="space-y-4">
                {active.map((s) => (
                  <div key={s.id}>
                    <OrderTracking shipment={s} />
                    <div className="mt-1 text-xs text-gray-500 ml-1">
                      Payout on delivery: <span className="font-semibold">{formatNaira(Number(s.order?.shipping_fee ?? 0))}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {completed.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-gray-900 mb-3">Completed ({completed.length})</h2>
              <div className="space-y-4">
                {completed.map((s) => <OrderTracking key={s.id} shipment={s} />)}
              </div>
            </section>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
