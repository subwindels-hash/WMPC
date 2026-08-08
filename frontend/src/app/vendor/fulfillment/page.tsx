'use client';
import WarehouseManager from '@/components/warehouse/WarehouseManager';

export default function FulfillmentPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Warehouse & Fulfillment Management — Step 132 (Batch 2 deep)</h1>
      <WarehouseManager />
    </div>
  );
}
