'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import PromotionBuilder from '@/components/promotions/PromotionBuilder';
import BoostProductPanel from '@/components/monetization/BoostProductPanel';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';

interface PromoRow {
  id: number;
  name: string;
  type: string;
  discount_value: string | number;
  discount_type?: string;
  scope: string;
  status?: string;
}

interface TestResult {
  discount: number;
  finalAmount: number;
}

const TEST_BASE_AMOUNT = 15000;

/**
 * The rule test previously posted `{ orderTotal }` — a field the API schema
 * does not accept (it requires `baseAmount`) — so every test failed with a
 * 400, the error was swallowed, and the button still flipped to
 * "✓ Verified". It now sends the real contract and only reports success
 * with the discount the server actually computed.
 */
function VendorPromotions() {
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [results, setResults] = useState<Record<number, TestResult>>({});
  const [testingId, setTestingId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState('');

  const loadPromos = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.get('/promotions/mine');
      setPromos(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      setLoadError(err?.response?.data?.error?.message || 'Promotions could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void loadPromos();
  }, [loadPromos]);

  const validatePromo = async (id: number) => {
    setTestingId(id);
    try {
      const res = await api.post(`/promotions/${id}/apply`, { baseAmount: TEST_BASE_AMOUNT, quantity: 1 });
      const data = res.data?.data as TestResult | undefined;
      if (!data || typeof data.discount !== 'number') throw new Error('Unexpected response');
      setResults((prev) => ({ ...prev, [id]: data }));
      toast.success(`Rule verified — ${formatNaira(data.discount)} off a ${formatNaira(TEST_BASE_AMOUNT)} basket`);
    } catch (err: any) {
      setResults((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toast.error(err?.response?.data?.error?.message || 'This promotion did not validate');
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <BoostProductPanel />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Promotions &amp; marketing</h1>
          <p className="text-sm text-slate-600">Create campaigns, discounts and sponsored placements to grow your storefront.</p>
        </div>
        <button type="button" onClick={() => void loadPromos()} className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50">
          Refresh Campaigns
        </button>
      </div>
      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void loadPromos()} className="font-semibold underline">Retry</button>
        </div>
      )}
      <PromotionBuilder onCreated={(p) => setPromos((current) => [p, ...current.filter((existing) => existing.id !== p.id)])} />
      {promos.length === 0 && !loadError && <p className="text-sm text-gray-500">No promotions yet.</p>}
      <div className="grid md:grid-cols-2 gap-3">
        {promos.map((p) => (
          <div key={p.id} className="border rounded p-3 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium">{p.name} — {p.type} {p.discount_value}%</div>
              <div className="text-xs text-gray-500">Scope: {p.scope} • Status: {p.status ?? 'active'}</div>
              {results[p.id] && (
                <div className="text-xs text-emerald-700 mt-1" role="status">
                  ✓ Verified: {formatNaira(results[p.id].discount)} off {formatNaira(TEST_BASE_AMOUNT)} → {formatNaira(results[p.id].finalAmount)}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => void validatePromo(p.id)}
              disabled={testingId === p.id}
              className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-gray-50 disabled:opacity-50 shrink-0"
            >
              {testingId === p.id ? 'Testing…' : results[p.id] ? 'Test again' : 'Test Rule'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function VendorPromotionsPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <VendorPromotions />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
