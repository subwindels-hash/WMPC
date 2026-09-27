'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface Coupon {
  id: number;
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: string;
  min_spend: string;
  usage_limit: number | null;
  used_count: number;
  per_user_limit: number;
  valid_until: string | null;
  is_active: boolean;
}

function Coupons() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ code: '', type: 'PERCENT' as 'PERCENT' | 'FIXED', value: 10, validUntil: '' });

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/coupons');
      setCoupons(res.data?.data ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.code.trim()) {
      toast.error('Code required');
      return;
    }
    try {
      await api.post('/coupons', {
        code: draft.code,
        type: draft.type,
        value: Number(draft.value),
        validUntil: draft.validUntil ? new Date(draft.validUntil).toISOString() : undefined,
      });
      toast.success('Coupon created');
      setDraft({ code: '', type: 'PERCENT', value: 10, validUntil: '' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Coupons</h1>
        <p className="text-sm text-gray-500">Create discount codes for your customers (lightweight; full promotions in Session 15).</p>
      </div>

      <Card title="Create coupon">
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input label="Code" value={draft.code} onChange={(e: any) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
          <div>
            <label htmlFor="type" className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select id="type" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as 'PERCENT' | 'FIXED' })} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="PERCENT">Percent (%)</option>
              <option value="FIXED">Fixed amount</option>
            </select>
          </div>
          <Input label="Value" type="number" value={draft.value} onChange={(e: any) => setDraft({ ...draft, value: e.target.value })} />
          <Input label="Valid until" type="date" value={draft.validUntil} onChange={(e: any) => setDraft({ ...draft, validUntil: e.target.value })} />
          <div className="sm:col-span-4">
            <Button type="submit">Create coupon</Button>
          </div>
        </form>
      </Card>

      <Card title="Your coupons">
        {loading ? (
          <div className="h-20 rounded-lg bg-gray-100 animate-pulse" />
        ) : coupons.length === 0 ? (
          <p className="text-sm text-gray-500">No coupons yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Value</th>
                  <th className="py-2 pr-3">Usage</th>
                  <th className="py-2 pr-3">Valid until</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100">
                    <td className="py-2 pr-3 font-mono font-medium">{c.code}</td>
                    <td className="py-2 pr-3">{c.type}</td>
                    <td className="py-2 pr-3">{c.type === 'PERCENT' ? `${c.value}%` : c.value}</td>
                    <td className="py-2 pr-3">{c.used_count}{c.usage_limit ? `/${c.usage_limit}` : ''}</td>
                    <td className="py-2 pr-3">{c.valid_until ? formatDate(c.valid_until) : '—'}</td>
                    <td className="py-2">{c.is_active ? 'Active' : 'Inactive'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function CouponsPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Coupons />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
