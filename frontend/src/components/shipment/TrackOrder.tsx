'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import api from '@/lib/api';
import { Shipment } from '@/types/session3.types';
import OrderTracking from './OrderTracking';

// Customer/vendor view: shows the shipment for each of the user's orders.
export default function TrackOrder() {
  const { orders } = useSelector((state: RootState) => state.orders);
  const [shipments, setShipments] = useState<Record<number, Shipment | null>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (orders.length === 0) return;
    let cancelled = false;
    setLoading(true);
    Promise.all(
      (orders as any[]).map(async (o) => {
        try {
          const res = await api.get(`/shipments/order/${o.id}`);
          const data = res.data?.data;
          const shipment = data && !Array.isArray(data) && typeof data.id === 'number' && typeof data.status === 'string' && typeof data.tracking_number === 'string'
            ? data as Shipment
            : null;
          return { orderId: o.id, shipment };
        } catch {
          return { orderId: o.id, shipment: null };
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const map: Record<number, Shipment | null> = {};
      for (const r of results) map[r.orderId] = r.shipment;
      setShipments(map);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [orders]);

  const withShipments = (orders as any[]).filter((o) => shipments[o.id]);

  if (orders.length === 0) return null;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-gray-900">📦 Track shipments</h2>
      {loading && withShipments.length === 0 && <div className="text-sm text-gray-500">Loading tracking…</div>}
      {!loading && withShipments.length === 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-sm text-gray-500">
          No shipments to track yet.
        </div>
      )}
      {withShipments.map((o) => (
        <OrderTracking key={o.id} shipment={shipments[o.id]!} />
      ))}
    </div>
  );
}
