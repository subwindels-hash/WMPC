'use client';

import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';

// ---------------------------------------------------------------------------
// My Account → Gift Cards → My External Gift Cards (SEPARATE system).
// Codes are never exposed here — the backend stores them AES-encrypted;
// this page shows order/delivery metadata only.
// ---------------------------------------------------------------------------

interface MyCard {
  order_ref: string; amount: string; currency: string; status: string; payment_status: string;
  delivery_status: string; created_at: string; provider_order_id: string | null;
  product: { name: string; redemption_instructions: string | null; brand: { name: string } };
  provider: { name: string; code: string };
  delivery: { method: string; status: string; delivered_at: string | null } | null;
}

const statusColor: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800', PROCESSING: 'bg-blue-100 text-blue-800',
  FULFILLED: 'bg-green-100 text-green-800', DELIVERED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800', CANCELLED: 'bg-gray-100 text-gray-600', REFUNDED: 'bg-purple-100 text-purple-800',
};

export default function MyExternalGiftCardsPage() {
  const [cards, setCards] = useState<MyCard[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/external-gift-cards/my-gift-cards')
      .then((res) => setCards(res.data?.data ?? []))
      .catch(() => setError('Could not load your external gift cards'));
  }, []);

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="max-w-5xl mx-auto p-6 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">🎁 My External Gift Cards</h1>
            <p className="text-sm text-gray-500 mt-1">Gift cards purchased from third-party providers. Gift codes are delivered securely and never displayed on this page.</p>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {cards === null && !error && <p className="text-sm text-gray-400">Loading…</p>}
          {cards !== null && cards.length === 0 && <p className="text-sm text-gray-500 py-10 text-center">You have no external gift cards yet — browse the marketplace.</p>}
          <div className="space-y-3">
            {cards?.map((c) => (
              <div key={c.order_ref} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-xl">🏷️</div>
                <div className="min-w-[180px]">
                  <p className="font-semibold text-sm text-gray-900">{c.product.brand.name} — {c.product.name}</p>
                  <p className="text-xs text-gray-500 font-mono">{c.order_ref}</p>
                </div>
                <div className="text-sm font-semibold text-gray-900">{c.currency === 'NGN' ? formatNaira(Number(c.amount)) : `${c.currency} ${Number(c.amount).toFixed(2)}`}</div>
                <span className={`text-xs rounded-full px-2.5 py-1 ${statusColor[c.status] ?? 'bg-gray-100 text-gray-600'}`}>{c.status}</span>
                {c.delivery && <span className={`text-xs rounded-full px-2.5 py-1 ${statusColor[c.delivery.status] ?? 'bg-gray-100 text-gray-600'}`}>delivery: {c.delivery.status}</span>}
                <div className="text-xs text-gray-400 ml-auto text-right">
                  <p>{c.provider.name} · {c.provider.code}</p>
                  <p>{new Date(c.created_at).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
