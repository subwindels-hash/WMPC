'use client';

import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchVendorAnalytics } from '@/store/session3Slices';
import { formatNaira } from '@/lib/constants';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export default function VendorAnalytics() {
  const dispatch = useDispatch();
  const { vendor } = useSelector((state: RootState) => state.analytics);
  const [days, setDays] = useState(30);

  useEffect(() => {
    dispatch(fetchVendorAnalytics(days) as never);
  }, [dispatch, days]);

  if (!vendor) return <div className="text-center py-16 text-gray-500">Loading analytics…</div>;

  const revenueData = Object.entries((vendor as any).revenueByDay ?? {}).map(([date, value]) => ({
    date,
    revenue: Number(value),
  }));
  const products = (vendor as any).products ?? [];
  const traffic = (vendor as any).traffic ?? {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">Vendor analytics</h2>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Revenue ({days}d)</div>
          <div className="text-2xl font-bold text-gray-900">{formatNaira(Number((vendor as any).revenue))}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Orders</div>
          <div className="text-2xl font-bold text-gray-900">{(vendor as any).orderCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Views</div>
          <div className="text-2xl font-bold text-gray-900">{traffic.views ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Conversion</div>
          <div className="text-2xl font-bold text-green-600">{traffic.conversionRate ?? 0}%</div>
        </div>
      </div>

      {/* Revenue chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Revenue by day</h3>
        {revenueData.length === 0 ? (
          <p className="text-sm text-gray-500">No revenue in this period yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={revenueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: any) => formatNaira(Number(v))} />
              <Line type="monotone" dataKey="revenue" stroke="#4f46e5" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Top products */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Top products</h3>
        <div className="space-y-2">
          {products.slice(0, 5).map((product: any) => (
            <div key={product.id} className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
              <div className="min-w-0">
                <div className="font-medium truncate">{product.name}</div>
                <div className="text-xs text-gray-500">{product.sales_count} sales · ⭐ {product.average_rating}</div>
              </div>
              <div className="font-semibold">{formatNaira(Number(product.price))}</div>
            </div>
          ))}
          {products.length === 0 && <p className="text-sm text-gray-500">No products yet.</p>}
        </div>
      </div>

      {/* Traffic funnel */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Traffic funnel</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={[
            { name: 'Views', count: traffic.views ?? 0 },
            { name: 'Clicks', count: traffic.clicks ?? 0 },
            { name: 'Add to cart', count: traffic.addToCarts ?? 0 },
            { name: 'Purchases', count: traffic.sales ?? 0 },
          ]}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
