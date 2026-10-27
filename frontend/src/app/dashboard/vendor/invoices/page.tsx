'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import {
  listVendorInvoices,
  invoiceStatusLabels,
  invoiceStatusClass,
  formatMoney,
  formatDate,
  type Invoice,
} from '@/lib/invoices';

export default function VendorInvoicesPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <VendorInvoices />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function VendorInvoices() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const result = await listVendorInvoices({ limit: 50 });
      setInvoices(result.items);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
          <p className="text-sm text-gray-500">Create, issue and track invoices sent to customers.</p>
        </div>
        <Link
          href="/dashboard/vendor/invoices/new"
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
        >
          + New invoice
        </Link>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="rounded-lg border border-gray-200 p-8 text-center text-gray-400">Loading invoices…</div>
      ) : invoices.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 p-10 text-center">
          <p className="text-gray-500">No invoices yet.</p>
          <Link href="/dashboard/vendor/invoices/new" className="mt-2 inline-block text-sm font-medium text-indigo-600 hover:underline">
            Create your first invoice
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Invoice</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Customer</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">Total</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">Balance</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Due</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/vendor/invoices/${inv.id}`} className="font-medium text-indigo-600 hover:underline">
                      {inv.invoice_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{inv.customer_name}</td>
                  <td className="px-4 py-3 text-right text-sm font-medium text-gray-900">{formatMoney(inv.total_amount, inv.currency)}</td>
                  <td className="px-4 py-3 text-right text-sm text-gray-600">{formatMoney(inv.balance_amount, inv.currency)}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{formatDate(inv.due_date)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${invoiceStatusClass(inv.status)}`}>
                      {invoiceStatusLabels[inv.status] ?? inv.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
