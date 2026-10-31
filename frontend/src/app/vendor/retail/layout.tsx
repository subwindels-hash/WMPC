'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';

const NAV: Array<[string, string]> = [
  ['/vendor/retail', 'Overview'],
  ['/vendor/retail/stores', 'Stores & Branches'],
  ['/vendor/retail/terminals', 'Terminals'],
  ['/vendor/retail/cashiers', 'Cashiers'],
  ['/vendor/retail/inventory', 'Inventory'],
  ['/vendor/retail/suppliers', 'Suppliers'],
  ['/vendor/retail/purchase-orders', 'Purchase Orders'],
  ['/vendor/retail/transfers', 'Transfers'],
  ['/vendor/retail/transactions', 'Transactions'],
  ['/vendor/retail/returns', 'Returns'],
  ['/vendor/retail/reports', 'Reports'],
];

export default function VendorRetailLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="border-b border-gray-200 bg-white">
          <div className="flex items-center justify-between px-1 pt-1">
            <h1 className="px-3 py-2 text-sm font-black uppercase tracking-wide text-gray-700">
              WMPC POS &amp; Omnichannel Retail
            </h1>
            <Link href="/pos" className="mr-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
              Launch POS →
            </Link>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-1 pb-1">
            {NAV.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="p-4">{children}</div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
