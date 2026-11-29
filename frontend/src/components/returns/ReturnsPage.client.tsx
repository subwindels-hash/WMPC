'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import ReturnManager from '@/components/returns/ReturnManager';
import DeliveryReturnPanel from '@/components/returns/DeliveryReturnPanel';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { getAccessToken } from '@/lib/api';
import api from '@/lib/api';

interface ReturnRequest {
  id: number;
  order_id: number;
  type?: string;
  status: string;
  reason?: string;
  return_label_url?: string | null;
  tracking_number?: string | null;
  audit_history?: Array<{ action: string; actor?: string }>;
}

const STEPS = [
  ['1', 'Start the request', 'Open a return from your order history or with the order reference above.'],
  ['2', 'Get approval', 'The vendor or WMPC reviews eligibility and issues return instructions.'],
  ['3', 'Send it back', 'Use the tracked return label and keep the drop-off receipt.'],
  ['4', 'Get refunded', 'After inspection, your refund is released to the original payment method.'],
];

export default function ReturnsPageClient() {
  const isAuthenticated = useIsAuthenticated();
  const [returns, setReturns] = useState<ReturnRequest[]>([]);

  const loadReturns = () => {
    if (!getAccessToken()) return;
    api
      .get('/returns')
      .then((response) => setReturns(response.data?.data ?? []))
      .catch(() => setReturns([]));
  };

  useEffect(() => {
    // Returns are private account data. Guests see policy only — no request.
    loadReturns();
  }, [isAuthenticated]);

  async function transition(id: number, toStatus: string) {
    try {
      await api.post(`/returns/${id}/transition`, { toStatus });
      setReturns((current) => current.map((item) => (item.id === id ? { ...item, status: toStatus } : item)));
      toast.success(`Return marked ${toStatus.toLowerCase()}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not update the return');
    }
  }

  return (
    <PublicFeaturePage path="/returns">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([number, title, copy]) => (
          <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-700 text-xs font-black text-white">{number}</span>
            <h2 className="mt-3 text-sm font-extrabold">{title}</h2>
            <p className="mt-1.5 text-xs leading-5 text-slate-600">{copy}</p>
          </div>
        ))}
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold">Return windows</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
            <li><strong className="text-slate-900">Most products:</strong> 7–30 days from delivery, as shown on the product page.</li>
            <li><strong className="text-slate-900">Faulty or damaged items:</strong> report within 48 hours of delivery with photos.</li>
            <li><strong className="text-slate-900">Digital goods and services:</strong> refunds follow the licence terms shown at checkout.</li>
            <li><strong className="text-slate-900">Hygiene and perishable items:</strong> only returnable if faulty or incorrectly sent.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold">How refunds are paid</h2>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            Approved refunds return to the original payment method — card, bank transfer or, for eligible orders paid
            from an account balance, the same account. Your bank may take 3–10 business days to post the credit.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/help" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Refund help</Link>
            <Link href="/policies" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">Marketplace policies</Link>
          </div>
        </div>
      </section>

      {isAuthenticated ? (
        <div className="space-y-4">
          <DeliveryReturnPanel />
          <ReturnManager returns={returns} onTransition={transition} onCreated={loadReturns} />
        </div>
      ) : (
        <section className="rounded-2xl border border-primary-200 bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Track your returns</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-slate-600">
              Sign in to open a return, print a label and follow its status. Return activity is private to your account.
            </p>
          </div>
          <div className="mt-4 flex shrink-0 gap-2 sm:mt-0">
            <Link href="/login?redirect=/returns" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Sign in</Link>
            <Link href="/register" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">Create account</Link>
          </div>
        </section>
      )}
    </PublicFeaturePage>
  );
}
