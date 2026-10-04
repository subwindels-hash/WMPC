'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

// Customer Marketplace Experience §31 — payment history.
// Deliberately SEPARATE from the wallet ledger at /wallet (§32): this lists
// provider charges (card, transfer, Paystack, …), not wallet movements.

interface PaymentTransaction {
  id: number;
  order_id: number | null;
  gateway: string;
  gateway_reference: string;
  amount: string | number;
  currency: string;
  status: string;
  created_at: string;
  metadata?: Record<string, unknown> | null;
}

const STATUS_STYLE: Record<string, string> = {
  SUCCESS: 'bg-green-100 text-green-800',
  COMPLETED: 'bg-green-100 text-green-800',
  PENDING: 'bg-amber-100 text-amber-800',
  INITIATED: 'bg-gray-100 text-gray-700',
  FAILED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-blue-100 text-blue-800',
};

function formatAmount(amount: string | number, currency: string): string {
  const value = Number(amount);
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN' }).format(value);
  } catch {
    // An unrecognised ISO code must not blank the amount out.
    return `${currency} ${value.toFixed(2)}`;
  }
}

function PaymentHistory() {
  const [items, setItems] = useState<PaymentTransaction[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (nextPage: number) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/payments/transactions', { params: { page: nextPage, limit: 20 } });
      const data: PaymentTransaction[] = response.data.data ?? [];
      // The API nests pagination under meta.pagination (utils/pagination.ts).
      const pagination = response.data.meta?.pagination;
      setItems(data);
      setHasMore(Boolean(pagination && pagination.page < pagination.totalPages));
      setPage(nextPage);
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'Could not load your payment history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  return (
    <div className="space-y-6" data-testid="payment-history">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Your account</p>
        <h1 className="mt-1 text-3xl font-bold">Payment history</h1>
        <p className="mt-2 text-sm text-gray-600">
          Charges made through a payment provider. Wallet top-ups, refunds and deductions are listed
          separately in your{' '}
          <Link href="/wallet" className="font-medium text-primary-600 underline">
            wallet history
          </Link>
          .
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading payments…</p>
      ) : items.length === 0 ? (
        <p className="rounded-lg bg-gray-50 p-6 text-sm text-gray-500">No payments yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-sm">
            <caption className="sr-only">Your WMPC payment history</caption>
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th scope="col" className="px-4 py-3">Payment ID</th>
                <th scope="col" className="px-4 py-3">Order</th>
                <th scope="col" className="px-4 py-3">Amount</th>
                <th scope="col" className="px-4 py-3">Provider</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-mono text-xs">{item.gateway_reference}</td>
                  <td className="px-4 py-3">
                    {item.order_id ? (
                      <Link href={`/orders/${item.order_id}`} className="text-primary-600 underline">
                        #{item.order_id}
                      </Link>
                    ) : (
                      <span className="text-gray-400">Wallet top-up</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium">{formatAmount(item.amount, item.currency)}</td>
                  <td className="px-4 py-3">{item.gateway}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[item.status] ?? 'bg-gray-100 text-gray-700'}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{new Date(item.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex gap-3">
        <Button type="button" variant="secondary" disabled={page <= 1 || loading} onClick={() => void load(page - 1)}>
          Previous
        </Button>
        <Button type="button" variant="secondary" disabled={!hasMore || loading} onClick={() => void load(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

export default function PaymentHistoryPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <PaymentHistory />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
