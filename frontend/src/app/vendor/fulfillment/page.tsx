'use client';
import WarehouseManager from '@/components/warehouse/WarehouseManager';

export default function FulfillmentPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Warehouse &amp; fulfilment</h1>
      <p className="text-sm text-slate-600">Track stock, pick and pack orders, and keep delivery promises on time.</p>
      <WarehouseManager />
    </div>
  );
}
