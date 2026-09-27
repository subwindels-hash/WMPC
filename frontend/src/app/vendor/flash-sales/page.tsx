'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

interface FlashSale {
  id: number;
  product_id: number;
  sale_price: string;
  original_price: string;
  starts_at: string;
  ends_at: string;
  claimed_count: number;
  stock_limit: number | null;
  is_active: boolean;
  product: { id: number; name: string };
}

function FlashSales() {
  const [sales, setSales] = useState<FlashSale[]>([]);
  const [products, setProducts] = useState<Array<{ id: number; name: string; price: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ productId: 0, salePrice: '', endsAt: '' });

  async function load() {
    setLoading(true);
    try {
      const [s, p] = await Promise.all([
        api.get('/flash-sales?mine=true').catch(() => null),
        api.get('/products?limit=50').catch(() => null),
      ]);
      if (s?.data?.data) setSales(s.data.data);
      if (p?.data?.data) setProducts(p.data.data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.productId || !draft.salePrice || !draft.endsAt) {
      toast.error('Product, sale price and end date are required');
      return;
    }
    try {
      await api.post('/flash-sales', {
        productId: Number(draft.productId),
        salePrice: Number(draft.salePrice),
        endsAt: new Date(draft.endsAt).toISOString(),
      });
      toast.success('Flash sale created');
      setDraft({ productId: 0, salePrice: '', endsAt: '' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function stop(productId: number) {
    try {
      await api.delete(`/flash-sales/${productId}`);
      toast.success('Flash sale stopped');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Flash sales</h1>
        <p className="text-sm text-gray-500">Time-limited price drops on your products.</p>
      </div>

      <Card title="Create flash sale">
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="product" className="block text-sm font-medium text-gray-700 mb-1">Product</label>
            <select id="product" value={draft.productId} onChange={(e) => setDraft({ ...draft, productId: Number(e.target.value) })} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value={0}>Select…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({formatNaira(Number(p.price))})</option>
              ))}
            </select>
          </div>
          <Input label="Sale price" type="number" value={draft.salePrice} onChange={(e: any) => setDraft({ ...draft, salePrice: e.target.value })} />
          <Input label="Ends at" type="datetime-local" value={draft.endsAt} onChange={(e: any) => setDraft({ ...draft, endsAt: e.target.value })} />
          <div className="sm:col-span-4">
            <Button type="submit">Create flash sale</Button>
          </div>
        </form>
      </Card>

      <Card title="Active & upcoming sales">
        {loading ? (
          <div className="h-20 rounded-lg bg-gray-100 animate-pulse" />
        ) : sales.length === 0 ? (
          <p className="text-sm text-gray-500">No flash sales yet.</p>
        ) : (
          <div className="space-y-2">
            {sales.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="font-medium text-gray-900">{s.product.name}</p>
                  <p className="text-xs text-gray-500">
                    <span className="line-through">{formatNaira(Number(s.original_price))}</span> →{' '}
                    <span className="font-semibold text-rose-600">{formatNaira(Number(s.sale_price))}</span>
                    {' · until '}{formatDate(s.ends_at)}
                    {s.stock_limit ? ` · ${s.claimed_count}/${s.stock_limit} claimed` : ''}
                  </p>
                </div>
                {s.is_active && (
                  <Button size="sm" variant="danger" onClick={() => stop(s.product_id)}>Stop</Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function FlashSalesPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <FlashSales />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
