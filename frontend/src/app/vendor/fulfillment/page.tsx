'use client';

import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WarehouseManager from '@/components/warehouse/WarehouseManager';

/**
 * Vendor → Fulfilment (stock side).
 *
 * Delivery itself lives at /vendor/delivery ("Orders & Delivery"), which is the
 * only place a fulfilment group can be accepted, packed, marked ready or
 * handed to a courier. This page stays the stock view — and it no longer
 * advertises warehouse fulfilment as an operating service: WMPC warehouses are
 * piloted per vendor, and the platform refuses to enable warehouse routing
 * until an active warehouse exists (see docs/delivery/README.md).
 */
export default function FulfillmentPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Fulfilment &amp; stock</h1>
            <p className="text-sm text-slate-600">
              Accept orders, confirm stock, print packing slips and hand parcels to a courier from{' '}
              <Link href="/vendor/delivery" className="font-medium text-emerald-700 underline">
                Orders &amp; Delivery
              </Link>
              . Every delivery action there is a workflow step the platform enforces — a vendor cannot mark a
              delivery complete, only the customer&apos;s collection code, a signature, a photo or a verified
              courier event can.
            </p>
          </div>

          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Warehouse fulfilment is not a live WMPC service.</p>
            <p className="mt-1">
              The stock tools below are available to vendors who keep their own storage. Routing an order
              through a WMPC warehouse is disabled until a facility, its staffing and its receiving process
              are verified — the platform refuses to enable it before then.
            </p>
          </div>

          <WarehouseManager />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
